"""通用电商运营报表工具：任何一家店铺，给一张订单表，就能得到客户分群、流失预警名单和备货建议。

用法：
    python tool/shop_ops.py tool/configs/示例配置.json

配置文件（JSON）告诉程序“你的表里哪一列是什么”，见 tool/使用说明.md。程序会：
1. 读订单表（CSV 或 Excel），按配置把列名对上；金额 < 0 的行当作退货
2. 客户分群：RFM 取对数后 K-Means，自动选 K（3–6），按中位数给每群起名字、配策略
3. 流失预警：用“today 往前 N 天”的历史训练随机森林（已知之后 N 天有没有再买），
   再给每个客户打“未来 N 天不再购买”的概率；输出挽回名单
4. 备货预警：去年同期涨幅预测未来 30 天，超过过去 30 天 × 1.5 就预警；Holt-Winters 预测未来 7 天
5. 全部结果写进一个 Excel（运营人员直接打开看）
方法和课题报告一致，但不依赖任何一份固定数据。
"""

import argparse
import json
import sys
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import confusion_matrix, f1_score, roc_auc_score, roc_curve, silhouette_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")
BASE = Path(__file__).resolve().parent.parent
SEED = 42
ALERT = 1.5
TRAIN_MAX = 200_000   # 客户太多时，流失模型随机抽这么多人训练（大店也能几分钟出结果）
EXCEL_MAX = 100_000   # Excel 里每页最多放这么多行（Excel 上限约 104 万行），完整名单另存 CSV

PLAN = {
    "高价值活跃客户": "VIP 维护：专属折扣、新品优先、生日礼",
    "流失风险客户": "召回：优惠券 + 客服回访",
    "新客户/潜力客户": "促第二单：第二单优惠、使用引导",
    "沉睡低价值客户": "低成本触达：只做群发",
}


# ---------------- 1. 读数据 ----------------
def by_unique(s: pd.Series, f) -> pd.Series:
    """大表提速：日期、客户编号这类列重复值很多，只转换不同的值，再映射回每一行。
    结果和直接转换完全一样；几千万行时从几十分钟降到几秒。"""
    codes, uniq = pd.factorize(s)
    if len(s) < 100_000 or len(uniq) == 0 or len(uniq) > len(s) // 2:
        return f(s)
    v = f(pd.Series(uniq))
    out = pd.Series(v.to_numpy()[np.maximum(codes, 0)], index=s.index)
    return out.where(codes >= 0) if (codes < 0).any() else out


def to_number(s: pd.Series) -> pd.Series:
    """金额/数量转数字：兼容“¥1,234.50”“1 234”“-12”等后台导出格式。"""
    if pd.api.types.is_numeric_dtype(s):
        return s.astype(float)
    if len(s) >= 100_000:
        return by_unique(s, to_number)
    t = s.astype(str).str.strip()
    neg = t.str.startswith("(") & t.str.endswith(")")  # 会计格式 (123) 表示负数
    num = pd.to_numeric(t.str.replace(r"[^\d.\-]", "", regex=True), errors="coerce")
    return num.where(~neg, -num.abs())


def to_date(s: pd.Series, fmt: str | None = None) -> pd.Series:
    """日期转换：可在配置里写 date_format；8 位数字（如 19970101）自动按年月日解析，
    否则 pandas 会把它当成时间戳，变成 1970 年。"""
    if len(s) >= 100_000:
        return by_unique(s, lambda u: to_date(u, fmt)).astype("datetime64[ns]")
    if fmt:
        return pd.to_datetime(s.astype(str).str.strip(), format=fmt, errors="coerce")
    if pd.api.types.is_numeric_dtype(s) and s.dropna().between(19000101, 21001231).all():
        return pd.to_datetime(s.astype("Int64").astype(str), format="%Y%m%d", errors="coerce")
    return pd.to_datetime(s, errors="coerce", format="mixed")


def most_common(df: pd.DataFrame, key: str, col: str) -> pd.Series:
    """每个客户最常出现的值（如地区、年龄段）；并列时取排序靠前的，和 Series.mode() 一致。
    用分组计数代替逐个客户算众数，百万客户也只要几秒。"""
    n = df.groupby([key, col]).size().rename("n").reset_index()
    n = n.sort_values([key, "n", col], ascending=[True, False, True]).drop_duplicates(key)
    return n.set_index(key)[col]


def load(cfg: dict) -> tuple[pd.DataFrame, pd.DataFrame]:
    path = Path(cfg["data"])
    path = path if path.is_absolute() else BASE / path
    if path.suffix.lower() in (".xlsx", ".xls"):
        df = pd.concat(pd.read_excel(path, sheet_name=None).values(), ignore_index=True)
    else:
        # read_options 可选：如 {"sep": "\\s+", "header": null, "names": [...]}，用于没有表头或空格分隔的文本文件
        opts = {"low_memory": False, **cfg.get("read_options", {})}
        sep_alias = {"空格": r"\s+", "space": r"\s+", "whitespace": r"\s+", "tab": "\t", "制表符": "\t",
                     "逗号": ",", "分号": ";", "竖线": "|"}
        opts["sep"] = sep_alias.get(opts.get("sep"), opts.get("sep", ","))
        if opts.get("sep") == r"\s+":
            opts.pop("low_memory")
        try:
            df = pd.read_csv(path, encoding="utf-8-sig", **opts)
        except UnicodeDecodeError:
            df = pd.read_csv(path, encoding="gbk", **opts)
    c = cfg["columns"]
    need = ["customer_id", "date"]
    missing = [k for k in need if k not in c] + [c[k] for k in c if c[k] not in df.columns]
    if missing:
        sys.exit(f"配置有误：缺少或找不到这些列 {missing}。表里的列有：{list(df.columns)}")
    out = pd.DataFrame({
        "cust": by_unique(df[c["customer_id"]], lambda u: u.astype(str).str.strip().str.replace(r"\.0$", "", regex=True)),
        "date": to_date(df[c["date"]], cfg.get("date_format")),
    })
    if "amount" in c:
        out["amount"] = to_number(df[c["amount"]])
    elif "quantity" in c and "price" in c:
        out["amount"] = to_number(df[c["quantity"]]) * to_number(df[c["price"]])
    else:
        sys.exit("配置有误：要么给 amount（金额）列，要么同时给 quantity（数量）和 price（单价）列")
    bad = out["date"].isna() | out["amount"].isna()
    if bad.all():
        sys.exit(f"数据有误：{len(out):,} 行里没有一行能读出日期和金额，请检查配置里 date / amount 对应的列")
    if bad.any():
        print(f"    注意：{int(bad.sum()):,} 行日期或金额读不出来，已跳过（占 {bad.mean():.1%}）")
    out["order"] = df[c["order_id"]].astype(str) if "order_id" in c else out["cust"] + "_" + out["date"].dt.strftime("%Y%m%d")
    out["product"] = df[c["product"]].astype(str) if "product" in c else np.nan
    out["region"] = df[c["region"]].astype(str) if "region" in c else ""
    # 可选的客户属性（年龄段、性别、会员等级……），用于每个客群的画像
    attrs = cfg.get("profile_columns", [])
    lost = [a for a in attrs if a not in df.columns]
    if lost:
        sys.exit(f"配置有误：profile_columns 里的列找不到 {lost}。表里的列有：{list(df.columns)}")
    for a in attrs:
        out["attr:" + a] = by_unique(df[a], lambda u: u.astype(str).str.strip()).replace(
            {"nan": "未知", "": "未知", "None": "未知"}).fillna("未知")
    out = out.dropna(subset=["cust", "date", "amount"])
    out = out[out["cust"].ne("") & out["cust"].ne("nan")].drop_duplicates()
    returns = out[out["amount"] < 0]
    sales = out[out["amount"] > 0]
    return sales, returns


def to_orders(sales: pd.DataFrame) -> pd.DataFrame:
    extra = {c: (c, "first") for c in sales.columns if c.startswith("attr:")}
    o = sales.groupby("order").agg(cust=("cust", "first"), date=("date", "min"), amount=("amount", "sum"),
                                   region=("region", "first"), **extra).sort_values("date")
    o["day"] = o["date"].dt.normalize()
    return o


# ---------------- 2. 客户分群 ----------------
def segment(orders: pd.DataFrame, today: pd.Timestamp, horizon: int = 90, diag: dict | None = None) -> tuple[pd.DataFrame, pd.DataFrame, int]:
    g = orders.groupby("cust")
    rfm = pd.DataFrame({"R": (today - g["day"].max()).dt.days, "F": g.size(), "M": g["amount"].sum()})
    rfm["地区"] = most_common(orders, "cust", "region").reindex(rfm.index).fillna("")
    X = StandardScaler().fit_transform(np.log1p(rfm[["R", "F", "M"]]))
    best, scan = None, []
    for k in range(3, 7):
        km = KMeans(n_clusters=k, n_init=10, random_state=SEED).fit(X)
        lab = km.labels_
        sil = silhouette_score(X, lab, sample_size=min(10000, len(X)), random_state=SEED)
        scan.append({"k": k, "sse": float(km.inertia_), "sil": float(sil)})  # 给看板画“选 K”图
        if best is None or sil > best[1]:
            best = (k, sil, lab)
    if diag is not None:
        diag["kscan"] = scan
    k, _, lab = best
    rfm["群号"] = lab
    prof = rfm.groupby("群号").agg(人数=("R", "size"), R中位数=("R", "median"), F均值=("F", "mean"),
                                 F中位数=("F", "median"), M中位数=("M", "median"))
    med = rfm[["R", "F", "M"]].median()
    names = {}
    for cid, r in prof.iterrows():
        # “活跃”用绝对标准：这群客户的中位数在流失窗口（默认 90 天）内买过。
        # 不用“低于全体中位数”：沉睡客户很多的店（如 CDNOW），全体中位数很大，260 天没来也会被当成“活跃”
        recent = r["R中位数"] <= horizon
        # 和课题报告一致：订单数中位数高于全体，或消费中位数明显高于全体（1.2 倍），算“价值高”
        valuable = (r["F中位数"] > med["F"]) or (r["M中位数"] > med["M"] * 1.2)
        names[cid] = ("高价值活跃客户" if recent and valuable else "流失风险客户" if valuable
                      else "新客户/潜力客户" if recent else "沉睡低价值客户")
    for n in set(names.values()):  # 重名的按消费高低加 A/B
        same = sorted([c for c in names if names[c] == n], key=lambda c: -prof.loc[c, "M中位数"])
        if len(same) > 1:
            for i, c in enumerate(same):
                names[c] = f"{n}{'ABCD'[i]}"
    rfm["客群"] = rfm["群号"].map(names)
    prof.index = prof.index.map(names)
    prof["占比%"] = prof["人数"] / len(rfm) * 100
    prof["策略"] = [PLAN[n.rstrip("ABCD")] for n in prof.index]
    return rfm.drop(columns="群号"), prof.sort_values("M中位数", ascending=False), k


# ---------------- 3. 流失预警 ----------------
def features(orders: pd.DataFrame, returns: pd.DataFrame, sales: pd.DataFrame, ref: pd.Timestamp) -> pd.DataFrame:
    o = orders[orders["day"] <= ref]
    g = o.groupby("cust")
    X = pd.DataFrame({"R": (ref - g["day"].max()).dt.days, "F": g.size(), "M": g["amount"].sum()})
    first = g["day"].min()
    days = o[["cust", "day"]].drop_duplicates().sort_values(["cust", "day"])
    days["gap"] = days.groupby("cust")["day"].diff().dt.days
    gs = days.groupby("cust")["gap"]
    X["平均购买间隔"] = gs.mean().fillna((ref - first).dt.days)
    X["购买间隔标准差"] = gs.std().fillna(0)
    months = o.assign(m=o["day"].dt.to_period("M")).groupby("cust")["m"].nunique()
    span = (ref.year * 12 + ref.month) - (first.dt.year * 12 + first.dt.month) + 1  # 从第一次购买到截止日跨几个月
    X["复购率"] = months / span
    o2 = o.assign(rank=g.cumcount(), n=g["amount"].transform("size"))
    late = o2[o2["rank"] >= o2["n"] - o2["n"] // 2].groupby("cust")["amount"].mean()
    early = o2[o2["rank"] < o2["n"] // 2].groupby("cust")["amount"].mean()
    X["客单价趋势"] = (late / early).reindex(X.index).fillna(1.0)
    X["周末购买占比"] = (o["date"].dt.day_of_week >= 5).groupby(o["cust"]).mean()
    if sales["product"].notna().any():
        X["商品种类数"] = sales[sales["date"].dt.normalize() <= ref].groupby("cust")["product"].nunique().reindex(X.index).fillna(0)
    if len(returns):
        r = returns[returns["date"].dt.normalize() <= ref].groupby("cust")["order"].nunique().reindex(X.index).fillna(0)
        X["退货率"] = r / (X["F"] + r)
    return X


def churn(orders, returns, sales, today, horizon, diag: dict | None = None):
    cut = today - pd.Timedelta(days=horizon)
    hist = features(orders, returns, sales, cut)
    buyers = set(orders.loc[(orders["day"] > cut) & (orders["day"] <= today), "cust"])
    y = (~hist.index.isin(buyers)).astype(int)
    info = {"训练样本（截止日前买过的客户）": len(hist), "其中之后没再买（流失）": int(y.sum()),
            "流失率": f"{y.mean():.1%}" if len(y) else "-"}
    if len(hist) < 100 or y.sum() < 20 or (1 - y).sum() < 20:
        info["说明"] = "历史数据太少或几乎没有流失/留存样本，无法训练流失模型"
        return None, info, None
    if len(hist) > TRAIN_MAX:  # 大店：按流失比例分层抽样训练，打分仍然给所有客户
        hist, _, y, _ = train_test_split(hist, y, train_size=TRAIN_MAX, stratify=y, random_state=SEED)
        info["说明"] = f"客户较多，随机抽 {TRAIN_MAX:,} 人训练模型（按流失比例抽），所有客户都会打分"
    Xtr, Xte, ytr, yte = train_test_split(hist, y, test_size=0.2, stratify=y, random_state=SEED)
    mk = lambda: RandomForestClassifier(n_estimators=300, min_samples_leaf=5, class_weight="balanced",
                                        random_state=SEED, n_jobs=-1)
    m = mk().fit(Xtr, ytr)
    p = m.predict_proba(Xte)[:, 1]
    auc = roc_auc_score(yte, p)
    info.update({"测试集 ROC-AUC": round(auc, 3), "测试集 F1": round(f1_score(yte, p >= 0.5), 3)})
    if diag is not None:  # 测试集的 ROC 曲线和混淆矩阵（阈值 0.5），给看板画图
        fpr, tpr, _ = roc_curve(yte, p)
        idx = np.unique(np.linspace(0, len(fpr) - 1, min(len(fpr), 200)).astype(int))
        tn, fp, fn, tp = confusion_matrix(yte, p >= 0.5, labels=[0, 1]).ravel()
        diag["roc"] = {"fpr": [round(float(v), 4) for v in fpr[idx]], "tpr": [round(float(v), 4) for v in tpr[idx]], "auc": round(auc, 3)}
        diag["cm"] = {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp), "n": int(len(yte))}
    # 模型可不可信：流失率极端或 AUC 太低时提醒，别让运营人员盲目照着名单做
    if y.mean() > 0.95:
        info["提醒"] = "几乎所有客户都只买一次就不再来，流失预测意义不大；这家店的重点应是提高复购（首单后引导第二单）"
    elif auc < 0.65:
        info["提醒"] = "模型区分能力较弱（AUC < 0.65），流失概率仅供参考"
    else:
        info["提醒"] = "模型可用：可以按流失概率安排挽回"
    model = mk().fit(hist, y)
    imp = pd.Series(model.feature_importances_, index=hist.columns).sort_values(ascending=False)
    now = features(orders, returns, sales, today)
    prob = pd.Series(model.predict_proba(now[hist.columns])[:, 1], index=now.index)
    return prob, info, imp


def advise(seg: str, p) -> tuple[str, str]:
    base = seg.rstrip("ABCD")
    if pd.isna(p):
        return "-", PLAN[base]
    if p >= 0.6:
        return "高", ("客服一对一回访 + 专属召回优惠券" if base in ("高价值活跃客户", "流失风险客户") else "批量发召回优惠券")
    if p >= 0.3:
        return "中", "推送新品和第二单优惠，保持联系"
    return "低", PLAN[base]


# ---------------- 4. 备货预警 ----------------
def stock(orders: pd.DataFrame, today: pd.Timestamp) -> tuple[dict, pd.DataFrame | None]:
    s = orders.groupby("day")["amount"].sum()
    s = s.reindex(pd.date_range(s.index.min(), today, freq="D"), fill_value=0.0)
    res = {"过去 30 天日均销售额": round(float(s.iloc[-30:].mean()), 2)}
    if len(s) >= 400:
        o = today + pd.Timedelta(days=1)
        ly = o - pd.Timedelta(days=364)
        nxt = float(s[ly:ly + pd.Timedelta(days=29)].mean())
        prv = float(s[ly - pd.Timedelta(days=30):ly - pd.Timedelta(days=1)].mean())
        ratio = nxt / prv if prv > 0 else np.nan
        res["去年同期：之后 30 天 / 之前 30 天"] = f"{ratio - 1:+.0%}" if pd.notna(ratio) else "-"
        res["预计未来 30 天日均销售额"] = round(res["过去 30 天日均销售额"] * ratio, 2) if pd.notna(ratio) else "-"
        res["结论"] = ("【预警】预计大涨，请提前备货" if ratio > ALERT else "【下降】预计明显下降，减少进货" if ratio < 0.8
                     else "【正常】按正常节奏补货")
    else:
        res["结论"] = "历史不足 400 天，无法用去年同期规则；请参考下面的 7 天预测"
    fc = None
    if len(s) >= 56:
        from statsmodels.tsa.holtwinters import ExponentialSmoothing
        hw = ExponentialSmoothing(s, trend="add", damped_trend=True, seasonal="add", seasonal_periods=7).fit()
        f = hw.forecast(7).clip(lower=0)
        wd = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
        fc = pd.DataFrame({"日期": f.index.strftime("%Y-%m-%d"), "星期": [wd[d.day_of_week] for d in f.index],
                           "预测销售额": f.round(0).values})
    return res, fc


def season(orders: pd.DataFrame, today: pd.Timestamp) -> dict:
    """时间规律：月度销售额、一周中各天的平均销售额、季节分解的趋势，以及最后 28 天的预测检验（Holt-Winters）。"""
    s = orders.groupby("day")["amount"].sum()
    s = s.reindex(pd.date_range(s.index.min(), today, freq="D"), fill_value=0.0)
    out = {}
    m = s.groupby(s.index.to_period("M")).sum()
    out["month"] = {"x": [str(x) for x in m.index], "y": [round(float(v), 2) for v in m.values]}
    wd = s.groupby(s.index.dayofweek).mean().reindex(range(7), fill_value=0)
    out["week"] = {"x": ["周一", "周二", "周三", "周四", "周五", "周六", "周日"], "y": [round(float(v), 2) for v in wd.values]}
    if len(s) >= 28:
        from statsmodels.tsa.seasonal import seasonal_decompose
        tr = seasonal_decompose(s, period=7, model="additive", extrapolate_trend="freq").trend
        w = tr.resample("W").mean()
        out["trend"] = {"x": [f"{d:%Y-%m-%d}" for d in w.index], "y": [round(float(v), 2) for v in w.values]}
    if len(s) >= 84:  # 用前面的数据拟合，预测最后 28 天，和真实值比较
        from statsmodels.tsa.holtwinters import ExponentialSmoothing
        train, test = s.iloc[:-28], s.iloc[-28:]
        f = ExponentialSmoothing(train, trend="add", damped_trend=True, seasonal="add", seasonal_periods=7).fit().forecast(28).clip(lower=0)
        nz = test > 0
        mape = float((abs(f[nz] - test[nz]) / test[nz]).mean()) if nz.any() else None
        out["test"] = {"x": [f"{d:%m-%d}" for d in test.index], "actual": [round(float(v), 2) for v in test.values],
                       "pred": [round(float(v), 2) for v in f.values], "mape": None if mape is None else round(mape, 3)}
    return out


def region_compare(rfm: pd.DataFrame, top: int = 6, min_n: int = 30) -> dict | None:
    """地区对比：客户最多的几个地区（每个至少 min_n 人），各客群占比 %。只有一个地区时返回 None。"""
    if "地区" not in rfm:
        return None
    r = rfm["地区"].replace({"": np.nan, "nan": np.nan}).dropna()
    cnt = r.value_counts()
    keep = cnt[cnt >= min_n].head(top)
    if len(keep) < 2:
        return None
    tab = pd.crosstab(r[r.isin(keep.index)], rfm.loc[r[r.isin(keep.index)].index, "客群"], normalize="index") * 100
    tab = tab.reindex(keep.index)
    return {"regions": [str(x) for x in tab.index], "n": [int(keep[x]) for x in tab.index], "segments": [str(c) for c in tab.columns],
            "values": [[round(float(v), 1) for v in tab[c].values] for c in tab.columns]}


# ---------------- 5. 写 Excel ----------------
def write_excel(path: Path, sheets: dict) -> None:
    from openpyxl.styles import Alignment, Font, PatternFill
    path.parent.mkdir(parents=True, exist_ok=True)
    with pd.ExcelWriter(path, engine="openpyxl") as w:
        for name, df in sheets.items():
            df.to_excel(w, sheet_name=name, index=False)
            ws = w.sheets[name]
            for cell in ws[1]:
                cell.font = Font(bold=True, color="FFFFFF")
                cell.fill = PatternFill("solid", fgColor="1F4E79")
                cell.alignment = Alignment(horizontal="center")
            for col in ws.columns:
                width = max(len(str(c.value)) * (2 if any(ord(ch) > 0x2E80 for ch in str(c.value)) else 1)
                            for c in col if c.value is not None) if any(c.value is not None for c in col) else 8
                ws.column_dimensions[col[0].column_letter].width = min(max(width + 2, 8), 60)
            ws.freeze_panes = "A2"
            if "风险" in df.columns:
                k = list(df.columns).index("风险") + 1
                fill = {"高": "F8CBAD", "中": "FFE699", "低": "C6E0B4"}
                for row in ws.iter_rows(min_row=2):
                    v = row[k - 1].value
                    if v in fill:
                        for c in row:
                            c.fill = PatternFill("solid", fgColor=fill[v])


def main() -> None:
    ap = argparse.ArgumentParser(description="通用电商运营报表：客户分群 + 流失预警 + 备货建议")
    ap.add_argument("config", help="配置文件（JSON），见 tool/使用说明.md")
    args = ap.parse_args()
    try:
        cfg = json.loads(Path(args.config).read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        sys.exit(f"配置有误：找不到配置文件 {args.config}")
    except json.JSONDecodeError as e:
        sys.exit(f"配置有误：配置文件格式不对（第 {e.lineno} 行第 {e.colno} 列附近）。"
                 "常见原因：少了逗号或引号、用了中文引号、Windows 路径里的反斜杠要写成 / 或 \\\\")
    run(cfg)


def run(cfg: dict, keep: dict | None = None) -> Path:
    """按配置生成运营报表，返回 Excel 路径（命令行和双击版界面都调用它）。
    keep：传入一个字典时，把分析结果（表格、图表数据）也放进去，给网页版看板用。"""
    cur = cfg.get("currency", "")
    horizon = int(cfg.get("churn_days", 90))
    out = Path(cfg.get("output", "tool/output/运营报表.xlsx"))
    out = out if out.is_absolute() else BASE / out

    print("1/5 读数据……")
    sales, returns = load(cfg)
    orders = to_orders(sales)
    today = pd.Timestamp(cfg["today"]) if cfg.get("today") else orders["day"].max()
    orders = orders[orders["day"] <= today]
    print(f"    {orders['cust'].nunique():,} 个客户，{len(orders):,} 个订单，"
          f"{orders['day'].min():%Y-%m-%d} 至 {today:%Y-%m-%d}；退货/负金额 {len(returns):,} 行")

    print("2/5 客户分群……")
    span = (today - orders["day"].min()).days
    if horizon > span / 3:
        print(f"    注意：数据只有 {span} 天，“{horizon} 天不买算流失”偏长，建议改成 {max(14, span // 4)} 天左右")
    diag = {}
    rfm, prof, k = segment(orders, today, horizon, diag)
    print(f"    分成 {k} 群：" + "、".join(f"{n} {r['占比%']:.1f}%" for n, r in prof.iterrows()))

    print(f"3/5 流失预警（未来 {horizon} 天）……")
    prob, info, imp = churn(orders, returns, sales, today, horizon, diag)
    print("    " + "；".join(f"{a}：{b}" for a, b in info.items()))
    rfm["流失概率"] = prob.reindex(rfm.index) if prob is not None else np.nan
    adv = [advise(s, p) for s, p in zip(rfm["客群"], rfm["流失概率"])]
    rfm["风险"], rfm["建议"] = [a for a, _ in adv], [b for _, b in adv]

    print("4/5 备货预警……")
    st, fc = stock(orders, today)
    print("    " + str(st.get("结论")))

    print("5/5 写 Excel……")
    detail = rfm.reset_index().rename(columns={"cust": "客户", "R": "距上次购买天数", "F": "订单数", "M": f"累计消费{cur}"})
    detail["流失概率"] = detail["流失概率"].round(3)
    if detail["地区"].replace({"": np.nan, "nan": np.nan}).isna().all():  # 没有地区信息就不显示这一列
        detail = detail.drop(columns="地区")
    detail = detail.sort_values(["流失概率", f"累计消费{cur}"], ascending=[False, False])
    valuable = detail["客群"].str.rstrip("ABCD").isin(["高价值活跃客户", "流失风险客户"])
    rescue = detail[valuable & (detail["流失概率"] >= 0.5)].sort_values(f"累计消费{cur}", ascending=False)
    summary = pd.DataFrame([
        ("店铺", cfg.get("shop_name", "")), ("数据文件", cfg["data"]),
        ("数据时间范围", f"{orders['day'].min():%Y-%m-%d} 至 {today:%Y-%m-%d}（today = 最后一天）"),
        ("客户数", f"{len(rfm):,}"), ("订单数", f"{len(orders):,}"), ("客群数（自动选择）", k),
        (f"未来 {horizon} 天流失模型", "；".join(f"{a}：{b}" for a, b in info.items())),
        ("挽回名单人数", f"{len(rescue):,}（高价值/流失风险客群里流失概率 ≥ 50%）"),
        ("备货结论", st.get("结论")),
        ("怎么用", "看“挽回名单”安排客服回访；看“客群概览”定营销策略；看“备货预警”定进货量"),
    ], columns=["项目", "内容"])
    # 大店：Excel 每页最多约 104 万行，而且几十万行也很难打开；超过 EXCEL_MAX 行时 Excel 只放风险最高的部分，完整名单另存 CSV
    big = {}
    for name, df in (("客户明细", detail), ("挽回名单", rescue)):
        if len(df) > EXCEL_MAX:
            f = out.with_name(f"{out.stem}_{name}.csv")
            f.parent.mkdir(parents=True, exist_ok=True)
            df.to_csv(f, index=False, encoding="utf-8-sig")
            big[name] = df.head(EXCEL_MAX)
            summary.loc[len(summary)] = (f"{name}（完整）", f"共 {len(df):,} 行，Excel 里只放前 {EXCEL_MAX:,} 行；完整的在 {f.name}")
    sheets = {
        "总览": summary,
        "客群概览": prof.reset_index().rename(columns={"群号": "客群", "M中位数": f"M中位数{cur}"}).round(2),
        "挽回名单": big.get("挽回名单", rescue),
        "客户明细": big.get("客户明细", detail),
        "备货预警": pd.DataFrame(list(st.items()), columns=["项目", "内容"]),
    }
    if fc is not None:
        sheets["未来7天销量预测"] = fc
    if imp is not None:
        sheets["模型评估"] = pd.concat([pd.DataFrame(list(info.items()), columns=["项目", "内容"]),
                                    pd.DataFrame({"项目": "特征重要性：" + imp.index, "内容": imp.round(3).values})])
    # 客群画像：每个客群里各属性（如年龄段）的占比 %
    for col in [c for c in orders.columns if c.startswith("attr:")]:
        per_cust = most_common(orders, "cust", col).reindex(rfm.index).fillna("未知")
        tab = pd.crosstab(rfm["客群"], per_cust, normalize="index") * 100
        tab = tab.reindex(prof.index).round(1)
        tab.index.name, tab.columns.name = "客群", None
        tab.insert(0, "人数", prof["人数"])
        name = col.split(":", 1)[1]
        sheets[f"客群画像_{name}"[:31]] = tab.reset_index().rename(columns={"index": "客群"})
        if keep is not None:
            keep.setdefault("画像", {})[name] = tab
        print(f"    客群画像（{name}，各客群占比 %）：\n" + tab.drop(columns="人数").to_string())
    write_excel(out, sheets)
    print(f"完成：{out}")
    if keep is not None:
        keep.update({
            "out": out, "cur": cur, "horizon": horizon, "k": k, "today": today, "start": orders["day"].min(),
            "n_cust": len(rfm), "n_orders": len(orders), "detail": detail, "rescue": rescue, "prof": prof,
            "info": info, "imp": imp, "stock": st, "fc": fc, "daily": orders.groupby("day")["amount"].sum(),
            "shop": cfg.get("shop_name", ""), "diag": diag, "season": season(orders, today), "regions": region_compare(rfm),
        })
    return out


if __name__ == "__main__":
    main()
