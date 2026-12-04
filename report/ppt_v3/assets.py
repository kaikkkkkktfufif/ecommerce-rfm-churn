# 第三版 PPT（暗色·荧光绿数据终端风）素材：渐变柱、发光点、卡片光、背景、面积图。
# 运行：python report/ppt_v3/assets.py report/ppt_v3/assets（面积图数据从 data/cleaned/uci_clean.csv 现算）
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFilter
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
O = sys.argv[1]
import os; os.makedirs(O, exist_ok=True)
def rgba(a): return Image.fromarray(np.clip(a, 0, 255).astype("uint8"), "RGBA")
def rounded_mask(w, h, r):
    m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, w-1, h+r], r, fill=255); return np.array(m)/255
# 渐变柱（顶部圆角）
def bar(name, top, bot, w=160, h=800, r=40, edge=None):
    t = np.linspace(0, 1, h)[:, None, None]
    col = np.array(top)*(1-t) + np.array(bot)*t
    a = np.zeros((h, w, 4)); a[..., :3] = col; a[..., 3] = rounded_mask(w, h, r)*255
    if edge:  # 顶部亮边
        a[:6, :, :3] = edge
    rgba(a).save(f"{O}/{name}.png")
bar("bar_hi", (217, 249, 157), (5, 150, 105), edge=None)
bar("bar_lo", (44, 66, 55), (25, 38, 32))
# 横向渐变柱（右端圆角）
def hbar(name, l, r_, w=800, h=120, r=30):
    t = np.linspace(0, 1, w)[None, :, None]
    col = np.array(l)*(1-t) + np.array(r_)*t
    m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).rounded_rectangle([-r, 0, w-1, h-1], r, fill=255)
    a = np.zeros((h, w, 4)); a[..., :3] = col; a[..., 3] = np.array(m)
    rgba(a).save(f"{O}/{name}.png")
hbar("hbar_hi", (5, 150, 105), (190, 242, 100)); hbar("hbar_lo", (25, 38, 32), (52, 76, 63))
hbar("hbar_cy", (14, 116, 144), (103, 232, 249)); hbar("hbar_rose", (159, 18, 57), (253, 164, 175))
bar("bar_cy", (103, 232, 249), (14, 116, 144)); bar("bar_rose", (253, 164, 175), (159, 18, 57))
# 发光点
s = 200; y, x = np.mgrid[0:s, 0:s].astype(float); d = np.hypot(x-s/2, y-s/2)
a = np.zeros((s, s, 4)); a[..., 0] = 150; a[..., 1] = 245; a[..., 2] = 190
a[..., 3] = np.clip(np.exp(-(d/38)**2)*230 + (d < 14)*255, 0, 255)
core = d < 12; a[core, :3] = 255
rgba(a).save(f"{O}/dot.png")
# 柱后光柱（竖向光束）
w, h = 300, 800; y, x = np.mgrid[0:h, 0:w].astype(float)
a = np.zeros((h, w, 4)); a[..., 0] = 52; a[..., 1] = 211; a[..., 2] = 153
a[..., 3] = np.exp(-((x-w/2)/70)**2/2) * np.clip(1 - y/h, 0, 1)**1.5 * 120
rgba(a).save(f"{O}/beam.png")
# 卡片顶部亮边（两端淡出）
w = 1200; t = np.linspace(-1, 1, w)
a = np.zeros((4, w, 4)); a[..., :3] = (110, 231, 183); a[..., 3] = (np.exp(-(t/0.45)**2) * 200)[None, :]
rgba(a).save(f"{O}/edge.png")
# 卡片内光（左上角紫光）
w, h = 900, 600; y, x = np.mgrid[0:h, 0:w].astype(float)
a = np.zeros((h, w, 4)); a[..., 0] = 30; a[..., 1] = 190; a[..., 2] = 120
a[..., 3] = np.exp(-(((x-250)/260)**2 + ((y-120)/200)**2)/2) * 110
rgba(a).save(f"{O}/cardglow.png")
# 背景：深绿黑底 + 细网格 + 扫描线 + 翠绿/青柠光晕；封面右侧加电路线
W, H = 1920, 1080; yy, xx = np.mgrid[0:H, 0:W].astype(float)
g = lambda cx, cy, rx, ry: np.exp(-(((xx-cx)/rx)**2 + ((yy-cy)/ry)**2)/2)[..., None]
base = np.array([6, 11, 9], float)
def texture(arr, grid=60, gcol=(13, 24, 19)):
    a2 = arr.copy(); a2[::4] *= 0.93  # 扫描线
    im = Image.fromarray(np.clip(a2, 0, 255).astype("uint8")); d = ImageDraw.Draw(im)
    for x in range(0, W, grid):
        for y in range(0, H, grid): d.point([(x, y)], fill=gcol); d.point([(x+1, y)], fill=gcol)
    return im
cov = base + g(1500, -80, 700, 380)*[40, 210, 140]*0.55 + g(1500, -40, 220, 110)*[200, 255, 160]*0.35 + g(120, 1150, 560, 320)*[20, 120, 140]*0.35
im = texture(cov, 48, (24, 46, 36)); d = ImageDraw.Draw(im)
import random; random.seed(7)
for _ in range(30):
    x, y = random.randrange(1080, W), random.randrange(-60, H)
    pts = [(x, y)]
    for _ in range(random.randint(2, 4)):
        dx = random.choice([60, 120, 180]); dy = random.choice([-1, 0, 1]) * dx
        x += dx; y += dy; pts.append((x, y))
    c = (22, 92, 60) if random.random() < .75 else (60, 140, 40)
    d.line(pts, fill=c, width=2)
    d.ellipse([x-5, y-5, x+5, y+5], outline=(52, 211, 153) if c[1] == 92 else (163, 230, 53), width=2)
    d.ellipse([pts[0][0]-2, pts[0][1]-2, pts[0][0]+2, pts[0][1]+2], fill=c)
im = im.filter(ImageFilter.GaussianBlur(0.5)); im.save(f"{O}/bg_cover.png")
con = base + g(300, -60, 380, 190)*[40, 200, 135]*0.45 + g(300, -30, 110, 50)*[200, 255, 170]*0.25 + g(1900, 1100, 420, 260)*[20, 110, 130]*0.25
texture(con, 60, (16, 30, 23)).save(f"{O}/bg_content.png")
# 面积图：英国 UCI 月销售额（千英镑），2011 vs 2010 同月（1–11 月）
fp = font_manager.FontProperties(fname="C:/Windows/Fonts/msyh.ttc")
m = ["1月","2月","3月","4月","5月","6月","7月","8月","9月","10月","11月"]
import pandas as pd
_d = pd.read_csv(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "data", "cleaned", "uci_clean.csv"), usecols=["InvoiceDate", "Sales"], parse_dates=["InvoiceDate"])
_m = _d.groupby([_d.InvoiceDate.dt.year, _d.InvoiceDate.dt.month]).Sales.sum() / 1000
v10 = [round(_m[(2010, i)]) for i in range(1, 12)]; v11 = [round(_m[(2011, i)]) for i in range(1, 12)]
print("2010:", v10); print("2011:", v11)
from scipy.interpolate import make_interp_spline
xi = np.arange(11); xs = np.linspace(0, 10, 300)
s11 = make_interp_spline(xi, v11, k=3)(xs); s10 = make_interp_spline(xi, v10, k=3)(xs)
fig = plt.figure(figsize=(8, 3.0), dpi=220); ax = fig.add_axes([0.02, 0.14, 0.96, 0.84]); fig.patch.set_alpha(0); ax.set_facecolor("none")
lo = 300
for i in range(60):  # 竖向渐变填充
    f = i/60; ax.fill_between(xs, lo, lo + (s11-lo)*(1-f), color=(0.20, 0.83, 0.60, 0.012))
ax.fill_between(xs, lo, s11, color=(0.20, 0.83, 0.60, 0.16))
ax.plot(xs, s11, color="#6EE7B7", lw=2.2)
ax.plot(xs, s10, color="#7FAE93", lw=1.4, ls=(0, (1.5, 2.5)))
ax.scatter([10], [v11[-1]], s=260, color="#A3E635", alpha=0.35, zorder=5); ax.scatter([10], [v11[-1]], s=40, color="white", zorder=6)
ax.set_ylim(lo, 1300); ax.set_xlim(-0.2, 10.4)
for sp in ax.spines.values(): sp.set_visible(False)
ax.set_yticks([]); ax.set_xticks(xi); ax.set_xticklabels(m, fontproperties=fp, color="#7FAE93", fontsize=9)
ax.tick_params(length=0)
for yv in (500, 800, 1100): ax.axhline(yv, color="#1F3A2B", lw=0.6, zorder=0)
fig.savefig(f"{O}/area.png", transparent=True); print("ok")
# 循环迭代环：四段渐变弧 + 箭头 + 柔光（反思页用）
def make_ring(path):
    import math
    S = 1200; c = S / 2; R = 430; wdt = 26
    base = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(base)
    cols = [(52, 211, 153), (103, 232, 249), (163, 230, 53), (52, 211, 153)]
    for k in range(4):
        a0 = -90 + k * 90 + 9; a1 = -90 + (k + 1) * 90 - 9
        n = 60
        for i in range(n):
            t = i / n; ang0 = a0 + (a1 - a0) * t; ang1 = a0 + (a1 - a0) * (i + 1) / n
            c0 = cols[k]; c1 = cols[(k + 1) % 4]
            col = tuple(int(c0[j] * (1 - t) + c1[j] * t) for j in range(3)) + (255,)
            d.arc([c - R, c - R, c + R, c + R], ang0, ang1 + 0.6, fill=col, width=wdt)
        # 箭头
        a = math.radians(a1); px, py = c + R * math.cos(a), c + R * math.sin(a)
        tx, ty = -math.sin(a), math.cos(a)  # 切线方向（顺时针）
        nx, ny = math.cos(a), math.sin(a)
        L = 58; Wd = 40
        tip = (px + tx * L * 0.9, py + ty * L * 0.9)
        p1 = (px + nx * Wd, py + ny * Wd); p2 = (px - nx * Wd, py - ny * Wd)
        d.polygon([tip, p1, p2], fill=cols[(k + 1) % 4] + (255,))
    glow = base.filter(ImageFilter.GaussianBlur(28))
    ga = np.array(glow).astype(float); ga[..., 3] *= 0.9
    out = Image.alpha_composite(rgba(ga), base)
    # 内圈细虚线
    d2 = ImageDraw.Draw(out); r2 = R - 90
    for i in range(0, 360, 6): d2.arc([c - r2, c - r2, c + r2, c + r2], i, i + 2, fill=(40, 80, 62, 255), width=3)
    out.save(path)
make_ring(f"{O}/ring.png")
# 圆形柔光（AI 页 Claude 图标背后）
s = 600; y, x = np.mgrid[0:s, 0:s].astype(float); d = np.hypot(x-s/2, y-s/2)
a = np.zeros((s, s, 4)); a[..., 0] = 40; a[..., 1] = 200; a[..., 2] = 140
a[..., 3] = np.exp(-(d/150)**2) * 150
rgba(a).save(f"{O}/halo.png")
