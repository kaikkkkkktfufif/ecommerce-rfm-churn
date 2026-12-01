"""电商运营助手（图形界面）：把客户分群、流失预测、销量预测做成运营人员能直接用的小程序。

四个页面：
  客群总览  英国客户四个客群的占比和对应策略；英国 vs 巴西平台对比
  查客户    输入客户编号 → 客户卡片：客群、最近购买、流失概率（红黄绿灯）、跟进建议
  挽回名单  一键生成“高价值 + 流失风险”客户里最可能流失的名单
  备货预警  按“去年同期涨幅”预测未来 30 天销量，超过过去 30 天 × 1.5 就红色预警

运行：python demo/assistant_gui.py            # 正常使用（自己点）
      python demo/assistant_gui.py --auto 文件  # 自动演示（录屏用，由 video/record_gui_demo.py 调用）
要先跑完 src/01–05。“今天”设为 2011-12-09（UCI 数据最后一天）。
"""

import ctypes
import importlib.util
import json
import sys
import time
import tkinter as tk
from pathlib import Path
from tkinter import ttk

import matplotlib

matplotlib.use("TkAgg")
import pandas as pd
from matplotlib.backends.backend_tkagg import FigureCanvasTkAgg
from matplotlib.figure import Figure

BASE = Path(__file__).resolve().parent.parent
TITLE = "ECOMMERCE-DEMO"
matplotlib.rcParams["font.sans-serif"] = ["Microsoft YaHei", "SimHei"]
matplotlib.rcParams["axes.unicode_minus"] = False

SEG_ORDER = ["高价值活跃客户", "流失风险客户", "新客户/潜力客户", "沉睡低价值客户"]
SEG_COLOR = {"高价值活跃客户": "#2e7d32", "流失风险客户": "#e65100", "新客户/潜力客户": "#1565c0", "沉睡低价值客户": "#757575"}
SEG_PLAN = {"高价值活跃客户": "VIP 维护：专属折扣、新品优先", "流失风险客户": "召回：优惠券 + 客服回访",
            "新客户/潜力客户": "促第二单：第二单优惠", "沉睡低价值客户": "低成本群发即可"}
BLUE = "#1f4e79"


# ---------------- 数据与模型（和 demo/app_demo.py、报告一致） ----------------
def _load(name, folder="src"):
    spec = importlib.util.spec_from_file_location(name, BASE / folder / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Data:
    def __init__(self):
        app = _load("app_demo", "demo")
        self.now = app.train_and_score()            # 每个客户：特征 + 流失概率 + 客群
        self.sales = app.daily_sales()              # UCI 日销售额
        self.alert = app.ts.ALERT_MULTIPLIER
        comp = pd.read_csv(BASE / "outputs" / "tables" / "03_跨平台对比.csv", index_col=0, encoding="utf-8-sig")
        self.repeat = (comp.loc["复购率%（买过 ≥2 次）", "英国 UCI"], comp.loc["复购率%（买过 ≥2 次）", "巴西 Olist"])
        self.top10 = (comp.loc["前 10% 用户贡献销售额%", "英国 UCI"], comp.loc["前 10% 用户贡献销售额%", "巴西 Olist"])
        self.shares = self.now["客群"].value_counts(normalize=True).reindex(SEG_ORDER) * 100
        self.counts = self.now["客群"].value_counts().reindex(SEG_ORDER)

    def customer(self, cid: int):
        return self.now.loc[cid] if cid in self.now.index else None

    def retention(self):
        pool = self.now[self.now["客群"].isin(["高价值活跃客户", "流失风险客户"])]
        top = pool[pool["流失概率"] >= 0.5].sort_values("M", ascending=False)
        return top

    def stock(self, origin: str) -> dict:
        s, o = self.sales, pd.Timestamp(origin)
        past = float(s[o - pd.Timedelta(days=30):o - pd.Timedelta(days=1)].mean())
        ly = o - pd.Timedelta(days=364)
        ly_next = float(s[ly:ly + pd.Timedelta(days=29)].mean())
        ly_prev = float(s[ly - pd.Timedelta(days=30):ly - pd.Timedelta(days=1)].mean())
        fc = past * ly_next / ly_prev
        nxt = s[o:o + pd.Timedelta(days=29)]
        actual = float(nxt.mean()) if len(nxt) >= 28 else None
        return {"origin": o, "past": past, "fc": fc, "change": fc / past - 1, "actual": actual,
                "hist": s[o - pd.Timedelta(days=120):o - pd.Timedelta(days=1)], "next": nxt}


def advice(seg: str, p: float) -> tuple[str, str]:
    """（风险等级颜色, 建议）"""
    if p >= 0.6:
        if seg in ("高价值活跃客户", "流失风险客户"):
            return "#c62828", "高风险：客服一对一回访 + 专属召回优惠券"
        return "#c62828", "高风险：批量发召回优惠券"
    if p >= 0.3:
        return "#f9a825", "中风险：推送新品和第二单优惠，保持联系"
    return "#2e7d32", "低风险：" + SEG_PLAN[seg]


# ---------------- 界面 ----------------
class App:
    def __init__(self, root: tk.Tk, data: Data):
        self.root, self.d = root, data
        root.title(TITLE)
        sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
        self.W, self.H = int(sw * 0.86), int(sh * 0.86)
        root.geometry(f"{self.W}x{self.H}+{(sw - self.W) // 2}+{(sh - self.H) // 3}")
        root.configure(bg="white")
        self.f = lambda size, bold=False: ("Microsoft YaHei", size, "bold" if bold else "normal")

        head = tk.Frame(root, bg=BLUE)
        head.pack(fill="x")
        tk.Label(head, text="  电商运营助手", font=self.f(22, True), fg="white", bg=BLUE).pack(side="left", pady=8)
        tk.Label(head, text="今天：2011-12-09    数据：英国 UCI 5,860 个客户  ", font=self.f(13),
                 fg="#dce6f1", bg=BLUE).pack(side="right")

        style = ttk.Style()
        style.configure("TNotebook.Tab", font=self.f(15, True), padding=(24, 8))
        style.configure("Treeview", font=self.f(12), rowheight=int(self.H / 30))
        style.configure("Treeview.Heading", font=self.f(12, True))
        # 字幕条要先 pack（side=bottom），否则会被上面撑满的页面挤掉
        self.caption = tk.Label(root, text="", font=self.f(17), bg="#fff8e1", fg="#333", wraplength=int(self.W * 0.95),
                                height=2, justify="center")
        self.caption.pack(fill="x", side="bottom")
        self.nb = ttk.Notebook(root)
        self.nb.pack(fill="both", expand=True, padx=10, pady=6)
        self.pages = [tk.Frame(self.nb, bg="white") for _ in range(4)]
        for p, name in zip(self.pages, ["  客群总览  ", "  查客户  ", "  挽回名单  ", "  备货预警  "]):
            self.nb.add(p, text=name)
        self.build_overview()
        self.build_customer()
        self.build_retention()
        self.build_stock()

    # ---- 页面 1：客群总览 ----
    def build_overview(self):
        p = self.pages[0]
        left = tk.Frame(p, bg="white")
        left.pack(side="left", fill="y", padx=20, pady=10)
        tk.Label(left, text="英国客户分成 4 个客群", font=self.f(17, True), bg="white").pack(anchor="w", pady=(0, 8))
        for seg in SEG_ORDER:
            c = tk.Frame(left, bg=SEG_COLOR[seg], padx=14, pady=8)
            c.pack(fill="x", pady=5)
            tk.Label(c, text=f"{seg}   {self.d.shares[seg]:.1f}%  （{int(self.d.counts[seg]):,} 人）",
                     font=self.f(15, True), fg="white", bg=SEG_COLOR[seg]).pack(anchor="w")
            tk.Label(c, text="策略：" + SEG_PLAN[seg], font=self.f(13), fg="white", bg=SEG_COLOR[seg]).pack(anchor="w")
        fig = Figure(figsize=(8, 5), dpi=100)
        ax1, ax2 = fig.add_subplot(121), fig.add_subplot(122)
        ax1.pie(self.d.shares.values, colors=[SEG_COLOR[s] for s in SEG_ORDER], startangle=90,
                wedgeprops={"width": 0.45}, autopct="%.0f%%", pctdistance=0.78, textprops={"color": "white", "fontsize": 11})
        ax1.set_title("英国客群占比", fontsize=14)
        x = range(2)
        ax2.bar([0, 1], [self.d.repeat[0], self.d.repeat[1]], color=["#1f4e79", "#2e7d32"], width=0.6)
        for i, v in enumerate(self.d.repeat):
            ax2.text(i, v + 2, f"{v:.1f}%", ha="center", fontsize=14, weight="bold")
        ax2.set_xticks(list(x))
        ax2.set_xticklabels(["英国 UCI\n（批发）", "巴西 Olist\n（零售）"], fontsize=12)
        ax2.set_ylim(0, 90)
        ax2.set_title("复购率：两个平台完全不同", fontsize=14)
        ax2.spines[["top", "right"]].set_visible(False)
        fig.tight_layout()
        FigureCanvasTkAgg(fig, p).get_tk_widget().pack(side="right", fill="both", expand=True, padx=10)

    # ---- 页面 2：查客户 ----
    def build_customer(self):
        p = self.pages[1]
        bar = tk.Frame(p, bg="white")
        bar.pack(pady=18)
        tk.Label(bar, text="客户编号：", font=self.f(17), bg="white").pack(side="left")
        self.cid = tk.Entry(bar, font=self.f(20), width=10, justify="center")
        self.cid.pack(side="left", padx=8)
        self.btn_q = tk.Button(bar, text="  查 询  ", font=self.f(16, True), bg=BLUE, fg="white", command=self.query)
        self.btn_q.pack(side="left", padx=8)
        self.card = tk.Frame(p, bg="#f5f7fa", bd=1, relief="solid", padx=30, pady=18)
        self.card.pack(fill="x", padx=int(self.W * 0.12), pady=6)
        self.c_name = tk.Label(self.card, text="输入客户编号后点“查询”", font=self.f(20, True), bg="#f5f7fa")
        self.c_name.pack(anchor="w")
        self.c_seg = tk.Label(self.card, text="", font=self.f(15, True), fg="white", bg="#f5f7fa", padx=10)
        self.c_seg.pack(anchor="w", pady=6)
        self.c_info = tk.Label(self.card, text="", font=self.f(15), bg="#f5f7fa", justify="left")
        self.c_info.pack(anchor="w")
        tk.Label(self.card, text="未来 90 天流失概率", font=self.f(15), bg="#f5f7fa").pack(anchor="w", pady=(12, 2))
        self.gauge = tk.Canvas(self.card, height=int(self.H * 0.05), bg="#f5f7fa", highlightthickness=0)
        self.gauge.pack(fill="x")
        self.c_adv = tk.Label(self.card, text="", font=self.f(18, True), bg="#f5f7fa")
        self.c_adv.pack(anchor="w", pady=(12, 0))

    def query(self):
        try:
            cid = int(self.cid.get())
        except ValueError:
            self.c_name.config(text="请输入数字编号")
            return
        r = self.d.customer(cid)
        if r is None:
            self.c_name.config(text=f"没有找到客户 {cid}")
            return
        p = float(r["流失概率"])
        color, adv = advice(r["客群"], p)
        self.c_name.config(text=f"客户 {cid}    {r['国家']}")
        self.c_seg.config(text=f" {r['客群']} ", bg=SEG_COLOR[r["客群"]])
        self.c_info.config(text=f"最近一次购买：{int(r['R'])} 天前        订单数：{int(r['F'])}        累计消费：£{r['M']:,.0f}\n"
                                f"复购率（活跃月份占比）：{r['复购率']:.0%}        平均购买间隔：{r['平均购买间隔']:.0f} 天")
        self.gauge.update_idletasks()
        w = self.gauge.winfo_width()
        self.gauge.delete("all")
        gh = self.gauge.winfo_height()
        self.gauge.create_rectangle(0, 4, w, gh - 4, fill="#e0e0e0", width=0)
        self.gauge.create_rectangle(0, 4, max(int(w * p), 4), gh - 4, fill=color, width=0)
        self.gauge.create_text(12, gh // 2, anchor="w", text=f"{p:.0%}", font=self.f(16, True),
                               fill="white" if p > 0.08 else "black")
        self.c_adv.config(text="建议：" + adv, fg=color)

    # ---- 页面 3：挽回名单 ----
    def build_retention(self):
        p = self.pages[2]
        top = tk.Frame(p, bg="white")
        top.pack(fill="x", pady=12, padx=20)
        self.btn_r = tk.Button(top, text="  一键生成本月挽回名单  ", font=self.f(16, True), bg=BLUE, fg="white",
                               command=self.make_list)
        self.btn_r.pack(side="left")
        self.r_sum = tk.Label(top, text="", font=self.f(15, True), bg="white", fg="#c62828")
        self.r_sum.pack(side="left", padx=20)
        cols = ["客户", "国家", "客群", "流失概率", "距上次购买", "累计消费", "建议"]
        self.tree = ttk.Treeview(p, columns=cols, show="headings", height=14)
        widths = [0.08, 0.13, 0.14, 0.09, 0.1, 0.1, 0.3]
        for c, w in zip(cols, widths):
            self.tree.heading(c, text=c)
            self.tree.column(c, width=int(self.W * w), anchor="center")
        self.tree.tag_configure("hi", foreground="#c62828")
        self.tree.pack(fill="both", expand=True, padx=20, pady=4)

    def make_list(self):
        top = self.d.retention()
        self.tree.delete(*self.tree.get_children())
        self.r_sum.config(text=f"{len(top):,} 位值得挽回的客户流失概率超过 50%，累计消费 £{top['M'].sum():,.0f}")
        for cid, r in top.head(15).iterrows():
            _, adv = advice(r["客群"], float(r["流失概率"]))
            self.tree.insert("", "end", tags=("hi",) if r["流失概率"] >= 0.7 else (),
                             values=(cid, r["国家"], r["客群"], f"{r['流失概率']:.0%}", f"{int(r['R'])} 天",
                                     f"£{r['M']:,.0f}", adv.split("：", 1)[1]))

    # ---- 页面 4：备货预警 ----
    def build_stock(self):
        p = self.pages[3]
        top = tk.Frame(p, bg="white")
        top.pack(fill="x", pady=10, padx=20)
        tk.Label(top, text="预警日期：", font=self.f(15), bg="white").pack(side="left")
        self.btn_s1 = tk.Button(top, text=" 今天 2011-12-09 ", font=self.f(14, True), command=lambda: self.stock("2011-12-10"))
        self.btn_s1.pack(side="left", padx=6)
        self.btn_s2 = tk.Button(top, text=" 回到 2011-09-05（旺季前） ", font=self.f(14, True),
                                command=lambda: self.stock("2011-09-05"))
        self.btn_s2.pack(side="left", padx=6)
        self.banner = tk.Label(p, text="选择日期，查看未来 30 天要不要多备货", font=self.f(20, True), bg="#eeeeee", pady=10,
                               wraplength=int(self.W * 0.9), justify="center")
        self.banner.pack(fill="x", padx=20, pady=4)
        self.sfig = Figure(figsize=(10, 4.2), dpi=100)
        self.sax = self.sfig.add_subplot(111)
        self.scanvas = FigureCanvasTkAgg(self.sfig, p)
        self.scanvas.get_tk_widget().pack(fill="both", expand=True, padx=20, pady=6)

    def stock(self, origin: str):
        r = self.d.stock(origin)
        ax = self.sax
        ax.clear()
        h = r["hist"].rolling(7, min_periods=1).mean() / 1000
        ax.plot(h.index, h.values, color="#555", lw=2, label="过去销量（7 天平均）")
        end = r["origin"] + pd.Timedelta(days=29)
        ax.hlines(r["past"] / 1000, r["origin"] - pd.Timedelta(days=30), r["origin"], color="#1565c0", lw=3,
                  label=f"过去 30 天日均 £{r['past']:,.0f}")
        ax.hlines(r["past"] * self.d.alert / 1000, r["origin"], end, color="#c62828", lw=2, ls="--",
                  label=f"预警线（× {self.d.alert}）£{r['past'] * self.d.alert:,.0f}")
        ax.hlines(r["fc"] / 1000, r["origin"], end, color="#ef6c00", lw=5, label=f"预计未来 30 天日均 £{r['fc']:,.0f}")
        if r["actual"] is not None:
            a = r["next"].rolling(7, min_periods=1).mean() / 1000
            ax.plot(a.index, a.values, color="#2e7d32", lw=2, ls=":", label=f"事后实际（日均 £{r['actual']:,.0f}）")
        ax.axvline(r["origin"], color="black", lw=1)
        ax.set_ylabel("日销售额（千英镑）", fontsize=12)
        ax.legend(fontsize=11, loc="upper left")
        ax.spines[["top", "right"]].set_visible(False)
        self.sfig.tight_layout()
        self.scanvas.draw()
        ch = r["change"]
        if ch + 1 > self.d.alert:
            txt, bg = f"⚠ 备货预警：预计未来 30 天销量上涨 {ch:+.0%}，超过预警线，请提前备货！", "#c62828"
        elif ch < -0.2:
            txt, bg = f"预计未来 30 天销量下降 {abs(ch):.0%}：减少进货，避免库存积压", "#1565c0"
        else:
            txt, bg = f"销量平稳（{ch:+.0%}）：按正常节奏补货", "#2e7d32"
        if r["actual"] is not None:
            txt += f"\n事后验证：实际未来 30 天日均 £{r['actual']:,.0f}，比过去 30 天 {r['actual'] / r['past'] - 1:+.0%}"
        self.banner.config(text=txt, bg=bg, fg="white")


# ---------------- 自动演示（录屏用） ----------------
def script(d: Data) -> list[dict]:
    """演示步骤：讲解词里的数字都从数据里实时算出来。"""
    a, b = d.customer(16839), d.customer(17850)
    top = d.retention()
    s1, s2 = d.stock("2011-12-10"), d.stock("2011-09-05")
    return [
        {"do": [("tab", 0)], "say": "这是我们做的电商运营助手。它把客户分群、流失预测和销量预测，做成了运营人员每天都能直接用的工具。"},
        {"do": [], "say": f"首页是客群总览。英国的客户被分成四群，其中高价值客户占{d.shares['高价值活跃客户']:.0f}%，"
                          f"流失风险客户占{d.shares['流失风险客户']:.0f}%，每一群都有对应的营销策略。"
                          f"右边是平台对比：英国复购率{d.repeat[0]:.0f}%，巴西只有{d.repeat[1]:.0f}%。"},
        {"do": [("tab", 1), ("type", "16839"), ("click", "q")],
         "say": f"第二个功能是查客户。输入客户编号16839。他是高价值客户，{int(a['R'])}天前刚买过，"
                f"流失概率{a['流失概率']:.0%}，绿灯，正常做VIP维护就行。"},
        {"do": [("type", "17850"), ("click", "q")],
         "say": f"再查客户17850。他累计消费{b['M']:,.0f}英镑，但已经{int(b['R'])}天没来了，"
                f"流失概率{b['流失概率']:.0%}，红灯，系统建议客服一对一回访。"},
        {"do": [("tab", 2), ("click", "r")],
         "say": f"第三个功能是一键生成挽回名单。值得挽回的客户里，有{len(top):,}人流失概率超过一半，"
                f"累计消费{top['M'].sum() / 10000:.0f}万英镑。名单按消费排序，客服从上往下逐个回访。"},
        {"do": [("tab", 3), ("click", "s1")],
         "say": f"第四个功能是备货预警。今天是2011年12月9日，系统根据去年同期，预计未来30天销量下降{abs(s1['change']):.0%}，"
                f"提示减少进货，避免库存积压。"},
        {"do": [("click", "s2")],
         "say": f"如果回到9月5日旺季前，系统预计销量上涨{s2['change']:.0%}，超过1.5倍预警线，红色警报提醒提前备货。"
                f"事后验证，实际销量确实涨了{s2['actual'] / s2['past'] - 1:.0%}。"},
        {"do": [("tab", 0)],
         "say": "总结一下：分群告诉我们客户是谁，流失模型告诉我们谁要走，时序模型告诉我们什么时候备货。谢谢大家。"},
    ]


def run_auto(app: App, steps: list[dict], durations: list[float], go_flag: Path):
    root = app.root
    root.attributes("-topmost", True)
    btn = {"q": app.btn_q, "r": app.btn_r, "s1": app.btn_s1, "s2": app.btn_s2}

    def press(b):
        old = b.cget("bg")
        b.config(relief="sunken", bg="#ffb300")
        root.after(350, lambda: (b.config(relief="raised", bg=old), b.invoke()))

    def do_step(i):
        if i >= len(steps):
            root.after(800, root.destroy)
            return
        st = steps[i]
        app.caption.config(text=st["say"])
        t = 0
        for kind, arg in st["do"]:
            if kind == "tab":
                root.after(t, lambda a=arg: app.nb.select(a))
                t += 600
            elif kind == "type":
                root.after(t, lambda: app.cid.delete(0, "end"))
                for k, ch in enumerate(arg):
                    root.after(t + 200 + 180 * k, lambda c=ch: app.cid.insert("end", c))
                t += 200 + 180 * len(arg) + 300
            elif kind == "click":
                root.after(t, lambda b=btn[arg]: press(b))
                t += 900
        root.after(int(durations[i] * 1000), lambda: do_step(i + 1))

    def wait_go():
        if go_flag.exists():
            do_step(0)
        else:
            root.after(50, wait_go)

    wait_go()


def main():
    try:
        ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))  # 每显示器 DPI 感知 v2，高分屏不模糊，和录屏程序一致
    except Exception:
        pass
    root = tk.Tk()
    root.title(TITLE)
    tk.Label(root, text="正在加载数据和模型……", font=("Microsoft YaHei", 18), padx=40, pady=30).pack()
    root.update()
    d = Data()
    for w in root.winfo_children():
        w.destroy()
    app = App(root, d)
    if "--auto" in sys.argv:
        cfg = json.loads(Path(sys.argv[sys.argv.index("--auto") + 1]).read_text(encoding="utf-8"))
        root.update()
        # 告诉录屏程序窗口在屏幕上的位置（含边框外的整块区域，单位：物理像素）
        x, y = root.winfo_rootx(), root.winfo_rooty()
        rect = {"x": x, "y": y, "w": root.winfo_width(), "h": root.winfo_height()}
        Path(cfg["ready"]).write_text(json.dumps(rect), encoding="utf-8")
        run_auto(app, script(d), cfg["durations"], Path(cfg["go"]))
    root.mainloop()


if __name__ == "__main__":
    main()
