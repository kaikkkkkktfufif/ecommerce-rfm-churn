"""Day 5：时间序列（回应老师第 3 点：时间维度 + 时序模型 + 提前预警）。

输入：data/cleaned/uci_clean.csv、data/cleaned/olist_orders_clean.csv
1. UCI 按天汇总销售额（没营业的日子记 0，主要是周六和圣诞假期）
   异常值：去掉 2 笔“当天下单、当天整单取消”的超大订单（客户 16446 的 80,995 件，2011-12-09；
   客户 12346 的 74,215 件，2011-01-18）。清洗时去掉了取消行，但原订单还在，不去掉会造成假的销量尖峰。
2. 季节分解（statsmodels seasonal_decompose，周期 7 天，加法模型）：趋势 + 季节 + 残差
3. 节日效应：和“事件前 365 天的营业日日均”比，高出百分之几
   - 英国黑五（2010-11-26、2011-11-25）当天、黑五到网络星期一（周五–周一）
   - 圣诞节前两周（12-11 至 12-24）：只有 2010 年有完整数据（2009 年之前没有历史，2011 年数据到 12-09 就结束）
   - 9–11 月旺季
   - 巴西 Olist 黑五（2017-11-24）当天和周五–周一；2018 年黑五不在数据里（Olist 到 2018-08 结束）
4. 时序模型：Holt-Winters 和 ARIMA（SARIMA，AIC 选阶），再加一个“上周同一天”的朴素预测当对照
   - 用最后 30 天（2011-11-10 至 2011-12-09）当测试集，比较 MAPE（只算有销售的日子，0 不能当分母）
   - 再用全部数据预测未来 30 天
5. 备货预警规则：预测销量 > 过去 30 天日均 × 1.5 → 提前备货；并在 2011 年做每周一次的回测
输出：outputs/figures/05_*.png、outputs/tables/05_*.csv
"""

import itertools
import warnings
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from statsmodels.tsa.holtwinters import ExponentialSmoothing
from statsmodels.tsa.seasonal import seasonal_decompose
from statsmodels.tsa.statespace.sarimax import SARIMAX

warnings.filterwarnings("ignore")

BASE_DIR = Path(__file__).resolve().parent.parent
CLEANED_DIR = BASE_DIR / "data" / "cleaned"
FIG_DIR = BASE_DIR / "outputs" / "figures"
TABLE_DIR = BASE_DIR / "outputs" / "tables"

BLACK_FRIDAY = ["2010-11-26", "2011-11-25"]
BLACK_FRIDAY_BR = ["2017-11-24"]
CANCELLED_GIANT = [(16446, 80995), (12346, 74215)]  # (客户, 数量)：当天下单当天取消的超大订单
ALERT_MULTIPLIER = 1.5
HORIZON = 30
SEASON = 7

plt.rcParams["font.sans-serif"] = ["Microsoft YaHei", "SimHei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False


def mape(actual: pd.Series, pred: pd.Series) -> float:
    mask = actual > 0
    return float((np.abs(actual[mask] - pred[mask]) / actual[mask]).mean() * 100)


def baseline_mean(s: pd.Series, start: str, days: int = 365) -> float:
    """事件开始前 N 天里营业日（销售额 > 0）的日均。默认 365 天（≈全年日均）；
    另给 30 天版本：Olist 2016–2017 年还在快速增长，365 天基准会偏低、把节日效应夸大。"""
    st = pd.Timestamp(start)
    win = s[(s.index >= st - pd.Timedelta(days=days)) & (s.index < st)]
    return float(win[win > 0].mean())


def holiday_effects(uci: pd.Series, bra: pd.Series) -> pd.DataFrame:
    rows = []

    def add(plat, name, s, start, end):
        period = s[start:end]
        base = baseline_mean(s, start)
        base30 = baseline_mean(s, start, days=30)
        avg = float(period[period > 0].mean())
        rows.append({"平台": plat, "事件": name, "日期": f"{start} 至 {end}" if start != end else start,
                     "事件期营业日日均": avg, "前 365 天营业日日均": base, "高出%": (avg / base - 1) * 100,
                     "前 30 天营业日日均": base30, "比前 30 天高%": (avg / base30 - 1) * 100})

    for bf in BLACK_FRIDAY:
        d = pd.Timestamp(bf)
        add("英国 UCI", f"黑五当天 {d.year}", uci, bf, bf)
        add("英国 UCI", f"黑五–网络星期一 {d.year}", uci, bf, str((d + pd.Timedelta(days=3)).date()))
    add("英国 UCI", "圣诞前两周 2010", uci, "2010-12-11", "2010-12-24")
    for y in [2010, 2011]:
        add("英国 UCI", f"9–11 月旺季 {y}", uci, f"{y}-09-01", f"{y}-11-30")
    for bf in BLACK_FRIDAY_BR:
        d = pd.Timestamp(bf)
        add("巴西 Olist", f"黑五当天 {d.year}", bra, bf, bf)
        add("巴西 Olist", f"黑五–网络星期一 {d.year}", bra, bf, str((d + pd.Timedelta(days=3)).date()))
    return pd.DataFrame(rows)


def fit_hw(train: pd.Series):
    return ExponentialSmoothing(train, trend="add", damped_trend=True, seasonal="add",
                                seasonal_periods=SEASON).fit(optimized=True)


def select_arima(train: pd.Series):
    """小范围网格，按 AIC 选 SARIMA(p,d,q)(1,0,1,7)。"""
    best = None
    for p, d, q in itertools.product([0, 1, 2], [0, 1], [0, 1, 2]):
        try:
            res = SARIMAX(train, order=(p, d, q), seasonal_order=(1, 0, 1, SEASON),
                          enforce_stationarity=False, enforce_invertibility=False).fit(disp=False)
        except Exception:
            continue
        if best is None or res.aic < best[1].aic:
            best = ((p, d, q), res)
    return best


def main() -> None:
    FIG_DIR.mkdir(parents=True, exist_ok=True)
    TABLE_DIR.mkdir(parents=True, exist_ok=True)
    pd.set_option("display.width", 200)

    # ---------- 1. 日销售额 ----------
    df = pd.read_csv(CLEANED_DIR / "uci_clean.csv", usecols=["InvoiceDate", "Customer ID", "Quantity", "Sales"],
                     parse_dates=["InvoiceDate"])
    drop = np.zeros(len(df), dtype=bool)
    for cid, qty in CANCELLED_GIANT:
        hit = (df["Customer ID"] == cid) & (df["Quantity"] == qty)
        print(f"去掉已取消超大订单：客户 {cid}，数量 {qty}，金额 £{df.loc[hit, 'Sales'].sum():,.2f}")
        drop |= hit
    df = df[~drop]
    s = df.groupby(df["InvoiceDate"].dt.normalize())["Sales"].sum()
    uci = s.reindex(pd.date_range(s.index.min(), s.index.max(), freq="D"), fill_value=0.0)
    uci.index.name = "日期"
    print(f"UCI 日序列：{uci.index.min():%Y-%m-%d} 至 {uci.index.max():%Y-%m-%d}，{len(uci)} 天，"
          f"其中 {int((uci == 0).sum())} 天没有销售（周六 {int(((uci == 0) & (uci.index.day_of_week == 5)).sum())} 天）")

    od = pd.read_csv(CLEANED_DIR / "olist_orders_clean.csv", parse_dates=["order_purchase_timestamp"])
    b = od.groupby(od["order_purchase_timestamp"].dt.normalize())["订单金额"].sum()
    bra = b.reindex(pd.date_range(b.index.min(), b.index.max(), freq="D"), fill_value=0.0)

    # ---------- 2. 季节分解 ----------
    dec = seasonal_decompose(uci, model="additive", period=SEASON)
    fig, axes = plt.subplots(4, 1, figsize=(13, 9), sharex=True)
    for ax, (ser, title) in zip(axes, [(dec.observed, "原始日销售额"), (dec.trend, "趋势（7 天移动平均）"),
                                       (dec.seasonal, "季节（一周内的规律）"), (dec.resid, "残差")]):
        ax.plot(ser.index, ser.values / 1000, lw=0.8)
        ax.set_ylabel("千英镑")
        ax.set_title(title, fontsize=11, loc="left")
    for bf in BLACK_FRIDAY:
        for ax in axes[:2]:
            ax.axvline(pd.Timestamp(bf), color="#d62728", ls=":", lw=1)
    fig.suptitle("UCI 日销售额季节分解（红色虚线 = 黑五）", fontsize=13)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "05_季节分解.png", dpi=150)
    plt.close(fig)
    week = dec.seasonal.groupby(dec.seasonal.index.day_name()).mean()
    order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    cn = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
    week = week.reindex(order).set_axis(cn)
    print("\n一周季节项（相对平均水平，英镑）：")
    print(week.round(0).to_string())

    # ---------- 3. 节日效应 ----------
    eff = holiday_effects(uci, bra)
    print("\n节日效应（和事件前 365 天营业日日均比）：")
    print(eff.round(1).to_string(index=False))
    eff.round(2).to_csv(TABLE_DIR / "05_节日效应.csv", index=False, encoding="utf-8-sig")

    monthly = uci.resample("MS").sum()
    fig, axes = plt.subplots(1, 2, figsize=(15, 4.8), gridspec_kw={"width_ratios": [1.6, 1]})
    ax = axes[0]
    colors = ["#dd8452" if m.month in (9, 10, 11) else "#4c72b0" for m in monthly.index]
    ax.bar(monthly.index.strftime("%y-%m"), monthly.values / 1e6, color=colors)
    ax.set_ylabel("月销售额（百万英镑）")
    ax.set_title("英国 UCI 月销售额（橙色 = 9–11 月）")
    ax.tick_params(axis="x", rotation=90, labelsize=8)
    ax.text(0.01, 0.95, "注：2011-12 只有 9 天数据", transform=ax.transAxes, fontsize=9, color="gray", va="top")
    ax = axes[1]
    e = eff.copy()
    e["标签"] = e["平台"].str[:2] + "·" + e["事件"]
    yy = np.arange(len(e))
    ax.barh(yy - 0.2, e["高出%"], 0.4, color="#4c72b0", label="比前 365 天（≈全年日均）")
    ax.barh(yy + 0.2, e["比前 30 天高%"], 0.4, color="#dd8452", label="比前 30 天")
    for i, (v1, v2) in enumerate(zip(e["高出%"], e["比前 30 天高%"])):
        for v, off in [(v1, -0.2), (v2, 0.2)]:
            ax.text(v + (5 if v >= 0 else -5), i + off, f"{v:+.0f}%", va="center",
                    ha="left" if v >= 0 else "right", fontsize=8)
    ax.set_yticks(yy)
    ax.set_yticklabels(e["标签"], fontsize=9)
    ax.axvline(0, color="gray", lw=0.8)
    ax.invert_yaxis()
    ax.set_xlabel("事件期营业日日均比基准高出（%）")
    ax.set_title("节日 / 旺季效应（两种基准）")
    ax.legend(fontsize=8, loc="lower right")
    lo = min(e["高出%"].min(), e["比前 30 天高%"].min())
    hi = max(e["高出%"].max(), e["比前 30 天高%"].max())
    ax.set_xlim(min(0, lo) - 60, hi + 150)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "05_节日效应.png", dpi=150)
    plt.close(fig)

    # ---------- 4. 预测：最后 30 天当测试集 ----------
    train, test = uci.iloc[:-HORIZON], uci.iloc[-HORIZON:]
    hw = fit_hw(train)
    hw_pred = pd.Series(hw.forecast(HORIZON).values, index=test.index).clip(lower=0)
    order_sel, ar = select_arima(train)
    ar_pred = pd.Series(ar.forecast(HORIZON).values, index=test.index).clip(lower=0)
    naive = pd.Series(uci.shift(SEASON).iloc[-HORIZON:].values, index=test.index)
    res = pd.DataFrame([
        {"模型": "Holt-Winters（阻尼趋势 + 周季节）", "MAPE%": mape(test, hw_pred),
         "MAE（英镑）": float((test - hw_pred).abs().mean())},
        {"模型": f"SARIMA{order_sel}(1,0,1,7)（AIC 选阶）", "MAPE%": mape(test, ar_pred),
         "MAE（英镑）": float((test - ar_pred).abs().mean())},
        {"模型": "对照：上周同一天", "MAPE%": mape(test, naive), "MAE（英镑）": float((test - naive).abs().mean())},
    ])
    print(f"\n预测对比（测试集 {test.index.min():%Y-%m-%d} 至 {test.index.max():%Y-%m-%d}，MAPE 只算有销售的日子）：")
    print(res.round(1).to_string(index=False))
    res.round(3).to_csv(TABLE_DIR / "05_预测模型对比.csv", index=False, encoding="utf-8-sig")

    # ---------- 5. 未来 30 天 + 预警 ----------
    hw_full = fit_hw(uci)
    fut_idx = pd.date_range(uci.index.max() + pd.Timedelta(days=1), periods=HORIZON, freq="D")
    fut_hw = pd.Series(hw_full.forecast(HORIZON).values, index=fut_idx).clip(lower=0)
    ar_full = SARIMAX(uci, order=order_sel, seasonal_order=(1, 0, 1, SEASON),
                      enforce_stationarity=False, enforce_invertibility=False).fit(disp=False)
    fut_ar = pd.Series(ar_full.forecast(HORIZON).values, index=fut_idx).clip(lower=0)
    past30 = float(uci.iloc[-30:].mean())
    thr = past30 * ALERT_MULTIPLIER
    n_alert = int((fut_hw > thr).sum())
    print(f"\n未来 30 天预测（{fut_idx.min():%Y-%m-%d} 至 {fut_idx.max():%Y-%m-%d}）：Holt-Winters 日均 £{fut_hw.mean():,.0f}，"
          f"SARIMA 日均 £{fut_ar.mean():,.0f}")
    print(f"预警阈值 = 过去 30 天日均 £{past30:,.0f} × {ALERT_MULTIPLIER} = £{thr:,.0f}；Holt-Winters 预测超过阈值的天数：{n_alert}")
    pd.DataFrame({"Holt-Winters": fut_hw, "SARIMA": fut_ar}).round(0).to_csv(
        TABLE_DIR / "05_未来30天预测.csv", encoding="utf-8-sig")

    fig, ax = plt.subplots(figsize=(13, 4.8))
    hist = uci["2011-09-01":]
    ax.plot(hist.index, hist / 1000, color="gray", lw=1, label="实际")
    ax.plot(hw_pred.index, hw_pred / 1000, color="#4c72b0", lw=1.6, label=f"Holt-Winters 测试（MAPE {res.iloc[0]['MAPE%']:.1f}%）")
    ax.plot(ar_pred.index, ar_pred / 1000, color="#dd8452", lw=1.6, label=f"SARIMA 测试（MAPE {res.iloc[1]['MAPE%']:.1f}%）")
    ax.plot(fut_hw.index, fut_hw / 1000, "--", color="#4c72b0", lw=1.4, label="Holt-Winters 未来 30 天")
    ax.plot(fut_ar.index, fut_ar / 1000, "--", color="#dd8452", lw=1.4, label="SARIMA 未来 30 天")
    ax.axhline(thr / 1000, color="#d62728", ls=":", lw=1.2, label=f"备货预警线（过去 30 天日均 × {ALERT_MULTIPLIER}）")
    ax.axvline(test.index.min(), color="black", ls=":", lw=0.8)
    ax.axvline(pd.Timestamp(BLACK_FRIDAY[1]), color="#d62728", ls="--", lw=0.8)
    ax.text(pd.Timestamp(BLACK_FRIDAY[1]), ax.get_ylim()[1] * 0.95, " 黑五", color="#d62728", fontsize=9, va="top")
    ax.set_ylabel("日销售额（千英镑）")
    ax.set_title("UCI 日销售额预测：测试期对比 + 未来 30 天")
    ax.legend(fontsize=8.5, ncol=2, loc="upper left")
    fig.tight_layout()
    fig.savefig(FIG_DIR / "05_预测图.png", dpi=150)
    plt.close(fig)

    # ---------- 6. 预警规则回测（2011 年每周一个起点，用 Holt-Winters） ----------
    rows = []
    for origin in pd.date_range("2011-01-03", uci.index.max() - pd.Timedelta(days=HORIZON), freq="7D"):
        tr = uci[:origin - pd.Timedelta(days=1)]
        fc = pd.Series(fit_hw(tr).forecast(HORIZON).values, index=pd.date_range(origin, periods=HORIZON))
        act = uci[origin:origin + pd.Timedelta(days=HORIZON - 1)]
        base = float(tr.iloc[-30:].mean())
        # 同比规则：去年同期 30 天的涨幅（去年同期 / 去年同期之前 30 天），照搬到今年
        ly = origin - pd.Timedelta(days=364)
        ly_next = float(uci[ly:ly + pd.Timedelta(days=HORIZON - 1)].mean())
        ly_prev = float(uci[ly - pd.Timedelta(days=30):ly - pd.Timedelta(days=1)].mean())
        yoy_fc = base * ly_next / ly_prev
        rows.append({
            "起点": origin.date(), "过去30天日均": base,
            "预测30天日均": float(fc.mean()), "同比预测30天日均": yoy_fc, "实际30天日均": float(act.mean()),
            "预测预警": fc.mean() > base * ALERT_MULTIPLIER,
            "同比预警": yoy_fc > base * ALERT_MULTIPLIER,
            "实际达到1.5倍": act.mean() > base * ALERT_MULTIPLIER,
            "实际比过去30天高%": (act.mean() / base - 1) * 100,
        })
    bt = pd.DataFrame(rows)
    n_real = int(bt["实际达到1.5倍"].sum())
    summary = []
    for col, name in [("预测预警", "Holt-Winters 预测"), ("同比预警", "去年同期涨幅（同比）")]:
        n_alert, n_hit = int(bt[col].sum()), int((bt[col] & bt["实际达到1.5倍"]).sum())
        summary.append({"预警方法": name, "发出预警次数": n_alert, "其中预警正确": n_hit,
                        "实际需要备货次数": n_real, "漏报": n_real - n_hit, "误报": n_alert - n_hit})
    summary = pd.DataFrame(summary)
    print(f"\n预警规则回测（2011 年每周一个起点，共 {len(bt)} 个；规则 = 未来 30 天日均 > 过去 30 天日均 × {ALERT_MULTIPLIER}）：")
    print(summary.to_string(index=False))
    print(f"实际涨幅最大 {bt['实际比过去30天高%'].max():.0f}%（起点 {bt.loc[bt['实际比过去30天高%'].idxmax(), '起点']}）")
    print(bt[bt["预测预警"] | bt["同比预警"] | bt["实际达到1.5倍"]].round(0).to_string(index=False))
    summary.to_csv(TABLE_DIR / "05_预警回测汇总.csv", index=False, encoding="utf-8-sig")
    bt.round(1).to_csv(TABLE_DIR / "05_预警规则回测.csv", index=False, encoding="utf-8-sig")
    print(f"\n图已保存到 {FIG_DIR}")


if __name__ == "__main__":
    main()
