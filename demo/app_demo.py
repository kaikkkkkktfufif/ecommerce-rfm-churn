"""应用场景演示：把分群、流失预测、销量预测用在“电商运营日常工作”里。

假设今天是 2011-12-09（UCI 数据的最后一天），运营人员要做三件事：
  场景 1  查客户：输入客户编号 → 他属于哪个客群、流失概率多少、建议怎么做
  场景 2  出挽回名单：本月最该挽回的高价值客户
  场景 3  备货预警：未来 30 天要不要多备货；下周每天大概卖多少

用法：
  python demo/app_demo.py                 # 依次演示三个场景（场景 1 用几个示例客户）
  python demo/app_demo.py 客户编号 ...     # 场景 1 查指定客户
要先跑完 src/01–05。模型和规则与报告一致：
- 客群：src/02_rfm_kmeans.py 的 K-Means 四群（data/cleaned/uci_rfm.csv）
- 流失模型：src/04_churn.py 的随机森林 + 10 个特征，用 2011-06-09 的历史窗口训练（已知后 90 天结果），
  再对“今天”（2011-12-09）的客户特征打分 → 预测未来 90 天会不会流失
- 备货：src/05_timeseries.py 的 Holt-Winters 和“去年同期涨幅”规则
"""

import importlib.util
import sys
import warnings
from pathlib import Path

import pandas as pd
from sklearn.ensemble import RandomForestClassifier

warnings.filterwarnings("ignore")
BASE = Path(__file__).resolve().parent.parent
TODAY = "2011-12-09"


def load(name: str):
    """导入 src/ 下以数字开头的脚本（不能直接 import）。"""
    spec = importlib.util.spec_from_file_location(name, BASE / "src" / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


churn = load("04_churn")
ts = load("05_timeseries")

ACTION = {
    "高价值活跃客户": "VIP 维护：专属折扣、新品优先",
    "流失风险客户": "马上召回：发召回优惠券 + 客服回访",
    "新客户/潜力客户": "促第二单：推第二单优惠",
    "沉睡低价值客户": "低成本触达：只做群发",
}


def line(title: str = "") -> None:
    print("\n" + "=" * 60)
    if title:
        print(title)
        print("=" * 60)


def train_and_score() -> pd.DataFrame:
    """用历史窗口训练，再给今天的客户打流失分。"""
    churn.FEATURE_END, churn.OBSERVE_END = "2011-06-09", "2011-09-07"
    hist = churn.build_dataset()
    model = RandomForestClassifier(n_estimators=500, min_samples_leaf=5, class_weight="balanced",
                                   random_state=42, n_jobs=-1)
    model.fit(hist[churn.ALL_COLS], hist["流失"])
    churn.FEATURE_END, churn.OBSERVE_END = TODAY, TODAY  # 今天的特征（没有未来数据，标签不用）
    now = churn.build_dataset()
    now["流失概率"] = model.predict_proba(now[churn.ALL_COLS])[:, 1]
    seg = pd.read_csv(BASE / "data" / "cleaned" / "uci_rfm.csv", index_col="Customer ID")
    now = now.join(seg[["客群", "国家"]])
    print(f"模型：随机森林，用 {len(hist):,} 个客户的历史数据训练（2011-06-09 前的行为 → 之后 90 天是否流失）")
    print(f"打分：{len(now):,} 个客户，用截至 {TODAY} 的行为预测未来 90 天")
    return now


def scene1(now: pd.DataFrame, ids: list[int]) -> None:
    line("场景 1  查客户：输入客户编号，看他是谁、会不会走、该怎么做")
    for cid in ids:
        if cid not in now.index:
            print(f"\n客户 {cid}：没有找到")
            continue
        r = now.loc[cid]
        level = "高" if r["流失概率"] >= 0.7 else ("中" if r["流失概率"] >= 0.4 else "低")
        print(f"\n客户 {cid}（{r['国家']}）")
        print(f"  最近一次购买：{int(r['R'])} 天前   订单数：{int(r['F'])}   累计消费：£{r['M']:,.0f}")
        print(f"  复购率（活跃月份占比）：{r['复购率']:.0%}   平均购买间隔：{r['平均购买间隔']:.0f} 天")
        print(f"  所属客群：{r['客群']}")
        print(f"  未来 90 天流失概率：{r['流失概率']:.0%}（{level}风险）")
        print(f"  建议：{ACTION[r['客群']]}")


def scene2(now: pd.DataFrame) -> None:
    line("场景 2  出挽回名单：值得挽回、又最可能流失的客户")
    pool = now[now["客群"].isin(["高价值活跃客户", "流失风险客户"])]
    top = pool.sort_values(["流失概率", "M"], ascending=[False, False])
    top = top[top["流失概率"] >= 0.5].sort_values("M", ascending=False)
    print(f"高价值 + 流失风险两个客群共 {len(pool):,} 人，其中流失概率 ≥ 50% 的有 {len(top):,} 人，"
          f"累计消费 £{top['M'].sum():,.0f}")
    print("按累计消费排序，前 10 名：\n")
    cols = [("客户", 7, "r"), ("国家", 16, "l"), ("客群", 16, "l"), ("流失概率", 10, "r"),
            ("距上次购买", 12, "r"), ("累计消费", 12, "r")]
    print("  ".join(pad(n, w, a) for n, w, a in cols))
    for cid, r in top.head(10).iterrows():
        vals = [str(cid), r["国家"], r["客群"], f"{r['流失概率']:.0%}", f"{int(r['R'])} 天", f"£{r['M']:,.0f}"]
        print("  ".join(pad(v, w, a) for v, (_, w, a) in zip(vals, cols)))
    print("\n注：客群按全部历史消费划分，名单里有些“高价值”客户已经很久没来——他们正是最值得挽回的。")
    print("建议：这些客户交给客服逐个回访；其余高风险客户批量发召回优惠券。")


def pad(text: str, width: int, align: str) -> str:
    """按显示宽度补空格（汉字占 2 格），让中英文混排的表格对齐。"""
    w = sum(2 if ord(ch) > 0x2E80 else 1 for ch in text)
    space = " " * max(width - w, 0)
    return (space + text) if align == "r" else (text + space)


def daily_sales() -> pd.Series:
    df = pd.read_csv(BASE / "data" / "cleaned" / "uci_clean.csv", usecols=["InvoiceDate", "Sales"],
                     parse_dates=["InvoiceDate"])
    s = df.groupby(df["InvoiceDate"].dt.normalize())["Sales"].sum()
    return s.reindex(pd.date_range(s.index.min(), s.index.max(), freq="D"), fill_value=0.0)


def yoy_check(s: pd.Series, origin: str) -> None:
    o = pd.Timestamp(origin)
    past = float(s[o - pd.Timedelta(days=30):o - pd.Timedelta(days=1)].mean())
    ly = o - pd.Timedelta(days=364)
    ly_next = float(s[ly:ly + pd.Timedelta(days=29)].mean())
    ly_prev = float(s[ly - pd.Timedelta(days=30):ly - pd.Timedelta(days=1)].mean())
    fc = past * ly_next / ly_prev
    ratio = fc / past
    print(f"  过去 30 天日均：£{past:,.0f}")
    print(f"  去年同期：之后 30 天比之前 30 天 {ratio - 1:+.0%}")
    print(f"  → 预计未来 30 天日均：£{fc:,.0f}（预警线 = 过去 30 天 × {ts.ALERT_MULTIPLIER} = £{past * ts.ALERT_MULTIPLIER:,.0f}）")
    if ratio > ts.ALERT_MULTIPLIER:
        print("  【预警】预计销量大涨，请提前备货！")
    elif ratio < 0.8:
        print("  【下降】预计销量明显下降：减少进货，注意库存积压")
    else:
        print("  【正常】销量平稳：按正常节奏补货")
    if origin < TODAY:
        act = float(s[o:o + pd.Timedelta(days=29)].mean())
        print(f"  （回头验证：实际未来 30 天日均 £{act:,.0f}，比过去 30 天 {act / past - 1:+.0%}）")


def scene3() -> None:
    line("场景 3  备货预警：未来 30 天要不要多备货？下周每天卖多少？")
    s = daily_sales()
    print(f"\n[A] 今天 {TODAY}：")
    yoy_check(s, "2011-12-10")
    print("\n[B] 回到 2011-09-05（旺季前），系统当时会怎么提醒？")
    yoy_check(s, "2011-09-05")
    print("\n[C] 下周每天的销量预测（Holt-Winters，用来排班和日常补货）：")
    fc = ts.fit_hw(s).forecast(7).clip(lower=0)
    days = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
    for d, v in fc.items():
        bar = "█" * int(v / 2500)
        print(f"  {d:%m-%d} {days[d.day_of_week]}  £{v:>7,.0f}  {bar}")
    print("  注：模型不知道圣诞停业，实际 12 月下旬会更低。")


def main() -> None:
    ids = [int(x) for x in sys.argv[1:]]
    line(f"电商运营助手（演示）  今天：{TODAY}")
    now = train_and_score()
    if ids:
        scene1(now, ids)
        return
    # 示例客户：每个客群各挑一个流失概率最典型的
    demo_ids = []
    for seg, asc in [("高价值活跃客户", True), ("流失风险客户", False)]:
        demo_ids.append(int(now[now["客群"] == seg].sort_values("流失概率", ascending=asc).index[0]))
    scene1(now, demo_ids)
    scene2(now)
    scene3()
    line()


if __name__ == "__main__":
    main()
