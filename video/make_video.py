"""生成项目演示视频 video/项目演示.mp4（约 3 分钟，中文配音 + 字幕）。

做法：
1. 用 matplotlib 画 10 张 1920×1080 的幻灯片（标题 + 要点 + outputs/figures 里的真实结果图 + 底部字幕）
2. 用 Windows 自带的中文语音（Microsoft Huihui，System.Speech）把每页解说词转成 wav
3. 用 ffmpeg（imageio-ffmpeg 自带）把每页图片配上对应语音，拼成一个 mp4
视频里的所有数字都来自报告（已由 src/check_report.py 核对）。
运行：python video/make_video.py（需要 ffmpeg：pip install imageio-ffmpeg，或设置环境变量 FFMPEG=ffmpeg.exe 路径；配音需要中文 Windows 的 Huihui 语音）
"""

import os
import re
import subprocess
import wave
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.image as mpimg
import matplotlib.pyplot as plt

BASE = Path(__file__).resolve().parent.parent
FIG = BASE / "outputs" / "figures"
WORK = BASE / "video" / "_build"
OUT = BASE / "video" / "项目演示.mp4"

plt.rcParams["font.sans-serif"] = ["Microsoft YaHei", "SimHei"]
plt.rcParams["axes.unicode_minus"] = False

BLUE, GRAY = "#1f4e79", "#444444"

# 每页：标题、要点（左侧/上方）、图（可选）、解说词（配音 + 字幕）
SLIDES = [
    {
        "title": "基于电商数据的用户行为分析与客群分群",
        "points": ["RFM + K-Means 客群分群", "用户流失预测", "时间序列与备货预警",
                   "", "数据科学导论 · 澳门城市大学", "小组成员：罗祺骞、游泓柯"],
        "fig": None,
        "say": "大家好，我们的课题是基于电商数据的用户行为分析与客群分群。我们做了三件事：客户分群、流失预测，以及时间序列和备货预警。",
    },
    {
        "title": "回应中期答辩老师的三点建议",
        "points": ["① 数据集太单一 → 加入巴西 Olist，做英德法澳四国对比和跨平台对比",
                   "② 别只用常用模型和特征 → RFM 之外加 7 个新特征，以 GitHub 半成品为基线做对比",
                   "③ 加时间维度 → 季节分解、节日效应、Holt-Winters 与 ARIMA 预测、备货预警"],
        "fig": None,
        "say": "中期答辩后，老师提了三点建议。第一，数据集太单一，所以我们加入了巴西数据，并做了国家和平台对比。第二，不只用常用模型和特征，我们新增了七个特征，并以一个开源项目为基线做对比。第三，加入时间维度，做了节日效应和销量预测。",
    },
    {
        "title": "两个数据集",
        "points": ["英国 UCI Online Retail II：2009–2011 年，礼品批发商",
                   "  清洗后 773,334 行交易，5,860 个客户",
                   "巴西 Olist：2016–2018 年，零售电商",
                   "  96,478 个已交付订单，93,358 个用户",
                   "清洗：去空值、退货、重复，并去掉被取消的原订单"],
        "fig": None,
        "say": "我们用了两个公开数据集。英国数据来自一家礼品批发商，清洗后有五千八百六十个客户。巴西数据来自零售电商平台，有九万三千多个用户。清洗时，我们还去掉了被取消的原订单，避免虚增销量。",
    },
    {
        "title": "结果一：英国客户分成 4 群",
        "points": ["高价值活跃客户 20.1%", "流失风险客户 25.2%", "新客户 / 潜力客户 21.1%", "沉睡低价值客户 33.7%"],
        "fig": "02_客群雷达图.png",
        "say": "先对 RFM 取对数再做 K-Means，英国客户分成四群。高价值活跃客户占百分之二十，流失风险客户占百分之二十五，他们以前常买，但已经大约半年没来了。",
    },
    {
        "title": "和基线项目对比：分群效果明显更好",
        "points": ["基线：GitHub 项目 alifialistu/RFMAnalysis-KMeans", "基线会员等级：99.7% 客户都在 Bronze",
                   "改进后 4 群人数均衡", "CH 指数：4,998 vs 基线 1,006"],
        "fig": "02b_基线vs改进_群人数分布.png",
        "say": "我们以 GitHub 上的一个半成品为基线。它没有取对数，结果百分之九十九点七的客户都被分进同一档。我们改进后，四个群人数均衡，聚类指标约为基线的五倍。",
    },
    {
        "title": "跨平台对比：英国 vs 巴西完全不同",
        "points": ["复购率：英国 72.4%  vs  巴西 3.0%", "人均订单：6.26  vs  1.03",
                   "前 10% 用户贡献销售额：63.2%  vs  38.3%"],
        "fig": "03_跨平台用户画像对比.png",
        "say": "两个平台的用户完全不同。英国客户百分之七十二会复购，巴西只有百分之三。英国的销售额集中在大客户身上，巴西则比较分散。所以不同平台需要不同的策略。",
    },
    {
        "title": "结果二：流失预测",
        "points": ["随机森林 ROC-AUC 0.862，F1 0.841", "最重要的特征：复购率（新特征）、R、M",
                   "风险最高的 20% 客户中，94.9% 真的流失"],
        "fig": "04_特征重要性.png",
        "say": "流失预测中，随机森林的 AUC 是零点八六二。最重要的特征是我们新加的复购率。模型选出的风险最高的两成客户里，百分之九十四点九真的流失了，可以优先挽回。",
    },
    {
        "title": "结果三：节日效应",
        "points": ["英国旺季在 9–11 月：比全年日均高 47%–57%", "英国黑五当天：几乎没有增长",
                   "巴西黑五当天：是前 30 天日均的 6.4 倍"],
        "fig": "05_节日效应.png",
        "say": "在时间维度上，英国批发商的旺季是九到十一月，比全年平均高约一半，黑五当天反而没有增长。巴西的黑五则是真正的购物节，当天销售额是平时的六点四倍。",
    },
    {
        "title": "销量预测与备货预警",
        "points": ["Holt-Winters MAPE 26.7%，优于 ARIMA 33.9%",
                   "预警规则：预测 > 过去 30 天 × 1.5 → 备货",
                   "回测：同比规则命中 3 次，Holt-Winters 命中 1 次"],
        "fig": "05_预测图.png",
        "say": "预测方面，Holt-Winters 的误差是百分之二十六点七，比 ARIMA 更准。备货预警回测发现，按去年同期涨幅来预警效果更好。所以短期补货用 Holt-Winters，季度备货看去年同期。",
    },
    {
        "title": "商业策略与总结",
        "points": ["高价值客户：VIP 服务；流失风险客户：召回优惠券",
                   "每月给客户打流失分，前 20% 优先挽回",
                   "英国：8 月底备货迎接旺季；巴西：黑五前重点备货",
                   "", "代码：github.com/kaikkkkkktfufif/ecommerce-rfm-churn"],
        "fig": None,
        "say": "最后是商业建议：高价值客户做 VIP 服务，流失风险客户发召回优惠券；每月给客户打流失分；英国八月底开始备货，巴西重点准备黑五。全部代码都在 GitHub 上，可以从头复现。谢谢大家。",
    },
]


def wrap_cn(text: str, width: int) -> list[str]:
    """中文字幕换行：按显示宽度（汉字算 1，英文/数字算 0.55）断行，英文单词和数字不拆开，
    行首不放标点。"""
    tokens = re.findall(r"[A-Za-z0-9.\-+%]+|\s+|.", text)
    lines, cur, w = [], "", 0.0
    for t in tokens:
        tw = len(t) * (0.55 if t.isascii() else 1.0)
        if w + tw > width and cur and t not in "，。；：、！？）":
            lines.append(cur.strip())
            cur, w = "", 0.0
        cur += t
        w += tw
    if cur.strip():
        lines.append(cur.strip())
    return lines


def draw_slide(i: int, s: dict, path: Path) -> None:
    fig = plt.figure(figsize=(19.2, 10.8), dpi=100)
    fig.patch.set_facecolor("white")
    fig.add_artist(plt.Rectangle((0, 0.9), 1, 0.1, color=BLUE, transform=fig.transFigure))
    fig.text(0.04, 0.95, s["title"], fontsize=40, color="white", va="center", weight="bold")
    fig.text(0.96, 0.95, f"{i + 1} / {len(SLIDES)}", fontsize=22, color="white", va="center", ha="right")

    if s["fig"]:
        y = 0.84
        for p in s["points"]:
            fig.text(0.04, y, ("• " + p) if p else "", fontsize=26, color=GRAY, va="top")
            y -= 0.06
        img = mpimg.imread(FIG / s["fig"])
        top = y - 0.01
        h_avail = top - 0.17
        ax = fig.add_axes([0.04, 0.17, 0.92, h_avail])
        ax.imshow(img)
        ax.axis("off")
    else:
        y = 0.78 if i else 0.72
        for p in s["points"]:
            size = 34 if i == 0 and p and not p.startswith(("数据科学", "小组")) else 30
            fig.text(0.5 if i == 0 else 0.07, y, (p if i == 0 else ("• " + p if p and not p.startswith("  ") else p)),
                     fontsize=size, color=GRAY, va="top", ha="center" if i == 0 else "left")
            y -= 0.085

    # 底部字幕
    fig.add_artist(plt.Rectangle((0, 0), 1, 0.15, color="#f2f2f2", transform=fig.transFigure))
    sub = "\n".join(wrap_cn(s["say"], 54))
    fig.text(0.5, 0.075, sub, fontsize=23, color="black", ha="center", va="center", linespacing=1.4)
    fig.savefig(path)
    plt.close(fig)


def tts(text: str, wav: Path) -> None:
    ps = (
        "Add-Type -AssemblyName System.Speech;"
        "$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;"
        "$s.SelectVoice('Microsoft Huihui Desktop');$s.Rate=0;"
        f"$s.SetOutputToWaveFile('{wav}');"
        f"$s.Speak([IO.File]::ReadAllText('{wav.with_suffix('.txt')}',[Text.Encoding]::UTF8));$s.Dispose()"
    )
    wav.with_suffix(".txt").write_text(text, encoding="utf-8")
    powershell = os.path.join(os.environ.get("SystemRoot", "C:\\Windows"),
                              "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    subprocess.run([powershell, "-NoProfile", "-Command", ps], check=True)


def wav_seconds(wav: Path) -> float:
    with wave.open(str(wav)) as w:
        return w.getnframes() / w.getframerate()


def main() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    # ffmpeg：优先用环境变量 FFMPEG 指定的路径，否则用 imageio-ffmpeg 自带的
    ff = os.environ.get("FFMPEG")
    if not ff:
        import imageio_ffmpeg
        ff = imageio_ffmpeg.get_ffmpeg_exe()
    parts = []
    total = 0.0
    for i, s in enumerate(SLIDES):
        png, wav, mp4 = WORK / f"s{i:02d}.png", WORK / f"s{i:02d}.wav", WORK / f"s{i:02d}.mp4"
        draw_slide(i, s, png)
        tts(s["say"], wav)
        dur = wav_seconds(wav) + 0.8  # 每页结尾留 0.8 秒
        total += dur
        subprocess.run([ff, "-y", "-loglevel", "error", "-loop", "1", "-i", str(png), "-i", str(wav),
                        "-af", "apad", "-t", f"{dur:.2f}", "-c:v", "libx264", "-tune", "stillimage",
                        "-pix_fmt", "yuv420p", "-r", "25", "-c:a", "aac", "-b:a", "128k", str(mp4)], check=True)
        parts.append(mp4)
        print(f"第 {i + 1} 页：{dur:.1f} 秒")
    lst = WORK / "list.txt"
    lst.write_text("".join(f"file '{p.name}'\n" for p in parts), encoding="utf-8")
    subprocess.run([ff, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst),
                    "-c", "copy", str(OUT)], check=True, cwd=WORK)
    print(f"已生成：{OUT}（约 {total / 60:.1f} 分钟，{OUT.stat().st_size / 1e6:.1f} MB）")


if __name__ == "__main__":
    main()
