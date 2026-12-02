"""运营报表工具（双击版）：选订单表 → 自动识别列 → 一键生成 Excel 运营报表。

双击仓库根目录的“运营报表工具.bat”打开；也可以 pythonw tool/ops_gui.pyw。
背后调用 tool/shop_ops.py 的 run()，结果和命令行版完全一样。
"""

import contextlib
import ctypes
import io
import json
import os
import queue
import sys
import threading
import tkinter as tk
from datetime import date
from pathlib import Path
from tkinter import filedialog, messagebox, ttk
from tkinter import font as tkfont

import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import shop_ops  # noqa: E402

NONE = "（不用）"
SEPS = {"自动（逗号）": None, "逗号": "逗号", "空格": "空格", "制表符": "制表符", "分号": "分号", "竖线": "竖线"}
CURRENCIES = ["¥", "$", "£", "€", "NT$", "R$", "HK$", "MOP$"]
# 每个字段：(显示名, 关键词及权重)。按顺序认列，认过的列不再给后面的字段用
FIELDS = [
    ("date", "下单时间 *", [("时间", 3), ("日期", 3), ("date", 3), ("time", 2), ("timestamp", 3), ("_dt", 2)]),
    ("customer_id", "客户编号 *", [("客户", 3), ("会员", 3), ("用户", 2), ("买家", 3), ("customer", 3), ("cust", 2),
                                  ("member", 2), ("user", 2), ("buyer", 2), ("id", 1), ("编号", 1)]),
    ("amount", "金额", [("实付", 4), ("订单金额", 2), ("金额", 3), ("销售额", 4), ("总价", 3), ("sales", 3), ("amount", 2),
                       ("total", 2), ("revenue", 3), ("payment", 2)]),
    ("quantity", "数量（没有金额时用）", [("数量", 3), ("件数", 3), ("qty", 3), ("quantity", 3)]),
    ("price", "单价（没有金额时用）", [("单价", 3), ("price", 2), ("unit", 1)]),
    ("order_id", "订单号", [("订单", 3), ("单号", 3), ("invoice", 3), ("order", 2)]),
    ("product", "商品编号", [("商品", 3), ("sku", 3), ("product", 3), ("stock", 2), ("item", 2), ("货号", 3), ("id", 1), ("编号", 1), ("code", 1)]),
    ("region", "地区", [("地区", 3), ("省", 3), ("城市", 3), ("country", 3), ("state", 3), ("region", 3),
                       ("city", 3), ("pin", 1), ("邮编", 2)]),
    ("profile", "客户属性（如年龄段）", [("年龄", 3), ("age", 3), ("性别", 3), ("gender", 3), ("sex", 2), ("等级", 2)]),
]


def fmt(v) -> str:
    """预览时把 19970101.0 这种整数小数显示成 19970101。"""
    if isinstance(v, float):
        return str(int(v)) if v.is_integer() else f"{v:.2f}".rstrip("0").rstrip(".")
    return str(v)


def guess(columns: list[str]) -> dict:
    """按列名里的关键词猜每个字段对应哪一列。"""
    used, res = set(), {}
    for key, _, kws in FIELDS:
        best, score = None, 0
        for c in columns:
            if c in used:
                continue
            s = sum(w for k, w in kws if k in str(c).lower())
            if key == "amount" and any(k in str(c).lower() for k in ("单价", "unit")):
                s = 0  # 单价不是金额
            if s > score:
                best, score = c, s
        if best is not None:
            res[key] = best
            used.add(best)
    if "amount" in res and "quantity" in res and "price" in res:
        res.pop("quantity"), res.pop("price")  # 有金额就不用数量 × 单价
    return res


class QueueWriter(io.TextIOBase):
    def __init__(self, q):
        self.q = q

    def write(self, s):
        self.q.put(s)
        return len(s)


class App:
    def __init__(self, root: tk.Tk):
        self.root = root
        root.title("运营报表工具")
        sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
        W, H = int(sw * 0.62), int(sh * 0.82)
        root.geometry(f"{W}x{H}+{(sw - W) // 2}+{(sh - H) // 3}")
        root.configure(bg="white")
        self.f = lambda size, bold=False: ("Microsoft YaHei", size, "bold" if bold else "normal")
        self.path, self.columns, self.out = None, [], None
        self.q = queue.Queue()

        head = tk.Frame(root, bg="#1f4e79")
        head.pack(fill="x")
        tk.Label(head, text="  运营报表工具", font=self.f(18, True), fg="white", bg="#1f4e79").pack(side="left", pady=6)
        tk.Label(head, text="选订单表 → 确认列 → 生成报表  ", font=self.f(11), fg="#dce6f1", bg="#1f4e79").pack(side="right")

        body = tk.Frame(root, bg="white", padx=16, pady=8)
        body.pack(fill="both", expand=True)

        # 第 1 步：选文件
        s1 = tk.LabelFrame(body, text=" 第 1 步：选择订单表（CSV / TXT / Excel） ", font=self.f(12, True), bg="white", padx=10, pady=6)
        s1.pack(fill="x")
        row = tk.Frame(s1, bg="white")
        row.pack(fill="x")
        tk.Button(row, text="选择文件…", font=self.f(11, True), command=self.pick).pack(side="left")
        self.lbl_file = tk.Label(row, text="还没选文件", font=self.f(11), bg="white", fg="#666")
        self.lbl_file.pack(side="left", padx=10)
        row2 = tk.Frame(s1, bg="white")
        row2.pack(fill="x", pady=(6, 0))
        tk.Label(row2, text="分隔符：", font=self.f(11), bg="white").pack(side="left")
        self.sep = ttk.Combobox(row2, values=list(SEPS), width=10, state="readonly", font=self.f(11))
        self.sep.set("自动（逗号）")
        self.sep.pack(side="left")
        self.no_header = tk.BooleanVar(value=False)
        tk.Checkbutton(row2, text="第一行不是表头", variable=self.no_header, font=self.f(11), bg="white",
                       command=self.reload).pack(side="left", padx=12)
        self.sep.bind("<<ComboboxSelected>>", lambda e: self.reload())
        rh = tkfont.Font(family="Microsoft YaHei", size=10).metrics("linespace") + 8  # 行高跟字号走，高分屏不裁字
        ttk.Style().configure("Treeview", rowheight=rh, font=self.f(10))
        ttk.Style().configure("Treeview.Heading", font=self.f(10, True))
        self.preview = ttk.Treeview(s1, show="headings", height=5)
        self.preview.pack(fill="x", pady=(6, 0))

        # 第 2 步：确认列
        s2 = tk.LabelFrame(body, text=" 第 2 步：确认每一项对应哪一列（已自动识别，不对就改；* 为必填） ",
                           font=self.f(12, True), bg="white", padx=10, pady=6)
        s2.pack(fill="x", pady=8)
        self.combo = {}
        for i, (key, label, _) in enumerate(FIELDS):
            r, c = divmod(i, 2)
            tk.Label(s2, text=label, font=self.f(11), bg="white", anchor="e", width=20).grid(row=r, column=c * 2, sticky="e", pady=3)
            cb = ttk.Combobox(s2, values=[NONE], width=19, state="readonly", font=self.f(11))
            cb.set(NONE)
            cb.grid(row=r, column=c * 2 + 1, sticky="w", padx=(4, 14))
            self.combo[key] = cb

        # 第 3 步：设置
        s3 = tk.LabelFrame(body, text=" 第 3 步：设置 ", font=self.f(12, True), bg="white", padx=10, pady=6)
        s3.pack(fill="x")
        tk.Label(s3, text="店铺名称", font=self.f(11), bg="white").grid(row=0, column=0, sticky="e")
        self.shop = tk.Entry(s3, font=self.f(11), width=24)
        self.shop.grid(row=0, column=1, sticky="w", padx=(4, 16))
        tk.Label(s3, text="多少天不买算流失", font=self.f(11), bg="white").grid(row=0, column=2, sticky="e")
        self.days = ttk.Combobox(s3, values=["30", "60", "90", "180"], width=6, font=self.f(11))
        self.days.set("90")
        self.days.grid(row=0, column=3, sticky="w", padx=(4, 16))
        tk.Label(s3, text="货币符号", font=self.f(11), bg="white").grid(row=0, column=4, sticky="e")
        self.cur = ttk.Combobox(s3, values=CURRENCIES, width=6, font=self.f(11))
        self.cur.set("¥")
        self.cur.grid(row=0, column=5, sticky="w", padx=4)

        # 按钮 + 日志
        bar = tk.Frame(body, bg="white")
        bar.pack(fill="x", pady=8)
        self.btn_run = tk.Button(bar, text="  生成运营报表  ", font=self.f(14, True), bg="#1f4e79", fg="white", command=self.start)
        self.btn_run.pack(side="left")
        self.btn_open = tk.Button(bar, text="打开报表", font=self.f(11), state="disabled", command=self.open_out)
        self.btn_open.pack(side="left", padx=8)
        tk.Button(bar, text="保存设置", font=self.f(11), command=self.save_cfg).pack(side="right")
        tk.Button(bar, text="读取设置", font=self.f(11), command=self.load_cfg).pack(side="right", padx=8)
        self.log = tk.Text(body, height=10, font=("Consolas", 10), bg="#f5f7fa", relief="flat")
        self.log.pack(fill="both", expand=True)
        self.say("请先在第 1 步选择订单表。")

    # ---------- 读文件 ----------
    def read_opts(self) -> dict:
        o = {}
        sep = SEPS[self.sep.get()]
        if sep:
            o["sep"] = sep
        if self.no_header.get():
            o["header"] = None
        return o

    def pick(self):
        p = filedialog.askopenfilename(title="选择订单表", filetypes=[("订单表", "*.csv *.txt *.xlsx *.xls *.zip"), ("所有文件", "*.*")])
        if not p:
            return
        self.path = Path(p)
        self.lbl_file.config(text=str(self.path), fg="black")
        if not self.shop.get():
            self.shop.insert(0, self.path.stem)
        if self.path.suffix.lower() == ".txt" and self.sep.get() == "自动（逗号）":
            with open(self.path, encoding="utf-8", errors="ignore") as fh:
                first = fh.readline()
            if "," not in first and ("\t" in first or " " in first.strip()):
                self.sep.set("制表符" if "\t" in first else "空格")
        self.reload()

    def reload(self):
        if not self.path:
            return
        try:
            df = self.read_head()
        except Exception as e:  # 读不出来就提示，不崩溃
            messagebox.showerror("读不出文件", f"{e}\n\n试试换一个分隔符，或勾选“第一行不是表头”。")
            return
        if self.no_header.get():
            df.columns = [f"第{i + 1}列" for i in range(df.shape[1])]
        self.columns = [str(c) for c in df.columns]
        self.preview.delete(*self.preview.get_children())
        self.preview["columns"] = self.columns
        for c in self.columns:
            self.preview.heading(c, text=c)
            self.preview.column(c, width=110, anchor="center")
        for _, r in df.head(5).iterrows():
            self.preview.insert("", "end", values=[fmt(v) for v in r.values])
        g = guess(self.columns)
        for key, cb in self.combo.items():
            cb["values"] = [NONE] + self.columns
            cb.set(g.get(key, NONE))
        n_ok = sum(k in g for k in ("customer_id", "date")) + ("amount" in g or ("quantity" in g and "price" in g))
        self.say(f"已读取：{self.path.name}（预览前 5 行），共 {len(self.columns)} 列；自动识别了 {len(g)} 项"
                 + ("。请检查第 2 步。" if n_ok == 3 else "。必填项没认全，请在第 2 步手动选择。"))

    def read_head(self) -> pd.DataFrame:
        if self.path.suffix.lower() in (".xlsx", ".xls"):
            return pd.read_excel(self.path, nrows=200, header=None if self.no_header.get() else 0)
        o = self.read_opts()
        alias = {"空格": r"\s+", "制表符": "\t", "逗号": ",", "分号": ";", "竖线": "|"}
        kw = {"sep": alias.get(o.get("sep"), ","), "nrows": 200}
        if self.no_header.get():
            kw["header"] = None
        try:
            return pd.read_csv(self.path, encoding="utf-8-sig", **kw)
        except UnicodeDecodeError:
            return pd.read_csv(self.path, encoding="gbk", **kw)

    # ---------- 配置 ----------
    def build_cfg(self) -> dict:
        if not self.path:
            raise ValueError("请先选择订单表")
        sel = {k: cb.get() for k, cb in self.combo.items() if cb.get() != NONE}
        if "customer_id" not in sel or "date" not in sel:
            raise ValueError("“客户编号”和“下单时间”必须选")
        if "amount" not in sel and not ("quantity" in sel and "price" in sel):
            raise ValueError("请选“金额”，或者同时选“数量”和“单价”")
        cols = {k: v for k, v in sel.items() if k != "profile"}
        if "amount" in cols:
            cols.pop("quantity", None), cols.pop("price", None)
        try:
            days = int(self.days.get())
        except ValueError:
            raise ValueError("“多少天不买算流失”要填数字")
        shop = self.shop.get().strip() or self.path.stem
        cfg = {"shop_name": shop, "data": str(self.path), "columns": cols, "currency": self.cur.get(),
               "churn_days": days,
               "output": str(self.path.with_name(f"{shop}_运营报表_{date.today():%Y%m%d}.xlsx"))}
        ro = self.read_opts()
        if self.no_header.get():
            ro["names"] = self.columns
        if ro and self.path.suffix.lower() not in (".xlsx", ".xls"):
            cfg["read_options"] = ro
        if "profile" in sel:
            cfg["profile_columns"] = [sel["profile"]]
        return cfg

    def save_cfg(self):
        try:
            cfg = self.build_cfg()
        except ValueError as e:
            messagebox.showwarning("还不能保存", str(e))
            return
        p = filedialog.asksaveasfilename(title="保存设置", defaultextension=".json", initialdir=HERE / "configs",
                                         initialfile=f"{cfg['shop_name']}.json", filetypes=[("设置", "*.json")])
        if p:
            Path(p).write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
            self.say(f"设置已保存：{p}（下次点“读取设置”即可）")

    def load_cfg(self):
        p = filedialog.askopenfilename(title="读取设置", initialdir=HERE / "configs", filetypes=[("设置", "*.json")])
        if not p:
            return
        try:
            cfg = json.loads(Path(p).read_text(encoding="utf-8-sig"))
        except Exception as e:
            messagebox.showerror("设置文件有误", str(e))
            return
        data = Path(cfg["data"])
        self.path = data if data.is_absolute() else shop_ops.BASE / data
        self.lbl_file.config(text=str(self.path), fg="black")
        ro = cfg.get("read_options", {})
        self.sep.set(next((k for k, v in SEPS.items() if v == ro.get("sep")), "自动（逗号）"))
        self.no_header.set("header" in ro and ro["header"] is None)
        self.reload()
        if ro.get("names"):  # 没有表头的文件：用设置里的列名
            self.columns = ro["names"]
            for cb in self.combo.values():
                cb["values"] = [NONE] + self.columns
        for key, cb in self.combo.items():
            cb.set(cfg.get("columns", {}).get(key, NONE))
        if cfg.get("profile_columns"):
            self.combo["profile"].set(cfg["profile_columns"][0])
        self.shop.delete(0, "end")
        self.shop.insert(0, cfg.get("shop_name", ""))
        self.days.set(str(cfg.get("churn_days", 90)))
        self.cur.set(cfg.get("currency", "¥"))
        self.say(f"已读取设置：{Path(p).name}")

    # ---------- 运行 ----------
    def say(self, s: str):
        self.log.insert("end", s + ("\n" if not s.endswith("\n") else ""))
        self.log.see("end")

    def start(self, cfg: dict | None = None):
        try:
            cfg = cfg or self.build_cfg()
        except ValueError as e:
            messagebox.showwarning("还不能生成", str(e))
            return
        self.btn_run.config(state="disabled", text="  正在生成……  ")
        self.btn_open.config(state="disabled")
        self.say("—— 开始生成 ——")
        threading.Thread(target=self.work, args=(cfg,), daemon=True).start()
        self.root.after(200, self.poll)

    def work(self, cfg):
        w = QueueWriter(self.q)
        try:
            with contextlib.redirect_stdout(w):
                out = shop_ops.run(cfg)
            self.q.put(("done", out))
        except SystemExit as e:  # shop_ops 用 sys.exit 报配置/数据问题
            self.q.put(("error", str(e)))
        except Exception as e:
            self.q.put(("error", f"出错了：{type(e).__name__}: {e}"))

    def poll(self):
        while not self.q.empty():
            m = self.q.get()
            if isinstance(m, tuple):
                kind, val = m
                self.btn_run.config(state="normal", text="  生成运营报表  ")
                if kind == "done":
                    self.out = Path(val)
                    self.btn_open.config(state="normal")
                    self.say(f"✔ 完成！报表在：{self.out}")
                    if not getattr(self, "no_autoopen", False):
                        self.open_out()
                else:
                    self.say("✘ " + val)
                    messagebox.showerror("没能生成报表", val)
                return
            self.log.insert("end", m)
            self.log.see("end")
        self.root.after(200, self.poll)

    def open_out(self):
        if self.out and self.out.exists():
            os.startfile(self.out)


def main():
    try:
        ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))  # 高分屏不模糊
    except Exception:
        pass
    root = tk.Tk()
    App(root)
    root.mainloop()


if __name__ == "__main__":
    main()
