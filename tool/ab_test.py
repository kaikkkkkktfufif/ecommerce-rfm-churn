"""A/B 测试工具：验证“挽回名单 + 发券”到底有没有用。

第一步  分组（发券前）：
    python tool/ab_test.py split 运营报表.xlsx --提升 0.05
    从运营报表的“挽回名单”里，按风险等级分层随机分成“实验组（发券）”和“对照组（不发）”，
    并估算：要看出“回购率提高 5 个百分点”至少要多少人（统计功效 80%，显著性 5%）。
    输出：同目录下 *_AB分组.xlsx（给客服执行；留一列“是否回购”待填）

第二步  分析（观察期结束后，一般 30–90 天）：
    python tool/ab_test.py analyze 运营报表_AB分组.xlsx --券成本 20
    在分组表里填好“是否回购”（1/0），可选“回购金额”，工具算出：
    两组回购率、提升多少、95% 置信区间、p 值（是不是碰巧）、发券的投入产出比（ROI），并给出一句话结论。

方法：两比例 z 检验（statsmodels）。随机种子固定，分组可复现。
"""

import argparse
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from statsmodels.stats.power import NormalIndPower
from statsmodels.stats.proportion import confint_proportions_2indep, proportion_effectsize, proportions_ztest

SEED = 42


def need_per_group(p0: float, lift: float, alpha=0.05, power=0.8) -> int:
    """要看出回购率从 p0 提高到 p0+lift，每组至少要多少人。"""
    p1 = min(p0 + lift, 0.999)
    es = abs(proportion_effectsize(p1, p0))
    return int(np.ceil(NormalIndPower().solve_power(effect_size=es, alpha=alpha, power=power, ratio=1)))


def split(report: Path, lift: float, out: Path | None = None) -> Path:
    df = pd.read_excel(report, sheet_name="挽回名单")
    if df.empty:
        sys.exit("挽回名单是空的，没法做 A/B 测试")
    rng = np.random.default_rng(SEED)
    df["分组"] = ""
    for _, idx in df.groupby("风险").groups.items():  # 分层：每个风险等级内部各一半
        idx = rng.permutation(list(idx))
        half = len(idx) // 2
        df.loc[idx[:half], "分组"] = "实验组（发券）"
        df.loc[idx[half:], "分组"] = "对照组（不发）"
    df["是否回购"] = ""
    df["回购金额"] = ""
    p0 = float(1 - df["流失概率"].mean())  # 不干预时预计的回购率
    n_need = need_per_group(p0, lift)
    n_have = int((df["分组"] == "实验组（发券）").sum())
    ok = n_have >= n_need
    plan = pd.DataFrame([
        ("名单人数", len(df)), ("实验组（发券）", n_have), ("对照组（不发）", len(df) - n_have),
        ("不发券时预计回购率（= 1 − 平均流失概率）", f"{p0:.1%}"),
        ("希望看出的提升", f"+{lift * 100:.0f} 个百分点（{p0:.1%} → {p0 + lift:.1%}）"),
        ("每组至少需要", f"{n_need:,} 人（显著性 5%，功效 80%）"),
        ("够不够", "够" if ok else f"不够：建议把提升目标定大一些，或把名单扩到每组 {n_need:,} 人"),
        ("怎么执行", "只给“实验组”发券；对照组正常对待、不发券；观察期（如 60 天）结束后填“是否回购”（1/0）和“回购金额”，"
                  "再运行：python tool/ab_test.py analyze 本文件"),
    ], columns=["项目", "内容"])
    out = out or report.with_name(report.stem + "_AB分组.xlsx")
    with pd.ExcelWriter(out, engine="openpyxl") as w:
        plan.to_excel(w, sheet_name="说明", index=False)
        df.to_excel(w, sheet_name="分组名单", index=False)
    print(f"分组完成：实验组 {n_have}，对照组 {len(df) - n_have}；每组至少需要 {n_need}（{'够' if ok else '不够'}）")
    print(f"已生成：{out}")
    return out


def analyze(groups: Path, coupon_cost: float) -> dict:
    df = pd.read_excel(groups, sheet_name="分组名单")
    df["是否回购"] = pd.to_numeric(df["是否回购"], errors="coerce")
    if df["是否回购"].isna().all():
        sys.exit("“是否回购”一列还没填（1 = 回购，0 = 没回购）")
    df = df.dropna(subset=["是否回购"])
    t = df[df["分组"].str.startswith("实验组")]
    c = df[df["分组"].str.startswith("对照组")]
    succ = np.array([t["是否回购"].sum(), c["是否回购"].sum()])
    nobs = np.array([len(t), len(c)])
    pt, pc = succ / nobs
    _, p = proportions_ztest(succ, nobs)
    lo, hi = confint_proportions_2indep(succ[0], nobs[0], succ[1], nobs[1], compare="diff", method="wald")
    res = {"实验组人数": int(nobs[0]), "对照组人数": int(nobs[1]), "实验组回购率": pt, "对照组回购率": pc,
           "提升（百分点）": (pt - pc) * 100, "95% 置信区间（百分点）": (lo * 100, hi * 100), "p 值": p}
    amt = pd.to_numeric(df.get("回购金额"), errors="coerce").fillna(0) if "回购金额" in df else None
    if amt is not None and amt.sum() > 0:
        rev_t, rev_c = amt[t.index].mean(), amt[c.index].mean()
        extra = (rev_t - rev_c) * nobs[0]           # 实验组因为发券多出来的收入
        cost = coupon_cost * nobs[0]
        res.update({"实验组人均回购金额": rev_t, "对照组人均回购金额": rev_c, "发券多带来的收入": extra,
                    "发券总成本": cost, "ROI": (extra - cost) / cost if cost else np.nan})
    if p < 0.05 and pt > pc:
        verdict = "有效：发券组回购率显著更高，可以推广"
    elif p < 0.05:
        verdict = "反效果：发券组回购率显著更低，需要检查券的设计"
    else:
        verdict = "看不出差别：可能确实没效果，也可能人太少；不能下“有效”的结论"
    if "ROI" in res and pd.notna(res["ROI"]) and res["ROI"] < 0 and p < 0.05 and pt > pc:
        verdict += "；但按回购金额算不赚钱（ROI < 0），要降低券成本"
    res["结论"] = verdict
    rows = []
    for k, v in res.items():
        if isinstance(v, tuple):
            v = f"{v[0]:+.1f} 到 {v[1]:+.1f}"
        elif k.endswith("回购率"):
            v = f"{v:.1%}"
        elif k == "p 值":
            v = f"{v:.4f}"
        elif isinstance(v, float):
            v = f"{v:,.2f}"
        rows.append((k, v))
    out = groups.with_name(groups.stem + "_结果.xlsx")
    pd.DataFrame(rows, columns=["项目", "内容"]).to_excel(out, index=False)
    for k, v in rows:
        print(f"  {k}：{v}")
    print(f"已生成：{out}")
    return res


def main():
    ap = argparse.ArgumentParser(description="A/B 测试：验证挽回名单 + 发券有没有用")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("split", help="发券前：把挽回名单随机分成实验组 / 对照组")
    s.add_argument("report", type=Path, help="运营报表 Excel（tool/shop_ops.py 的输出）")
    s.add_argument("--提升", dest="lift", type=float, default=0.05, help="希望看出的回购率提升，默认 0.05（5 个百分点）")
    a = sub.add_parser("analyze", help="观察期结束后：算发券效果")
    a.add_argument("groups", type=Path, help="填好“是否回购”的分组表")
    a.add_argument("--券成本", dest="cost", type=float, default=0.0, help="每张券的成本，用来算 ROI")
    args = ap.parse_args()
    if args.cmd == "split":
        split(args.report, args.lift)
    else:
        analyze(args.groups, args.cost)


if __name__ == "__main__":
    main()
