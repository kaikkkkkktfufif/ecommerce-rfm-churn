"""把 H&M 公开数据（2018-09 至 2020-09，3,179 万行交易、136 万客户）转成“店铺后台导出的订单明细 CSV”，
用来测试工具在大规模、较新数据上能不能正常用。

数据来源：H&M Personalized Fashion Recommendations（Kaggle 比赛数据），这里用 Hugging Face 上免登录的副本：
https://huggingface.co/datasets/dinhlnd1610/HM-Personalized-Fashion-Recommendations
把 transactions/*.parquet 下载成 data/raw/hm/tx0.parquet … tx6.parquet，customers 下载成 data/raw/hm/customers.parquet。

注意：H&M 公布的 price 是缩放过的数（不是真实货币金额），只能比相对大小。
读 parquet 要 pyarrow：ds 环境没装，可以用 Anaconda 自带的 base 环境运行本脚本（只做格式转换）。
输出：data/raw/hm/hm_orders.csv（列：会员号、下单日期、商品编号、成交价、渠道、年龄段）
"""

from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parents[2]
RAW = BASE / "data" / "raw" / "hm"


def main() -> None:
    tx = pd.concat([pd.read_parquet(p) for p in sorted(RAW.glob("tx*.parquet"))], ignore_index=True)
    cu = pd.read_parquet(RAW / "customers.parquet", columns=["customer_id", "age"])
    age = pd.cut(cu["age"], [0, 24, 34, 44, 54, 200], labels=["<25", "25-34", "35-44", "45-54", "55+"])
    cu = pd.DataFrame({"customer_id": cu["customer_id"], "年龄段": age.astype(str).replace("nan", "未知")})
    tx = tx.merge(cu, on="customer_id", how="left")
    out = pd.DataFrame({
        "会员号": tx["customer_id"].str[:16],  # 原编号 64 位，前 16 位已经唯一（下面会检查）
        "下单日期": pd.to_datetime(tx["t_dat"]).dt.strftime("%Y-%m-%d"),
        "商品编号": tx["article_id"],
        "成交价": tx["price"],
        "渠道": tx["sales_channel_id"].map({1: "线下门店", 2: "线上"}),
        "年龄段": tx["年龄段"].fillna("未知"),
    })
    assert out["会员号"].nunique() == tx["customer_id"].nunique(), "16 位编号有重复"
    out.to_csv(RAW / "hm_orders.csv", index=False, encoding="utf-8")
    print(f"{len(out):,} 行，{out['会员号'].nunique():,} 个客户，{out['下单日期'].min()} 至 {out['下单日期'].max()}")


if __name__ == "__main__":
    main()
