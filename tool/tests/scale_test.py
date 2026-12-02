"""大数据压力测试：用 H&M 3,179 万行真实交易跑一遍工具，记录每一步耗时和最高内存。

先运行 tool/tests/prep_hm.py 生成 data/raw/hm/hm_orders.csv，再运行：
    python tool/tests/scale_test.py
"""

import builtins
import json
import sys
import time
from pathlib import Path

import psutil

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE / "tool"))
import shop_ops  # noqa: E402

GB = 1024 ** 3


def main() -> None:
    cfg = json.loads((BASE / "tool" / "configs" / "HM服装大数据.json").read_text(encoding="utf-8"))
    data = BASE / cfg["data"]
    if not data.exists():
        sys.exit("先运行 tool/tests/prep_hm.py 生成 " + cfg["data"])
    proc = psutil.Process()
    t0 = last = time.time()
    raw_print = builtins.print

    def stamped(*a, **kw):  # 每一步打印时顺便记下用时和当前内存
        nonlocal last
        now = time.time()
        raw_print(f"[{now - t0:6.0f} 秒 | 内存 {proc.memory_info().rss / GB:4.1f} GB]", *a, **kw)
        last = now

    builtins.print = stamped
    try:
        k = {}
        shop_ops.run(cfg, k)
    finally:
        builtins.print = raw_print
    peak = getattr(proc.memory_info(), "peak_wset", proc.memory_info().rss) / GB
    print(f"\n文件 {data.stat().st_size / GB:.2f} GB；客户 {k['n_cust']:,}；订单 {k['n_orders']:,}；"
          f"总耗时 {time.time() - t0:.0f} 秒；最高内存 {peak:.1f} GB")
    print("模型：" + "；".join(f"{a}：{b}" for a, b in k["info"].items()))
    res = {"rows": int(sum(1 for _ in open(data, encoding="utf-8")) - 1), "file_gb": round(data.stat().st_size / GB, 2),
           "customers": int(k["n_cust"]), "orders": int(k["n_orders"]), "k": int(k["k"]),
           "range": f"{k['start']:%Y-%m-%d} 至 {k['today']:%Y-%m-%d}", "seconds": round(time.time() - t0),
           "peak_gb": round(peak, 1), "auc": k["info"].get("测试集 ROC-AUC"), "churn_rate": k["info"].get("流失率"),
           "rescue": int(len(k["rescue"])), "stock": k["stock"].get("结论"),
           "segments": {n: round(float(r["占比%"]), 1) for n, r in k["prof"].iterrows()}}
    out = BASE / "outputs" / "tables" / "hm_scale_test.json"
    out.write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    print("结果已写入", out)


if __name__ == "__main__":
    main()
