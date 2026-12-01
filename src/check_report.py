"""Day 7：核对报告里的数字和代码输出是否一致。

做法：从 outputs/tables/ 和 docs/数据说明.md 读出每个关键结果，按报告里的写法格式化，
再检查这个字符串是否出现在 report/期末报告.docx 的正文里。全部出现 = 报告数字和代码输出对得上。
运行：python src/check_report.py（要先跑完 01–05）
"""

import re
import sys
import zipfile
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parent.parent
T = BASE / "outputs" / "tables"
DOCX = BASE / "report" / "期末报告.docx"


def doc_text() -> str:
    xml = zipfile.ZipFile(DOCX).read("word/document.xml").decode("utf-8")
    return re.sub(r"<[^>]+>", "", xml)


def tab(name, **kw):
    return pd.read_csv(T / f"{name}.csv", encoding="utf-8-sig", **kw)


def main() -> int:
    text = doc_text()
    checks = []  # (说明, 报告里应出现的字符串)
    pct = lambda x: f"{x:.1f}%"
    sgn = lambda x: f"{x:+.1f}%".replace("-", "−")

    # 数据说明
    note = (BASE / "docs" / "数据说明.md").read_text(encoding="utf-8")
    for label, pat in [("原始行数", r"原始行数：([\d,]+)"), ("清洗后行数", r"清洗后：([\d,]+) 行"),
                       ("UCI 客户数", r"行，([\d,]+) 个客户"), ("UCI 订单数", r"个客户，([\d,]+) 个订单"),
                       ("取消原订单行数", r"原订单：([\d,]+) 行"), ("取消金额", r"金额 (£[\d,]+)"),
                       ("Olist 用户数", r"([\d,]+) 个用户（按"), ("UCI 总销售额", r"总销售额：(£[\d,]+)"),
                       ("Olist 总销售额", r"(R\$[\d,]+)")]:
        checks.append((label, re.search(pat, note).group(1)))

    # Day 2 分群
    p = tab("02_UCI客群画像", index_col=0)
    for name, r in p.iterrows():
        checks += [(f"{name} 人数", f"{int(r['人数']):,}"), (f"{name} 占比", pct(r["占比%"]))]
    k = tab("02_选K结果")
    checks.append(("K=4 轮廓系数", f"{k.loc[k.K == 4, '轮廓系数'].iloc[0]:.3f}"))
    c = tab("02_四国RFM对比", index_col=0)
    checks += [("德国客户数", f"{int(c.loc['德国', '客户数'])}"), ("澳大利亚客户数", f"{int(c.loc['澳大利亚', '客户数'])}"),
               ("德国 M 中位数", f"£{c.loc['德国', 'M中位数']:,.0f}"), ("英国 M 中位数", f"£{c.loc['英国', 'M中位数']:,.0f}")]
    s = tab("02_四国客群占比", index_col=0)
    checks += [("法国高价值占比", pct(s.loc["法国", "高价值活跃客户"])), ("德国沉睡占比", pct(s.loc["德国", "沉睡低价值客户"]))]
    b = tab("02b_基线vs改进", index_col=0)
    checks += [("改进 CH", f"{b.iloc[2]['CH 指数（越大越好）']:,.0f}"), ("基线总分 CH", f"{b.iloc[0]['CH 指数（越大越好）']:,.0f}"),
               ("改进 DB", f"{b.iloc[2]['DB 指数（越小越好）']:.3f}"), ("会员等级最大群", pct(b.iloc[1]["最大群占比%"]))]

    # Day 3 跨平台
    x = tab("03_跨平台对比", index_col=0)
    checks += [("英国复购率", pct(x.loc["复购率%（买过 ≥2 次）", "英国 UCI"])),
               ("巴西复购率", pct(x.loc["复购率%（买过 ≥2 次）", "巴西 Olist"])),
               ("英国人均订单", f"{x.loc['人均订单数', '英国 UCI']:.2f}"),
               ("英国前10%贡献", pct(x.loc["前 10% 用户贡献销售额%", "英国 UCI"])),
               ("巴西前10%贡献", pct(x.loc["前 10% 用户贡献销售额%", "巴西 Olist"]))]
    o = tab("03_Olist客群画像", index_col=0)
    for name, r in o.iterrows():
        checks.append((f"Olist {name} 人数", f"{int(r['人数']):,}"))

    # Day 4 流失
    m = tab("04_模型结果")
    for _, r in m.iterrows():
        checks.append((f"{r['特征组']} {r['模型']} AUC", f"{r['ROC-AUC']:.3f}"))
        checks.append((f"{r['特征组']} {r['模型']} F1", f"{r['F1']:.3f}"))
    imp = tab("04_特征重要性", index_col=0)
    checks.append(("复购率重要性", f"{imp.loc['复购率', '平均']:.3f}"))

    # Day 5 时序
    h = tab("05_节日效应")
    for _, r in h.iterrows():
        checks.append((f"{r['事件']} 比365天", sgn(r["高出%"])))
        checks.append((f"{r['事件']} 比30天", sgn(r["比前 30 天高%"])))
    f = tab("05_预测模型对比")
    for _, r in f.iterrows():
        checks.append((f"{r['模型']} MAPE", pct(r["MAPE%"])))
        checks.append((f"{r['模型']} MAE", f"£{r['MAE（英镑）']:,.0f}"))
    a = tab("05_预警回测汇总")
    for _, r in a.iterrows():
        checks.append((f"{r['预警方法']} 预警正确", str(int(r["其中预警正确"]))))

    bad = [(lbl, val) for lbl, val in checks if val not in text]
    print(f"共核对 {len(checks)} 个数字，报告中找到 {len(checks) - len(bad)} 个。")
    for lbl, val in bad:
        print(f"  ✗ 未找到：{lbl} = {val}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
