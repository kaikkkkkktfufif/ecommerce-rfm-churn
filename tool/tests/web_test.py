"""网页版接口测试：启动 tool/web_app.py，依次用四家真实店铺示例和上传的中文表头 Excel 走完整流程。

检查：自动识别的列、分析能完成、客户数和命令行版一致、查客户和备货接口能用、Excel 能下载。
运行：python tool/tests/web_test.py（要先有 data/ 下的数据和 tool/tests/_data/t1.xlsx，后者由 run_tests.py 生成）
"""

import json
import subprocess
import urllib.error
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
PORT = 8799
URL = f"http://127.0.0.1:{PORT}"


def call(path, data=None, headers=None, raw=False):
    req = urllib.request.Request(URL + path, data=data, headers=headers or {}, method="POST" if data is not None else "GET")
    with urllib.request.urlopen(req, timeout=300) as r:
        b = r.read()
        return b if raw else json.loads(b)


def post(path, obj):
    return call(path, json.dumps(obj, ensure_ascii=False).encode("utf-8"), {"Content-Type": "application/json"})


def analyze(info, shop, days=90, cur="¥"):
    return post("/api/analyze", {"path": info["path"], "mapping": info["guess"], "sep": info.get("sep"),
                                 "no_header": info.get("no_header"), "columns": info["columns"], "shop": shop,
                                 "days": info.get("days", days), "currency": info.get("currency", cur),
                                 "date_format": info.get("date_format")})


def main() -> int:
    import os
    env = {**os.environ, "SHOP_WEB_PORT": str(PORT)}  # 测试用固定端口，不和正在用的网页版冲突
    srv = subprocess.Popen([sys.executable, "-W", "ignore", str(BASE / "tool" / "web_app.py"), "--no-browser"],
                           cwd=BASE, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    fails = 0
    try:
        for _ in range(100):
            try:
                ex = call("/api/examples")
                break
            except Exception:
                time.sleep(0.3)
        else:
            print("失败：服务器没启动")
            return 1
        expect = {"英国UCI": 5860, "巴西Olist": 93358, "美国CDNOW": 23502, "台湾TaFeng": 32266}
        for e in ex:
            if e["id"] not in expect or not e["ready"]:
                continue
            info = post("/api/example", {"id": e["id"]})
            d = analyze(info, e["name"])
            ok = d["n_cust"] == expect[e["id"]] and d["segments"] and d["stock"].get("hist")
            if e["id"] == "台湾TaFeng":
                ok = ok and "AGE_GROUP" in d["portrait"] and d["portrait"]["AGE_GROUP"]["columns"][0] == "<25"
            cid = d["rescue"]["rows"][0]["id"] if d["rescue"]["rows"] else None
            if cid:
                c = call("/api/customer?id=" + urllib.parse.quote(cid))
                ok = ok and c["id"] == cid
            st = call("/api/stock?date=" + d["stock"]["origin"])
            ok = ok and "past" in st
            fails += not ok
            print(f"{'通过' if ok else '失败'}  {e['id']:<10} 客户 {d['n_cust']:,}；{d['k']} 群；挽回 {d['rescue']['count']:,} 人")
        # 上传中文表头 Excel
        t1 = BASE / "tool" / "tests" / "_data" / "t1.xlsx"
        if t1.exists():
            info = call("/api/upload", t1.read_bytes(), {"X-Filename": urllib.parse.quote("测试店.xlsx")})
            g = info["guess"]
            ok_g = g.get("customer_id") == "会员号" and g.get("date") == "下单时间" and g.get("amount") == "实付金额"
            d = analyze(info, "上传测试")
            xl = call("/api/download", raw=True)
            ok = ok_g and d["n_cust"] == 800 and xl[:2] == b"PK"
            fails += not ok
            print(f"{'通过' if ok else '失败'}  上传Excel     自动识别{'全对' if ok_g else '不对'}；客户 {d['n_cust']}；Excel 下载 {len(xl):,} 字节")
        # 错误提示：必填项没选
        try:
            post("/api/analyze", {"path": "x.csv", "mapping": {"date": "a"}, "columns": []})
            ok = False
        except urllib.error.HTTPError as e:
            ok = "必须选" in json.loads(e.read())["error"]
        fails += not ok
        print(f"{'通过' if ok else '失败'}  必填项检查")
    finally:
        srv.terminate()
    print(f"\n失败 {fails} 项")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
