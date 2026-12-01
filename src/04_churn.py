"""Day 4：特征工程 + 流失预测模型（UCI）。

流失定义（CLAUDE.md 第 3 节，已确定）：
- 特征窗口：2011-06-09（含）之前的所有交易
- 观察窗口：2011-06-10 到 2011-09-07（共 90 天）
- 在特征窗口里买过东西、但观察窗口里一次都没买的客户 = 流失（标签 1）
特征只用特征窗口的数据，标签只看观察窗口，两段不重叠，不会“偷看答案”。

特征（R、F、M + 7 个新特征，回应老师第 2 点）：
  R  距 2011-06-09 多少天没买
  F  订单数
  M  总消费金额（英镑）
  1 平均购买间隔（天）：相邻两次购买日期的平均间隔
  2 购买间隔标准差（天）：买得规不规律
  3 复购率（活跃月份占比）：有购买的月份数 / 从首次购买到截止日的月份数
  4 买过的商品种类数：不同 StockCode 的数量（UCI 没有品类字段，用商品编码代替）
  5 退货率：退货订单数 / （购买订单数 + 退货订单数）
  6 客单价趋势：后一半订单的平均客单价 / 前一半订单的平均客单价（>1 = 越买越多）
  7 周末购买占比：周六、周日下的订单占比
  只买过一次的客户没有“间隔”：平均间隔填“首次购买到截止日的天数”（至少这么久没再买），
  标准差填 0，客单价趋势填 1。

模型：随机森林 + XGBoost，train/test 按 8:2 分层抽样。
对比实验：只用 RFM 3 个特征 vs RFM + 7 个新特征，看新特征有没有用。
输出：ROC-AUC、F1、混淆矩阵、特征重要性、ROC 曲线、测试集高风险客户名单。
"""

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (ConfusionMatrixDisplay, confusion_matrix, f1_score, precision_score,
                             recall_score, roc_auc_score, roc_curve)
from sklearn.model_selection import train_test_split
from xgboost import XGBClassifier

BASE_DIR = Path(__file__).resolve().parent.parent
CLEANED_DIR = BASE_DIR / "data" / "cleaned"
FIG_DIR = BASE_DIR / "outputs" / "figures"
TABLE_DIR = BASE_DIR / "outputs" / "tables"

FEATURE_END = "2011-06-09"   # 特征窗口截止（含当天）
OBSERVE_END = "2011-09-07"   # 观察窗口截止（含当天），共 90 天
SEED = 42

RFM_COLS = ["R", "F", "M"]
NEW_COLS = ["平均购买间隔", "购买间隔标准差", "复购率", "商品种类数", "退货率", "客单价趋势", "周末购买占比"]
ALL_COLS = RFM_COLS + NEW_COLS

plt.rcParams["font.sans-serif"] = ["Microsoft YaHei", "SimHei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False


def build_dataset() -> pd.DataFrame:
    cut = pd.Timestamp(FEATURE_END) + pd.Timedelta(days=1)   # 2011-06-10 00:00
    obs_end = pd.Timestamp(OBSERVE_END) + pd.Timedelta(days=1)

    df = pd.read_csv(
        CLEANED_DIR / "uci_clean.csv",
        usecols=["Invoice", "StockCode", "InvoiceDate", "Customer ID", "Sales"],
        parse_dates=["InvoiceDate"], dtype={"StockCode": str, "Invoice": str},
    )
    ret = pd.read_csv(
        CLEANED_DIR / "uci_returns.csv", usecols=["Invoice", "InvoiceDate", "Customer ID"],
        parse_dates=["InvoiceDate"], dtype={"Invoice": str},
    )
    feat_df = df[df["InvoiceDate"] < cut]
    obs_df = df[(df["InvoiceDate"] >= cut) & (df["InvoiceDate"] < obs_end)]
    ret_df = ret[ret["InvoiceDate"] < cut]

    # 订单级：每张订单一行
    orders = feat_df.groupby("Invoice").agg(
        cid=("Customer ID", "first"), date=("InvoiceDate", "min"), amount=("Sales", "sum")
    ).sort_values("date")
    orders["day"] = orders["date"].dt.normalize()
    cut_day = pd.Timestamp(FEATURE_END)

    g = orders.groupby("cid")
    X = pd.DataFrame({
        "R": (cut_day - g["day"].max()).dt.days,
        "F": g.size(),
        "M": g["amount"].sum(),
    })

    # 1、2 购买间隔：按购买日期（同一天多单算一次）
    def gaps(days: pd.Series) -> np.ndarray:
        d = np.sort(days.unique())
        return np.diff(d).astype("timedelta64[D]").astype(float)

    gap_list = g["day"].apply(gaps)
    first_day = g["day"].min()
    X["平均购买间隔"] = [gp.mean() if len(gp) else (cut_day - first_day[c]).days for c, gp in gap_list.items()]
    X["购买间隔标准差"] = [gp.std() if len(gp) > 1 else 0.0 for gp in gap_list]

    # 3 复购率（活跃月份占比）
    active_months = g["date"].apply(lambda s: s.dt.to_period("M").nunique())
    span_months = (cut_day.to_period("M") - first_day.dt.to_period("M")).apply(lambda p: p.n) + 1
    X["复购率"] = active_months / span_months

    # 4 商品种类数
    X["商品种类数"] = feat_df.groupby("Customer ID")["StockCode"].nunique()

    # 5 退货率
    n_ret = ret_df.groupby("Customer ID")["Invoice"].nunique().reindex(X.index, fill_value=0)
    X["退货率"] = n_ret / (X["F"] + n_ret)

    # 6 客单价趋势：后一半订单均值 / 前一半订单均值
    def trend(a: pd.Series) -> float:
        if len(a) < 2:
            return 1.0
        h = len(a) // 2
        return a.iloc[-h:].mean() / a.iloc[:h].mean()

    X["客单价趋势"] = g["amount"].apply(trend)

    # 7 周末购买占比
    orders["周末"] = orders["date"].dt.day_of_week >= 5
    X["周末购买占比"] = orders.groupby("cid")["周末"].mean()

    # 标签：观察窗口里没买 = 流失
    buyers = set(obs_df["Customer ID"].unique())
    X["流失"] = (~X.index.isin(buyers)).astype(int)
    X.index.name = "Customer ID"
    return X


def fit_models(X_tr, X_te, y_tr, y_te, cols):
    pos_w = (y_tr == 0).sum() / (y_tr == 1).sum()
    models = {
        "随机森林": RandomForestClassifier(
            n_estimators=500, min_samples_leaf=5, class_weight="balanced", random_state=SEED, n_jobs=-1),
        "XGBoost": XGBClassifier(
            n_estimators=400, max_depth=4, learning_rate=0.05, subsample=0.8, colsample_bytree=0.8,
            scale_pos_weight=pos_w, eval_metric="logloss", random_state=SEED, n_jobs=-1),
    }
    out = {}
    for name, m in models.items():
        m.fit(X_tr[cols], y_tr)
        p = m.predict_proba(X_te[cols])[:, 1]
        pred = (p >= 0.5).astype(int)
        out[name] = {
            "model": m, "proba": p, "pred": pred,
            "ROC-AUC": roc_auc_score(y_te, p), "F1": f1_score(y_te, pred),
            "精确率": precision_score(y_te, pred), "召回率": recall_score(y_te, pred),
        }
    return out


def main() -> None:
    FIG_DIR.mkdir(parents=True, exist_ok=True)
    TABLE_DIR.mkdir(parents=True, exist_ok=True)
    pd.set_option("display.width", 200)
    pd.set_option("display.unicode.east_asian_width", True)  # 中文按两格宽对齐，终端表格更整齐
    pd.set_option("display.max_columns", 20)

    data = build_dataset()
    y = data["流失"]
    print(f"样本：{len(data):,} 个客户（特征窗口截止 {FEATURE_END}）")
    print(f"流失：{y.sum():,} 人（{y.mean():.1%}）；留存：{(1 - y).sum():,} 人")
    print("\n特征描述（全体客户）：")
    print(data[ALL_COLS].describe().T.round(2).to_string())
    print("\n流失 vs 留存的特征中位数：")
    med = data.groupby("流失")[ALL_COLS].median().T.rename(columns={0: "留存", 1: "流失"})
    med.columns.name = None
    print(med.round(2).to_string())
    med.round(4).to_csv(TABLE_DIR / "04_流失vs留存特征中位数.csv", encoding="utf-8-sig")

    X_tr, X_te, y_tr, y_te = train_test_split(data, y, test_size=0.2, stratify=y, random_state=SEED)
    print(f"\n训练集 {len(X_tr):,}，测试集 {len(X_te):,}")

    # 对比实验：只用 RFM vs RFM + 新特征
    res_rfm = fit_models(X_tr, X_te, y_tr, y_te, RFM_COLS)
    res_all = fit_models(X_tr, X_te, y_tr, y_te, ALL_COLS)
    rows = []
    for tag, res in [("只用 RFM（3 个特征）", res_rfm), ("RFM + 7 个新特征（10 个）", res_all)]:
        for name, r in res.items():
            rows.append({"特征组": tag, "模型": name, **{k: r[k] for k in ["ROC-AUC", "F1", "精确率", "召回率"]}})
    table = pd.DataFrame(rows)
    print("\n模型结果（测试集，阈值 0.5）：")
    print(table.round(3).to_string(index=False))
    table.round(4).to_csv(TABLE_DIR / "04_模型结果.csv", index=False, encoding="utf-8-sig")

    # 特征重要性（10 个特征的模型）
    imp = pd.DataFrame({
        "随机森林": res_all["随机森林"]["model"].feature_importances_,
        "XGBoost": res_all["XGBoost"]["model"].feature_importances_,
    }, index=ALL_COLS)
    imp = imp / imp.sum()
    imp["平均"] = imp.mean(axis=1)
    imp = imp.sort_values("平均", ascending=False)
    print("\n特征重要性（归一化，按两个模型平均排序）：")
    print(imp.round(3).to_string())
    imp.round(4).to_csv(TABLE_DIR / "04_特征重要性.csv", encoding="utf-8-sig")

    fig, ax = plt.subplots(figsize=(9, 5.2))
    yy = np.arange(len(imp))
    ax.barh(yy - 0.2, imp["随机森林"], 0.4, label="随机森林", color="#4c72b0")
    ax.barh(yy + 0.2, imp["XGBoost"], 0.4, label="XGBoost", color="#dd8452")
    ax.set_yticks(yy)
    ax.set_yticklabels([f"{c}{'（新）' if c in NEW_COLS else ''}" for c in imp.index])
    ax.invert_yaxis()
    ax.set_xlabel("重要性（归一化）")
    ax.set_title("流失预测：特征重要性（标“新”的是 RFM 之外的新特征）")
    ax.legend()
    fig.tight_layout()
    fig.savefig(FIG_DIR / "04_特征重要性.png", dpi=150)
    plt.close(fig)

    # 混淆矩阵
    fig, axes = plt.subplots(1, 2, figsize=(10, 4.3))
    for ax, name in zip(axes, ["随机森林", "XGBoost"]):
        cm = confusion_matrix(y_te, res_all[name]["pred"])
        ConfusionMatrixDisplay(cm, display_labels=["留存", "流失"]).plot(ax=ax, colorbar=False, cmap="Blues")
        ax.set_title(f"{name}（AUC={res_all[name]['ROC-AUC']:.3f}，F1={res_all[name]['F1']:.3f}）")
        ax.set_xlabel("预测")
        ax.set_ylabel("真实")
        print(f"\n{name} 混淆矩阵（行=真实 留存/流失，列=预测 留存/流失）：\n{cm}")
    fig.suptitle("流失预测混淆矩阵（测试集，10 个特征）", fontsize=13)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "04_混淆矩阵.png", dpi=150)
    plt.close(fig)

    # ROC 曲线：4 条
    fig, ax = plt.subplots(figsize=(6.5, 6))
    for tag, res, ls in [("只用 RFM", res_rfm, "--"), ("RFM + 新特征", res_all, "-")]:
        for name, color in [("随机森林", "#4c72b0"), ("XGBoost", "#dd8452")]:
            fpr, tpr, _ = roc_curve(y_te, res[name]["proba"])
            ax.plot(fpr, tpr, ls, color=color, label=f"{name}·{tag}（AUC={res[name]['ROC-AUC']:.3f}）")
    ax.plot([0, 1], [0, 1], ":", color="gray")
    ax.set_xlabel("假阳性率（把留存客户误判成流失）")
    ax.set_ylabel("真阳性率（流失客户被抓到的比例）")
    ax.set_title("ROC 曲线：只用 RFM vs 加新特征")
    ax.legend(fontsize=8.5, loc="lower right")
    fig.tight_layout()
    fig.savefig(FIG_DIR / "04_ROC曲线.png", dpi=150)
    plt.close(fig)

    # 应用：测试集里流失概率最高的客户（用两个模型的平均概率）
    best = X_te[["R", "F", "M"]].copy()
    best["流失概率"] = (res_all["随机森林"]["proba"] + res_all["XGBoost"]["proba"]) / 2
    best["真实是否流失"] = y_te.values
    best = best.sort_values("流失概率", ascending=False)
    top = best.head(int(len(best) * 0.2))
    print(f"\n预警名单：测试集里流失概率最高的 20%（{len(top)} 人），其中真实流失 {top['真实是否流失'].mean():.1%}"
          f"（测试集整体流失率 {y_te.mean():.1%}）")
    best.round(3).head(30).to_csv(TABLE_DIR / "04_流失预警名单_测试集前30.csv", encoding="utf-8-sig")
    print(f"\n图已保存到 {FIG_DIR}")


if __name__ == "__main__":
    main()
