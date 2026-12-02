"""双击版界面测试：真的打开窗口，依次载入四家真实店铺的订单表，检查自动识别的列、生成报表。

另外只截取本窗口自己的画面（PrintWindow），存到 tool/tests/_data/gui_*.png 方便检查界面。
运行：python tool/tests/gui_test.py（要先有 data/cleaned/ 和 data/raw/ 里的数据）
"""

import ctypes
import importlib.util
import sys
import time
from pathlib import Path

import pandas as pd
from PIL import Image

BASE = Path(__file__).resolve().parents[2]
T = BASE / "tool" / "tests" / "_data"
ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))


def load(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


gui = load(BASE / "tool" / "ops_gui.pyw", "ops_gui")
rec = load(BASE / "video" / "record_gui_demo.py", "rec")
errors = []
gui.messagebox.showerror = lambda t, m: errors.append(f"{t}：{m}")
gui.messagebox.showwarning = lambda t, m: errors.append(f"{t}：{m}")

CASES = [  # (名字, 文件, 分隔符, 无表头, 期望自动识别, 手动指定)
    ("英国UCI", BASE / "data/cleaned/uci_clean.csv", "自动（逗号）", False,
     {"date": "InvoiceDate", "customer_id": "Customer ID", "amount": "Sales", "order_id": "Invoice",
      "product": "StockCode", "region": "Country"}, {}),
    ("巴西Olist", BASE / "data/cleaned/olist_orders_clean.csv", "自动（逗号）", False,
     {"date": "order_purchase_timestamp", "customer_id": "customer_unique_id", "amount": "订单金额",
      "order_id": "order_id", "region": "customer_state"}, {}),
    ("台湾TaFeng", BASE / "data/raw/tafeng/ta_feng.csv.zip", "自动（逗号）", False,
     {"date": "TRANSACTION_DT", "customer_id": "CUSTOMER_ID", "amount": "SALES_PRICE", "product": "PRODUCT_ID",
      "region": "PIN_CODE", "profile": "AGE_GROUP"}, {}),
    ("美国CDNOW", BASE / "data/raw/cdnow/CDNOW_master.txt", "空格", True,
     {}, {"customer_id": "第1列", "date": "第2列", "amount": "第4列"}),
    ("中文表头Excel", T / "t1.xlsx", None, False,
     {"date": "下单时间", "customer_id": "会员号", "amount": "实付金额", "order_id": "订单编号", "region": "省份"}, {}),
]


def snap(app, name):
    app.root.update()
    time.sleep(0.3)
    app.root.update()
    hwnd = rec.user32.FindWindowW(None, "运营报表工具")
    g = rec.WindowGrabber(hwnd)
    Image.frombuffer("RGBA", (g.w, g.h), g.grab(), "raw", "BGRA", 0, 1).convert("RGB").save(T / f"gui_{name}.png")
    g.close()


def main() -> int:
    root = gui.tk.Tk()
    app = gui.App(root)
    app.no_autoopen = True
    root.update()
    fails = 0
    for name, path, sep, nohdr, expect, manual in CASES:
        if not path.exists():
            print(f"跳过  {name}：没有 {path}")
            continue
        errors.clear()
        app.path = path
        app.lbl_file.config(text=str(path), fg="black")  # 和点“选择文件”后的显示一致
        app.shop.delete(0, "end")
        app.shop.insert(0, f"界面测试_{name}")
        if sep:
            app.sep.set(sep)
        app.no_header.set(nohdr)
        app.reload()
        got = {k: cb.get() for k, cb in app.combo.items() if cb.get() != gui.NONE}
        wrong = {k: (got.get(k), v) for k, v in expect.items() if got.get(k) != v}
        for k, v in manual.items():
            app.combo[k].set(v)
        snap(app, name)
        try:
            cfg = app.build_cfg()
        except ValueError as e:
            print(f"失败  {name}：{e}")
            fails += 1
            continue
        cfg["output"] = str(T / f"gui_{name}.xlsx")
        app.start(cfg)  # 走和点按钮一样的后台线程
        t0 = time.time()
        while app.btn_run.cget("state") == "disabled" and time.time() - t0 < 300:
            root.update()
            time.sleep(0.1)
        ok_run = app.out == Path(cfg["output"]) and not errors
        n = len(pd.read_excel(cfg["output"], sheet_name="客户明细")) if ok_run else 0
        ok = ok_run and not wrong
        fails += not ok
        msg = f"自动识别 {'全对' if not wrong else '不对：' + str(wrong)}；报表 {'已生成，客户 ' + format(n, ',') if ok_run else '失败 ' + str(errors)}"
        print(f"{'通过' if ok else '失败'}  {name:<10} {msg}")
    root.destroy()
    print(f"\n失败 {fails} 项；界面截图在 {T}\\gui_*.png")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
