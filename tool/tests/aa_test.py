"""A/A 测试：用真实历史数据检验 A/B 测试工具会不会“误报有效”。

做法（英国 UCI 真实数据）：
1. 假装今天是 2011-09-09，用 tool/shop_ops.py 生成当时的挽回名单
2. 用 tool/ab_test.py split 随机分成“实验组 / 对照组”——但两组都没有真的发券（A/A）
3. 用之后 90 天（2011-09-10 至 2011-12-08）的真实订单，填上每个人是否回购、回购金额
4. 用 tool/ab_test.py analyze 分析：两组待遇完全一样，正确结论应是“看不出差别”（p ≥ 0.05）
另外顺便检查：名单上的人实际回购率，和模型预测的（1 − 平均流失概率）差多少。
运行：python tool/tests/aa_test.py（要先跑过 src/01_clean.py）
"""

import importlib.util
import json
import sys
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parents[2]
T = BASE / "tool" / "tests" / "_data"
TODAY, END = "2011-09-09", "2011-12-08"


def load(name):
    spec = importlib.util.spec_from_file_location(name, BASE / "tool" / f"{name}.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def main() -> int:
    T.mkdir(parents=True, exist_ok=True)
    cfg = json.loads((BASE / "tool" / "configs" / "英国UCI.json").read_text(encoding="utf-8"))
    cfg.update({"today": TODAY, "output": str(T / "AA_报表.xlsx"), "shop_name": "A/A 测试（UCI，假装今天是 2011-09-09）"})
    p = T / "AA_配置.json"
    p.write_text(json.dumps(cfg, ensure_ascii=False), encoding="utf-8")
    import subprocess
    subprocess.run([sys.executable, "-W", "ignore", str(BASE / "tool" / "shop_ops.py"), str(p)], check=True)

    ab = load("ab_test")
    groups = ab.split(T / "AA_报表.xlsx", lift=0.05)

    # 用之后 90 天的真实订单回填结果
    uci = pd.read_csv(BASE / "data" / "cleaned" / "uci_clean.csv", usecols=["Customer ID", "InvoiceDate", "Sales"],
                      parse_dates=["InvoiceDate"])
    win = uci[(uci["InvoiceDate"] > pd.Timestamp(TODAY) + pd.Timedelta(days=1)) &
              (uci["InvoiceDate"] < pd.Timestamp(END) + pd.Timedelta(days=1))]
    spend = win.groupby(win["Customer ID"].astype(str))["Sales"].sum()
    g = pd.read_excel(groups, sheet_name=None)
    lst = g["分组名单"]
    lst["客户"] = lst["客户"].astype(str)
    lst["是否回购"] = lst["客户"].isin(spend.index).astype(int)
    lst["回购金额"] = lst["客户"].map(spend).fillna(0).round(2)
    with pd.ExcelWriter(groups, engine="openpyxl") as w:
        g["说明"].to_excel(w, sheet_name="说明", index=False)
        lst.to_excel(w, sheet_name="分组名单", index=False)

    print("\n—— A/A 分析（两组都没发券）——")
    res = ab.analyze(groups, coupon_cost=0)
    pred = 1 - lst["流失概率"].mean()
    real = lst["是否回购"].mean()
    print(f"\n模型预测名单回购率 {pred:.1%}，实际 {real:.1%}")
    ok = res["p 值"] >= 0.05
    print(f"A/A 测试{'通过' if ok else '失败'}：p = {res['p 值']:.3f}（应 ≥ 0.05，即不误报有效）")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
