"""订单表列名自动识别（双击版和网页版共用）。"""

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
