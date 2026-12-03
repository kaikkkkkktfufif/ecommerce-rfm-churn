"""电商运营助手（网页版）：本机运行的网页应用，把订单表变成运营看板。

双击仓库根目录的“运营报表工具.bat”启动，会自动在浏览器打开 http://127.0.0.1:8765 。
只监听本机（127.0.0.1），数据不会上传到网上。
背后调用 tool/shop_ops.py（分析）和 tool/colguess.py（自动认列），结果和命令行版一致。
"""

import json
import mimetypes
import re
import socket
import sys
import threading
import traceback
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import shop_ops  # noqa: E402
from colguess import FIELDS, fmt, guess  # noqa: E402

WEB = HERE / "web"
UPLOAD = HERE / "output" / "uploads"
STATE = {}  # 最近一次分析结果
LOCK = threading.Lock()
SEP_ALIAS = {"逗号": ",", "空格": r"\s+", "制表符": "\t", "分号": ";", "竖线": "|"}
SEG_COLOR = {"高价值活跃客户": "#2E7D32", "流失风险客户": "#F28C28", "新客户/潜力客户": "#3E7C7B", "沉睡低价值客户": "#8AA6A3"}


# ---------------- 读表头和预览 ----------------
def read_head(path: Path, sep: str | None, no_header: bool) -> pd.DataFrame:
    if path.suffix.lower() in (".xlsx", ".xls"):
        return pd.read_excel(path, nrows=200, header=None if no_header else 0)
    kw = {"sep": SEP_ALIAS.get(sep, ","), "nrows": 200, "header": None if no_header else "infer"}
    try:
        return pd.read_csv(path, encoding="utf-8-sig", **kw)
    except UnicodeDecodeError:
        return pd.read_csv(path, encoding="gbk", **kw)


def sniff_sep(path: Path) -> str | None:
    if path.suffix.lower() not in (".txt", ".tsv"):
        return None
    with open(path, encoding="utf-8", errors="ignore") as fh:
        first = fh.readline()
    if "," in first:
        return None
    return "制表符" if "\t" in first else ("空格" if " " in first.strip() else None)


def describe(path: Path, sep=None, no_header=False, mapping=None) -> dict:
    df = read_head(path, sep, no_header)
    if no_header:
        df.columns = [f"第{i + 1}列" for i in range(df.shape[1])]
    cols = [str(c) for c in df.columns]
    g = mapping if mapping is not None else guess(cols)
    return {"path": str(path), "name": path.name, "columns": cols, "sep": sep, "no_header": no_header,
            "preview": [[fmt(v) for v in r] for r in df.head(6).itertuples(index=False)],
            "guess": g, "fields": [{"key": k, "label": lab} for k, lab, _ in FIELDS]}


# ---------------- 看板数据 ----------------
def yoy(daily: pd.Series, origin: pd.Timestamp) -> dict:
    s = daily.reindex(pd.date_range(daily.index.min(), daily.index.max(), freq="D"), fill_value=0.0)
    past = float(s[origin - pd.Timedelta(days=30):origin - pd.Timedelta(days=1)].mean())
    res = {"origin": f"{origin:%Y-%m-%d}", "past": past, "threshold": past * shop_ops.ALERT}
    hist = s[origin - pd.Timedelta(days=180):origin - pd.Timedelta(days=1)].rolling(7, min_periods=1).mean()
    res["hist"] = {"x": [f"{d:%Y-%m-%d}" for d in hist.index], "y": [round(float(v), 2) for v in hist.values]}
    nxt = s[origin:origin + pd.Timedelta(days=29)]
    if len(nxt) >= 28:
        a = nxt.rolling(7, min_periods=1).mean()
        res["actual"] = {"x": [f"{d:%Y-%m-%d}" for d in a.index], "y": [round(float(v), 2) for v in a.values],
                         "mean": float(nxt.mean())}
    if (origin - s.index.min()).days >= 400:
        ly = origin - pd.Timedelta(days=364)
        nx = float(s[ly:ly + pd.Timedelta(days=29)].mean())
        pv = float(s[ly - pd.Timedelta(days=30):ly - pd.Timedelta(days=1)].mean())
        if pv > 0:
            ratio = nx / pv
            res.update({"forecast": past * ratio, "change": ratio - 1,
                        "level": "alert" if ratio > shop_ops.ALERT else "down" if ratio < 0.8 else "ok"})
    res["end"] = f"{origin + pd.Timedelta(days=29):%Y-%m-%d}"
    return res


def dashboard(k: dict) -> dict:
    det, prof, info = k["detail"], k["prof"], k["info"]
    cur = k["cur"]
    mcol = f"累计消费{cur}"
    segs = []
    for name, r in prof.iterrows():
        base = name.rstrip("ABCD")
        segs.append({"name": name, "count": int(r["人数"]), "pct": round(float(r["占比%"]), 1),
                     "R": float(r["R中位数"]), "F": round(float(r["F均值"]), 2), "M": float(r["M中位数"]),
                     "plan": r["策略"], "color": SEG_COLOR.get(base, "#8AA6A3")})
    resc = k["rescue"].head(300)
    rows = [{"id": str(r["客户"]), "region": str(r.get("地区", "") or ""), "seg": r["客群"],
             "prob": None if pd.isna(r["流失概率"]) else float(r["流失概率"]), "R": int(r["距上次购买天数"]),
             "F": int(r["订单数"]), "M": float(r[mcol]), "risk": r["风险"], "advice": r["建议"]} for _, r in resc.iterrows()]
    origin = k["today"] + pd.Timedelta(days=1)
    stock_now = yoy(k["daily"], origin) if len(k["daily"]) else {}
    fc = k["fc"]
    def order(c):  # 年龄段按年龄排：<25、25-29 …、>65、未知
        c = str(c)
        if c == "未知":
            return (3, 0)
        if c.startswith("<"):
            return (0, 0)
        if c.startswith(">"):
            return (2, 0)
        m = re.match(r"(\d+)", c)
        return (1, int(m.group(1))) if m else (1, 10 ** 6)
    k = {**k, "画像": {n: tab[["人数"] + sorted([c for c in tab.columns if c != "人数"], key=order)]
                     for n, tab in k.get("画像", {}).items()}}
    portrait = {name: {"columns": [c for c in tab.columns if c != "人数"],
                       "rows": [{"seg": seg, "values": [float(v) for v in tab.loc[seg].drop("人数").values]}
                                for seg in tab.index]} for name, tab in k.get("画像", {}).items()}
    imp = k["imp"]
    # 客群雷达图：每项在各客群之间按“最好 = 100、最差 = 20”换算，越靠外越好（R 是天数，越小越好）
    def score(col, better_small=False):
        v = prof[col].astype(float)
        lo, hi = v.min(), v.max()
        if hi - lo < 1e-9:
            return pd.Series(60.0, index=v.index)
        x = (hi - v) / (hi - lo) if better_small else (v - lo) / (hi - lo)
        return 20 + 80 * x
    sr, sf, sm = score("R中位数", True), score("F中位数"), score("M中位数")
    radar = [{"name": n, "color": SEG_COLOR.get(n.rstrip("ABCD"), "#8AA6A3"),
              "v": [round(float(sr[n]), 1), round(float(sf[n]), 1), round(float(sm[n]), 1)]} for n in prof.index]
    diag = k.get("diag", {})
    return {
        "shop": k["shop"], "cur": cur, "horizon": k["horizon"],
        "range": f"{k['start']:%Y-%m-%d} 至 {k['today']:%Y-%m-%d}", "today": f"{k['today']:%Y-%m-%d}",
        "n_cust": k["n_cust"], "n_orders": k["n_orders"], "k": k["k"],
        "model": {"auc": info.get("测试集 ROC-AUC"), "f1": info.get("测试集 F1"), "churn_rate": info.get("流失率"),
                  "note": info.get("提醒") or info.get("说明", "")},
        "importance": [] if imp is None else [{"name": n, "v": round(float(v), 3)} for n, v in imp.head(8).items()],
        "segments": segs,
        "rescue": {"count": int(len(k["rescue"])), "money": float(k["rescue"][mcol].sum()), "rows": rows},
        "stock": {**stock_now, "conclusion": k["stock"].get("结论"),
                  "next7": [] if fc is None else [{"d": r["日期"], "w": r["星期"], "v": float(r["预测销售额"])} for _, r in fc.iterrows()]},
        "portrait": portrait,
        "analysis": {"kscan": diag.get("kscan", []), "radar": radar, "roc": diag.get("roc"), "cm": diag.get("cm"),
                     "season": k.get("season", {}), "regions": k.get("regions")},
        "excel": Path(k["out"]).name,
    }


# ---------------- HTTP ----------------
class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):  # 安静一点
        pass

    def send(self, code=200, body=b"", ctype="application/json; charset=utf-8", extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for kk, vv in (extra or {}).items():
            self.send_header(kk, vv)
        self.end_headers()
        self.wfile.write(body)

    def js(self, obj, code=200):
        self.send(code, json.dumps(obj, ensure_ascii=False, default=lambda o: None).encode("utf-8"))

    def err(self, msg, code=400):
        self.js({"error": msg}, code)

    def body(self) -> dict:
        n = int(self.headers.get("Content-Length", 0))
        return json.loads(self.rfile.read(n) or b"{}")

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        try:
            if u.path in ("/", "/index.html"):
                return self.send(body=(WEB / "index.html").read_bytes(), ctype="text/html; charset=utf-8")
            if u.path.startswith("/static/"):
                f = (WEB / u.path.lstrip("/")).resolve()
                if WEB.resolve() not in f.parents or not f.exists():
                    return self.err("没有这个文件", 404)
                return self.send(body=f.read_bytes(), ctype=mimetypes.guess_type(f.name)[0] or "application/octet-stream")
            if u.path == "/api/examples":
                out = []
                for p in sorted((HERE / "configs").glob("*.json")):
                    c = json.loads(p.read_text(encoding="utf-8-sig"))
                    data = Path(c["data"])
                    data = data if data.is_absolute() else shop_ops.BASE / data
                    out.append({"id": p.stem, "name": c.get("shop_name", p.stem), "ready": data.exists()})
                return self.js(out)
            if u.path == "/api/customer":
                k = STATE.get("k")
                if not k:
                    return self.err("请先分析一份订单表")
                cid = (q.get("id") or [""])[0].strip()
                det = k["detail"]
                hit = det[det["客户"].astype(str) == cid]
                if hit.empty:
                    return self.err(f"没有找到客户 {cid}", 404)
                r = hit.iloc[0]
                mcol = f"累计消费{k['cur']}"
                return self.js({"id": cid, "seg": r["客群"], "region": str(r.get("地区", "") or ""),
                                "R": int(r["距上次购买天数"]), "F": int(r["订单数"]), "M": float(r[mcol]),
                                "prob": None if pd.isna(r["流失概率"]) else float(r["流失概率"]),
                                "risk": r["风险"], "advice": r["建议"], "cur": k["cur"],
                                "repurchase": float(r["复购率"]) if "复购率" in r and pd.notna(r["复购率"]) else None})
            if u.path == "/api/stock":
                k = STATE.get("k")
                if not k:
                    return self.err("请先分析一份订单表")
                d = pd.Timestamp((q.get("date") or [""])[0])
                return self.js(yoy(k["daily"], d))
            if u.path == "/api/download":
                k = STATE.get("k")
                if not k:
                    return self.err("还没有报表", 404)
                f = Path(k["out"])
                name = urllib.parse.quote(f.name)
                return self.send(body=f.read_bytes(),
                                 ctype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                                 extra={"Content-Disposition": f"attachment; filename*=UTF-8''{name}"})
            self.err("没有这个页面", 404)
        except Exception as e:
            traceback.print_exc()
            self.err(f"出错了：{e}", 500)

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        try:
            if u.path == "/api/upload":
                name = urllib.parse.unquote(self.headers.get("X-Filename", "订单表.csv"))
                name = re.sub(r'[\\/:*?"<>|]', "_", Path(name).name)
                n = int(self.headers.get("Content-Length", 0))
                UPLOAD.mkdir(parents=True, exist_ok=True)
                p = UPLOAD / name
                with open(p, "wb") as f:  # 分块写盘：几 GB 的订单表也不会一次读进内存
                    while n > 0:
                        b = self.rfile.read(min(n, 8 << 20))
                        if not b:
                            break
                        f.write(b)
                        n -= len(b)
                return self.js(describe(p, sniff_sep(p)))
            if u.path == "/api/preview":
                b = self.body()
                return self.js(describe(Path(b["path"]), b.get("sep"), bool(b.get("no_header"))))
            if u.path == "/api/example":
                b = self.body()
                c = json.loads((HERE / "configs" / f"{b['id']}.json").read_text(encoding="utf-8-sig"))
                data = Path(c["data"])
                data = data if data.is_absolute() else shop_ops.BASE / data
                ro = c.get("read_options", {})
                info = describe(data, ro.get("sep"), "header" in ro and ro["header"] is None,
                                mapping={**c["columns"], **({"profile": c["profile_columns"][0]} if c.get("profile_columns") else {})})
                if ro.get("names"):
                    info["columns"] = ro["names"]
                info.update({"shop": c.get("shop_name", b["id"]), "days": c.get("churn_days", 90),
                             "currency": c.get("currency", "¥"), "date_format": c.get("date_format")})
                return self.js(info)
            if u.path == "/api/analyze":
                b = self.body()
                m = {kk: vv for kk, vv in b["mapping"].items() if vv}
                if "customer_id" not in m or "date" not in m:
                    return self.err("“客户编号”和“下单时间”必须选")
                if "amount" not in m and not ("quantity" in m and "price" in m):
                    return self.err("请选“金额”，或者同时选“数量”和“单价”")
                cols = {kk: vv for kk, vv in m.items() if kk != "profile"}
                if "amount" in cols:
                    cols.pop("quantity", None), cols.pop("price", None)
                path = Path(b["path"])
                shop = (b.get("shop") or path.stem).strip()
                cfg = {"shop_name": shop, "data": str(path), "columns": cols, "currency": b.get("currency") or "¥",
                       "churn_days": int(b.get("days") or 90),
                       "output": str(HERE / "output" / f"{re.sub(r'[\\/:*?<>|]', '_', shop)}_运营报表.xlsx")}
                ro = {}
                if b.get("sep"):
                    ro["sep"] = b["sep"]
                if b.get("no_header"):
                    ro.update({"header": None, "names": b["columns"]})
                if ro and path.suffix.lower() not in (".xlsx", ".xls"):
                    cfg["read_options"] = ro
                if m.get("profile"):
                    cfg["profile_columns"] = [m["profile"]]
                if b.get("date_format"):
                    cfg["date_format"] = b["date_format"]
                k = {}
                with LOCK:
                    try:
                        shop_ops.run(cfg, keep=k)
                    except SystemExit as e:
                        return self.err(str(e))
                    STATE["k"] = k
                return self.js(dashboard(k))
            self.err("没有这个接口", 404)
        except Exception as e:
            traceback.print_exc()
            self.err(f"出错了：{type(e).__name__}: {e}", 500)


def free_port(start=8765) -> int:
    for p in range(start, start + 20):
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", p)) != 0:
                return p
    raise SystemExit("找不到空闲端口")


def main():
    import os
    port = free_port(int(os.environ.get("SHOP_WEB_PORT", 8765)))
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    url = f"http://127.0.0.1:{port}/"
    print(f"电商运营助手已启动：{url}（关闭这个窗口即可退出）")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    srv.serve_forever()


if __name__ == "__main__":
    main()
