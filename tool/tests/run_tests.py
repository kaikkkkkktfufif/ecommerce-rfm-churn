"""通用运营报表工具的测试：模拟各种店铺导出的订单表，检查 tool/shop_ops.py 会不会出错。

测试数据全部从课题的真实数据（UCI 清洗后的数据）里截取、改格式得到，不编造。
运行：python tool/tests/run_tests.py（要先跑过 src/01_clean.py）
"""

import json
import subprocess
import sys
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parents[2]
T = BASE / "tool" / "tests" / "_data"
PY = sys.executable


def build() -> dict:
    """生成各种格式的测试订单表，返回 {测试名: (配置, 期望)}。"""
    T.mkdir(parents=True, exist_ok=True)
    uci = pd.read_csv(BASE / "data" / "cleaned" / "uci_clean.csv", parse_dates=["InvoiceDate"],
                      dtype={"Invoice": str, "StockCode": str})
    ret = pd.read_csv(BASE / "data" / "cleaned" / "uci_returns.csv", parse_dates=["InvoiceDate"],
                      dtype={"Invoice": str, "StockCode": str})
    custs = sorted(uci["Customer ID"].unique())
    sub_ids = custs[::7][:800]                       # 抽 800 个客户当一家中型店
    sub = uci[uci["Customer ID"].isin(sub_ids)]
    orders = sub.groupby("Invoice").agg(会员号=("Customer ID", "first"), 下单时间=("InvoiceDate", "min"),
                                        实付金额=("Sales", "sum"), 省份=("Country", "first")).reset_index()
    orders = orders.rename(columns={"Invoice": "订单编号"})
    n_cust = orders["会员号"].nunique()
    cn = {"customer_id": "会员号", "date": "下单时间", "amount": "实付金额", "order_id": "订单编号", "region": "省份"}

    cases = {}

    def case(name, data_file, columns, expect, **extra):
        cfg = {"shop_name": name, "data": str(data_file), "columns": columns, "currency": "¥",
               "output": str(T / f"{name}.xlsx"), **extra}
        p = T / f"{name}.json"
        p.write_text(json.dumps(cfg, ensure_ascii=False), encoding="utf-8")
        cases[name] = (p, expect)

    # 1 中文表头 Excel
    orders.to_excel(T / "t1.xlsx", index=False)
    case("1_中文表头Excel", T / "t1.xlsx", cn, {"customers": n_cust})
    # 2 没有订单号
    orders.drop(columns="订单编号").to_csv(T / "t2.csv", index=False, encoding="utf-8-sig")
    case("2_没有订单号", T / "t2.csv", {k: v for k, v in cn.items() if k != "order_id"}, {"customers": n_cust})
    # 3 明细级 + 退货（负数量）
    r = ret[ret["Customer ID"].isin(sub_ids)]
    lines = pd.concat([sub.drop(columns="Sales"), r], ignore_index=True)
    lines.to_csv(T / "t3.csv", index=False, encoding="utf-8-sig")
    case("3_含退货明细", T / "t3.csv",
         {"order_id": "Invoice", "customer_id": "Customer ID", "date": "InvoiceDate", "quantity": "Quantity",
          "price": "Price", "product": "StockCode", "region": "Country"},
         {"customers": n_cust, "sheet_has": ("模型评估", "退货率")})
    # 4 新店：只有最后 200 天
    new = orders[orders["下单时间"] >= orders["下单时间"].max() - pd.Timedelta(days=200)]
    new.to_csv(T / "t4.csv", index=False, encoding="utf-8-sig")
    case("4_新店200天", T / "t4.csv", cn, {"customers": new["会员号"].nunique(), "text": "历史不足 400 天"})
    # 5 小店：40 个客户
    tiny = orders[orders["会员号"].isin(sorted(orders["会员号"].unique())[:40])]
    tiny.to_csv(T / "t5.csv", index=False, encoding="utf-8-sig")
    case("5_小店40人", T / "t5.csv", cn, {"customers": 40, "text": "无法训练流失模型"})
    # 6 GBK 编码 CSV
    orders.to_csv(T / "t6.csv", index=False, encoding="gbk")
    case("6_GBK编码", T / "t6.csv", cn, {"customers": n_cust})
    # 7 配置写错列名
    case("7_列名写错", T / "t1.xlsx", {**cn, "amount": "实付金额（元）"}, {"fail_text": "配置有误"})
    # 8 金额带货币符号和千分位、日期用斜杠
    fmt = orders.copy()
    fmt["实付金额"] = fmt["实付金额"].map(lambda v: f"¥{v:,.2f}")
    fmt["下单时间"] = fmt["下单时间"].dt.strftime("%Y/%m/%d %H:%M")
    fmt.to_csv(T / "t8.csv", index=False, encoding="utf-8-sig")
    case("8_金额带符号", T / "t8.csv", cn, {"customers": n_cust})
    # 9（见 main）同一份数据换格式结果一致
    # 10 另一家真实店铺：美国 CDNOW 网上唱片店（空格分隔、没有表头、日期是 19970101 这种 8 位数字）
    cd = BASE / "data" / "raw" / "cdnow" / "CDNOW_master.txt"
    if not cd.exists():
        import urllib.request
        import zipfile
        cd.parent.mkdir(parents=True, exist_ok=True)
        z = cd.parent / "CDNOW_master.zip"
        urllib.request.urlretrieve("http://www.brucehardie.com/datasets/CDNOW_master.zip", z)
        zipfile.ZipFile(z).extract("CDNOW_master.txt", cd.parent)
    raw = pd.read_csv(cd, sep=r"\s+", header=None, names=["c", "d", "q", "a"])
    cases["10_真实店铺CDNOW"] = (BASE / "tool" / "configs" / "美国CDNOW.json",
                               {"customers": raw.loc[raw["a"] > 0, "c"].nunique(), "text": "1997-01-01 至 1998-06-30"})
    # 12 中文地区真实店铺：台湾大丰（Ta Feng）超市，带年龄段 → 检查“客群画像”
    tf = BASE / "data" / "raw" / "tafeng" / "ta_feng.csv.zip"
    if tf.exists():
        raw_tf = pd.read_csv(tf, usecols=["CUSTOMER_ID", "SALES_PRICE"])
        cases["12_中文地区TaFeng"] = (BASE / "tool" / "configs" / "台湾TaFeng.json",
                                    {"customers": raw_tf.loc[raw_tf["SALES_PRICE"] > 0, "CUSTOMER_ID"].nunique(),
                                     "sheet_has": ("客群画像_AGE_GROUP", "35-39")})
    else:
        print("跳过 12：没有 data/raw/tafeng/ta_feng.csv.zip（下载见 tool/使用说明.md）")
    # 13 profile_columns 写了不存在的列
    case("13_属性列写错", T / "t1.xlsx", cn, {"fail_text": "profile_columns"}, profile_columns=["年龄段"])
    # 11 配置文件本身格式写错（JSON 少逗号）
    p = T / "11_配置格式错.json"
    p.write_text('{"data": "x.csv" "columns": {}}', encoding="utf-8")
    cases["11_配置格式错"] = (p, {"fail_text": "配置文件格式不对"})
    return cases


def check(name, cfg_path, expect) -> tuple[bool, str]:
    r = subprocess.run([PY, "-W", "ignore", str(BASE / "tool" / "shop_ops.py"), str(cfg_path)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace",
                       env={**__import__("os").environ, "PYTHONIOENCODING": "utf-8"})
    out = r.stdout + r.stderr
    if "fail_text" in expect:
        ok = r.returncode != 0 and expect["fail_text"] in out and "Traceback" not in out
        return ok, out.strip().splitlines()[-1] if out.strip() else "(无输出)"
    if r.returncode != 0:
        return False, "程序出错：" + (out.strip().splitlines()[-1] if out.strip() else "")
    cfg = json.loads(Path(cfg_path).read_text(encoding="utf-8"))
    x = pd.read_excel(cfg["output"], sheet_name=None)
    n = len(x["客户明细"])
    msgs = [f"客户 {n}"]
    ok = n == expect["customers"]
    if not ok:
        msgs.append(f"应为 {expect['customers']}")
    if "text" in expect:
        hit = expect["text"] in out
        ok &= hit
        msgs.append(f"提示“{expect['text']}”{'有' if hit else '没有'}")
    if "sheet_has" in expect:
        sheet, word = expect["sheet_has"]
        hit = sheet in x and (any(word in str(c) for c in x[sheet].columns)
                              or x[sheet].astype(str).apply(lambda c: c.str.contains(word)).any().any())
        ok &= bool(hit)
        msgs.append(f"{sheet}里{'有' if hit else '没有'}“{word}”")
    return ok, "；".join(msgs)


def main() -> int:
    cases = build()
    fails = 0
    for name, (cfg, expect) in cases.items():
        ok, msg = check(name, cfg, expect)
        fails += not ok
        print(f"{'通过' if ok else '失败'}  {name:<12} {msg}")
    # 9 同一份数据换格式（Excel 纯数字 vs CSV“¥1,234.50”+斜杠日期），结果应完全一致
    a = pd.read_excel(T / "1_中文表头Excel.xlsx", sheet_name="客户明细").sort_values("客户").reset_index(drop=True)
    b = pd.read_excel(T / "8_金额带符号.xlsx", sheet_name="客户明细").sort_values("客户").reset_index(drop=True)
    money = [c for c in a.columns if c.startswith("累计消费")]  # CSV 里金额保留到分，允许 1 分钱误差
    same = (a.drop(columns=money).equals(b.drop(columns=money))
            and ((a[money] - b[money]).abs() <= 0.01).all().all())
    fails += not same
    print(f"{'通过' if same else '失败'}  9_换格式结果一致 {'完全一致' if same else '不一致'}")
    print(f"\n共 {len(cases) + 1} 项，失败 {fails} 项")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
