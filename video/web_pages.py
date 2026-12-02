"""演示录屏用的辅助页面和字幕/片头图片（都由真实数据生成）。

    python video/web_pages.py raw                 # 原始订单表页面：data/raw/online_retail_II.xlsx 的前若干行
    python video/web_pages.py excel 报表.xlsx      # 把网页版下载的 Excel 报表渲染成页面
    python video/web_pages.py card 文件.png 标题 副标题
    python video/web_pages.py sub 文件.png 字幕文字
输出放在 video/_web/。
"""

import html
import sys
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parent.parent
OUT = BASE / "video" / "_web"
W, H = 1440, 900
CSS = """
body{margin:0;font-family:'Microsoft YaHei',sans-serif;background:#F1F5F5;color:#1F2A2A}
.wrap{padding:34px 48px}
.kick{color:#E8833A;font-weight:700;letter-spacing:2px;font-size:15px}
h1{margin:6px 0 4px;font-size:30px;color:#0F3D3E}
.sub{color:#4A5A5A;font-size:16px;margin-bottom:18px}
table{border-collapse:collapse;background:#fff;font-size:14px;box-shadow:0 2px 10px rgba(15,61,62,.12)}
th{background:#0F3D3E;color:#fff;padding:8px 10px;text-align:left;font-weight:600}
td{padding:7px 10px;border-bottom:1px solid #E3EAEA;white-space:nowrap;max-width:300px;overflow:hidden;text-overflow:ellipsis}
tr.bad td{background:#FBE3E0}
tr.miss td{background:#FFF4D6}
.legend span{display:inline-block;padding:3px 10px;border-radius:4px;margin-right:12px;font-size:14px}
.tabs{display:flex;gap:8px;margin:0 0 12px}
.tab{padding:7px 14px;border-radius:6px 6px 0 0;background:#DDE7E6;font-size:14px}
.tab.on{background:#0F3D3E;color:#fff}
.sheet{display:flex;gap:28px;align-items:flex-start}
"""


def page(title, kick, sub, body):
    return (f"<!doctype html><html><head><meta charset='utf-8'><style>{CSS}</style></head><body><div class='wrap'>"
            f"<div class='kick'>{kick}</div><h1>{title}</h1><div class='sub'>{sub}</div>{body}</div></body></html>")


def raw():
    df = pd.read_excel(BASE / "data" / "raw" / "online_retail_II.xlsx", nrows=3000)
    first = df.head(7)
    cancel = df[df["Invoice"].astype(str).str.startswith("C")].head(3)
    miss = df[df["Customer ID"].isna()].head(3)
    show = pd.concat([first, cancel, miss])
    rows = []
    for idx, r in show.iterrows():
        cls = "bad" if str(r["Invoice"]).startswith("C") else "miss" if pd.isna(r["Customer ID"]) else ""
        cells = "".join(f"<td>{html.escape('（空）' if pd.isna(v) else str(v))}</td>" for v in r.values)
        rows.append(f"<tr class='{cls}'>{cells}</tr>")
    head = "".join(f"<th>{html.escape(str(c))}</th>" for c in show.columns)
    body = (f"<table><tr>{head}</tr>{''.join(rows)}</table><p class='legend' style='margin-top:16px'>"
            "<span style='background:#FBE3E0'>红色：以 C 开头的取消订单（数量为负）</span>"
            "<span style='background:#FFF4D6'>黄色：缺失客户编号</span></p>")
    (OUT / "raw.html").write_text(page("店铺后台导出的原始订单表", "第 1 步 · 导入之前",
        "英国 UCI 礼品批发店，Online Retail II，每行是一件商品的购买记录（节选自原始文件）", body), encoding="utf-8")


def excel(path):
    xl = pd.read_excel(path, sheet_name=None)
    names = list(xl)
    tabs = "".join(f"<div class='tab{' on' if n in ('总览', '挽回名单') else ''}'>{html.escape(n)}</div>" for n in names)

    def tbl(df, n=None, cols=None):
        df = df if cols is None else df[[c for c in cols if c in df.columns]]
        df = df.head(n) if n else df
        h = "".join(f"<th>{html.escape(str(c))}</th>" for c in df.columns)
        b = "".join("<tr>" + "".join(f"<td>{html.escape('' if pd.isna(v) else (f'{v:.3f}' if isinstance(v, float) and abs(v) < 1 else str(v)))}</td>"
                                       for v in r) + "</tr>" for r in df.itertuples(index=False))
        return f"<table><tr>{h}</tr>{b}</table>"

    ov = xl["总览"]
    ov = ov[~ov["项目"].isin(["数据文件"])]
    resc = xl["挽回名单"]
    body = (f"<div class='tabs'>{tabs}</div><div class='sheet'><div><b>总览</b>{tbl(ov)}</div>"
            f"<div><b>挽回名单（前 12 人，共 {len(resc):,} 人）</b>"
            f"{tbl(resc, 12, ['客户', '客群', '距上次购买天数', '订单数', [c for c in resc.columns if c.startswith('累计消费')][0], '流失概率', '风险', '建议'])}</div></div>")
    (OUT / "excel.html").write_text(page("导出的 Excel 运营报表", "导出之后",
        f"文件：{Path(path).name}；共 {len(names)} 页：" + "、".join(names), body), encoding="utf-8")


def card(png, title, sub):
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new("RGB", (W, H), "#0F3D3E")
    d = ImageDraw.Draw(im)
    f1 = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", 58)
    f2 = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 28)
    d.text((110, 330), title, font=f1, fill="#FFFFFF")
    d.text((112, 430), sub, font=f2, fill="#F2C14E")
    im.save(png)


def sub(png, text):
    """字幕：透明底 PNG，放在画面下方。"""
    from PIL import Image, ImageDraw, ImageFont
    f = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", 30)
    im = Image.new("RGBA", (W, 120), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    tw = d.textlength(text, font=f)
    x = (W - tw) / 2
    d.rounded_rectangle((x - 24, 30, x + tw + 24, 92), radius=10, fill=(15, 30, 30, 200))
    d.text((x, 38), text, font=f, fill="#FFFFFF")
    im.save(png)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    cmd = sys.argv[1]
    if cmd == "raw":
        raw()
    elif cmd == "excel":
        excel(sys.argv[2])
    elif cmd == "card":
        card(sys.argv[2], sys.argv[3], sys.argv[4])
    elif cmd == "sub":
        sub(sys.argv[2], sys.argv[3])
