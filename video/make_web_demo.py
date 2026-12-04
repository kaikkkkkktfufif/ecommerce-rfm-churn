"""生成网页版演示视频 video/电商运营助手_完整演示.mp4：本机真实运行 + 录屏 + 中文配音 + 字幕 + 剪辑。

流程：
1. 生成原始订单表页面（video/web_pages.py raw）
2. 启动 tool/web_app.py（端口 8791），用 Playwright 打开真实浏览器操作并录屏（video/record_web_demo.js）：
   原始数据 → 选择英国 UCI 示例 → 自动识别字段 → 开始分析 → 运营看板 → 下载 Excel → H&M 3,000 多万行大数据
3. Windows 自带中文语音（Microsoft Huihui）逐句配音，字幕按句显示
4. ffmpeg 按录屏里记下的时间点剪辑：H&M 分析的等待时间剪掉，用一张说明卡片代替
需要：Node.js + playwright-core（环境变量 PW_CORE）与 Chromium；ffmpeg（环境变量 FFMPEG 或 imageio-ffmpeg）。
运行：python video/make_web_demo.py
"""

import json
import os
import subprocess
import sys
import time
import urllib.request
import wave
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
WORK = BASE / "video" / "_web_build"
REC = WORK / "rec"
OUT = BASE / "video" / "电商运营助手_完整演示.mp4"
OUT_SHORT = BASE / "video" / "电商运营助手_演示_2分钟.mp4"  # --short：画面加速、配音精简
OUT_MEDIUM = BASE / "video" / "电商运营助手_演示_3分钟.mp4"  # --medium：答辩现场播放用，版面导览 + 真 Excel 录屏 + H&M 数据来源
PORT = 8791
PY = sys.executable


def ffmpeg() -> str:
    if os.environ.get("FFMPEG"):
        return os.environ["FFMPEG"]
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def tts_all(items: list[tuple[str, Path]], rate: int = 0) -> None:
    """一次调用 PowerShell，把每句话转成 wav（Microsoft Huihui）。"""
    lst = WORK / "tts.json"
    lst.write_text(json.dumps([[t, str(p)] for t, p in items], ensure_ascii=False), encoding="utf-8")
    ps = ("Add-Type -AssemblyName System.Speech;$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;"
          f"$s.SelectVoice('Microsoft Huihui Desktop');$s.Rate={rate};"
          f"$j=Get-Content -Raw -Encoding UTF8 '{lst}' | ConvertFrom-Json;"
          "foreach($x in $j){$s.SetOutputToWaveFile($x[1]);$s.Speak($x[0]);$s.SetOutputToNull()}")
    subprocess.run([os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe"), "-NoProfile", "-Command", ps], check=True)


def wav_len(p: Path) -> float:
    with wave.open(str(p)) as w:
        return w.getnframes() / w.getframerate()


def _dur(p: Path) -> float:
    r = subprocess.run([ffmpeg(), "-i", str(p)], capture_output=True, text=True, encoding="utf-8", errors="ignore").stderr
    h, m_, sec = r.split("Duration: ")[1].split(",")[0].split(":")
    return int(h) * 3600 + int(m_) * 60 + float(sec)


def start_server():
    env = {**os.environ, "SHOP_WEB_PORT": str(PORT)}
    srv = subprocess.Popen([PY, "-W", "ignore", str(BASE / "tool" / "web_app.py"), "--no-browser"], cwd=BASE, env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(100):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/examples", timeout=5)
            return srv
        except Exception:
            time.sleep(0.5)
    srv.terminate()
    sys.exit("网页版没有启动")


def record():
    REC.mkdir(parents=True, exist_ok=True)
    subprocess.run([PY, "-W", "ignore", str(BASE / "video" / "web_pages.py"), "raw"], check=True)
    srv = start_server()
    try:
        env = {**os.environ, "APP": f"http://127.0.0.1:{PORT}", "OUTDIR": str(REC), "PYTHON": PY}
        subprocess.run(["node", str(BASE / "video" / "record_web_demo.js")], env=env, check=True)
    finally:
        srv.terminate()
    record_excel()


def record_excel():
    """用本机真正的 Excel 打开刚下载的报表，逐页展示并录屏（约 40 秒，期间 Excel 窗口会置顶）。"""
    ps = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    subprocess.run([ps, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(BASE / "video" / "record_excel.ps1"),
                    str(REC / "uci_报表.xlsx"), str(REC / "excel.mp4"), str(REC / "excel_marks.json"), ffmpeg()], check=True)


def compose(short: bool = False, medium: bool = False):
    marks = json.loads((REC / "marks.json").read_text(encoding="utf-8"))
    if (REC / "excel_marks.json").exists():
        marks["excel"] = json.loads((REC / "excel_marks.json").read_text(encoding="utf-8-sig"))
    hm = json.loads((BASE / "outputs" / "tables" / "hm_scale_test.json").read_text(encoding="utf-8"))
    wait_min = round((marks["hm"]["dash"] - marks["hm"]["run"]) / 60)
    cards = WORK / "cards"
    cards.mkdir(parents=True, exist_ok=True)
    card = lambda name, t, s: (subprocess.run([PY, str(BASE / "video" / "web_pages.py"), "card", str(cards / name), t, s], check=True), cards / name)[1]
    intro = card("intro.png", "电商运营助手 · 完整演示", "从原始订单表到客群、流失预警与备货建议（本机真实运行）")
    ff = card("ff.png", f"分析运行中（实际约 {wait_min} 分钟）", f"{hm['rows']:,} 行 · {hm['customers']:,} 个客户 · 以下已快进")
    outro = card("outro.png", "谢谢观看", "代码与报告：github.com/kaikkkkkktfufif/ecommerce-rfm-churn")

    # 每段：(画面, 起, 止, 句子)；句子可以是 (字幕, 朗读文字)
    U, M = marks["uci"], marks["hm"]
    pieces = [
        (intro, 0, 0, ["本视频演示我们开发的电商运营助手。", "从店铺导出的原始订单表开始，到客户分群、流失预警和备货建议。", "全部内容均在本机真实运行并录制。"]),
        ("raw", 0, marks["raw"]["end"], ["这是英国礼品批发店后台导出的原始订单表，约一百零七万行。", "每一行是一件商品的购买记录。",
                                         "红色是以 C 开头的取消订单，黄色是缺失客户编号的记录。", "这些数据若不经处理，会导致错误的结论。"]),
        ("uci", 0, U["dash"], ["打开电商运营助手。第一步，拖入订单表，或选择真实店铺示例。", "这里选择英国礼品批发店。",
                                "第二步，程序按列名自动识别客户编号、下单时间和金额等字段。", "确认无误后，点击开始分析。"]),
        ("uci", U["dash"], U["rescue"], ["几秒钟后得到运营看板。", ("顶部是关键指标：5,860 个客户，自动分为 4 个客群，960 位客户值得挽回。", "顶部是关键指标：5860 个客户，自动分为 4 个客群，960 位客户值得挽回。"),
                                         "下方是各客群的规模与对应的营销策略。"]),
        ("uci", U["rescue"], U["stock"], ["挽回名单可以搜索、按风险筛选，点击客户即可查看流失概率和跟进建议。"]),
        ("uci", U["stock"], U["analysis"], ["备货预警可以选择过去的某一天，检验当时的预警是否准确。", "下面是流失模型的可信度说明。"]),
        # 模型分析部分按录屏脚本里的停留时间切成三段（选 K 与雷达图约 7 秒、ROC 与混淆矩阵约 4 秒；切点避开滚动中的画面），让画面等配音
        ("uci", U["analysis"], U["analysis"] + 6.8, ["新增的模型分析部分，给出结论背后的依据。", "首先是选择客群数量的依据，以及各客群的雷达图。"]),
        ("uci", U["analysis"] + 6.8, U["analysis"] + 11.2, ["然后是流失模型的 ROC 曲线和混淆矩阵。"]),
        ("uci", U["analysis"] + 11.2, U["download"], ["最后是每月和每周的销售规律、趋势分解、预测检验和地区对比。"]),
        ("uci", U["download"], U["end"], ["点击下载，得到完整的 Excel 运营报表。", "报表包括总览、客群概览、挽回名单、客户明细和备货预警等七页。",
                                          "客服与采购人员可以直接按表开展工作。"]),
        ("hm", 0, M["run"] + 3, [("为检验大型店铺能否使用，我们导入 H&M 约 3,179 万行真实交易数据。", "为检验大型店铺能否使用，我们导入 H 和 M 约三千一百七十九万行真实交易数据。"),
                                 "程序同样自动识别字段，然后开始分析。"]),
        (ff, 0, 0, [(f"实际运行约 {wait_min} 分钟，视频中已快进。", f"实际运行约 {wait_min} 分钟，视频中已快进。")]),
        ("hm", M["dash"] - 0.5, M["end"], [(f"分析完成：{hm['customers'] / 1e4:.0f} 万个客户，分为 {hm['k']} 个客群，流失模型 AUC 为 {hm['auc']}。",
                                             f"分析完成：{hm['customers'] / 1e4:.0f} 万个客户，分为 {hm['k']} 个客群，流失模型 A U C 为 {hm['auc']}。"),
                                            "模型分析同样自动生成，说明工具在数千万行的数据上同样可以使用。"]),
        (outro, 0, 0, ["以上是电商运营助手从导入数据到得出结论的完整流程。", "全部代码已在 GitHub 开源。谢谢观看。"]),
    ]
    if short:  # 2 分钟版：同一份录屏，操作过程加速播放，每段只留一句配音；第 5 个元素是播放倍速
        pieces = [
            ("raw", 0, marks["raw"]["end"], ["这是店铺导出的原始订单表，红色是取消订单，黄色是缺失客户编号。"], 1.0),
            ("uci", 0, U["dash"], ["上传订单表后，程序自动识别客户编号、时间和金额等字段，点击开始分析。"], 1.8),
            ("uci", U["dash"], U["rescue"], [("几秒后得到看板：5,860 个客户，4 个客群，960 人值得挽回。", "几秒后得到看板：5860 个客户，4 个客群，960 人值得挽回。")], 1.3),
            ("uci", U["rescue"], U["stock"], ["挽回名单可以搜索，点击客户即可查看流失概率和建议。"], 1.5),
            ("uci", U["stock"], U["analysis"], ["备货预警可以回看历史日期，检验当时的预警是否准确。"], 1.6),
            ("uci", U["analysis"], U["download"], ["模型分析给出结论的依据：选 K、ROC 曲线、混淆矩阵和季节规律。"], 2.2),
            ("uci", U["download"], U["end"], ["最后一键下载 Excel 运营报表。"], 1.8),
            ("hm", 0, M["run"] + 3, [("再用 H&M 约 3,179 万行真实交易测试。", "再用 H 和 M 约三千一百七十九万行真实交易测试。")], 1.3),
            (ff, 0, 0, [(f"实际运行约 {wait_min} 分钟，已快进。", f"实际运行约 {wait_min} 分钟，已快进。")], 1.0),
            ("hm", M["dash"] - 0.5, M["end"], [(f"{hm['customers'] / 1e4:.0f} 万个客户，{hm['k']} 个客群，AUC {hm['auc']}，模型分析同样自动生成。",
                                                 f"{hm['customers'] / 1e4:.0f} 万个客户，{hm['k']} 个客群，A U C {hm['auc']}，模型分析同样自动生成。")], 1.8),
        ]

    if medium:  # 3 分钟版：放慢节奏，逐块介绍看板版面，用真正的 Excel 打开报表，并说明 H&M 数据来源
        X = marks["excel"]
        src_card = card("hm_src.png", "H&M 数据从哪里来",
                        f"Kaggle 公开比赛：H&M Personalized Fashion Recommendations\n{hm['range']} · {hm['rows']:,} 行 · {hm['customers']:,} 个客户")
        pieces = [
            (intro, 0, 0, ["下面演示电商运营助手，画面全部为本机真实运行录制。"]),
            ("raw", 0, marks["raw"]["end"], ["这是英国礼品批发店导出的原始订单表。", "红色是取消订单，黄色是缺失客户编号的记录。"]),
            ("uci", 0, U["dash"], ["第一步，选择订单表，这里用英国店铺示例。", "第二步，程序自动识别各列，确认后开始分析。"], 1.4),
            ("uci", U["dash"], U["kpis"], ["几秒后进入运营看板，右上角可以换店分析或下载报表。"]),
            ("uci", U["kpis"], U["seg"], [("第一行是关键指标：5,860 个客户，4 个客群，960 人值得挽回。", "第一行是关键指标：5860 个客户，4 个客群，960 人值得挽回。")]),
            ("uci", U["seg"], U["rescue"], ["第二行左边是客群构成，", "右边是每个客群的人数和运营策略。"]),
            ("uci", U["rescue"], U["stock"], ["第三行给客服：挽回名单可以按风险筛选，", "点击客户即可看到流失概率和跟进建议。"]),
            ("uci", U["stock"], U["model"], ["第四行给采购：选预警日期，对比预测与实际，判断是否备货。"]),
            ("uci", U["model"], U["analysis"], ["第五行说明流失模型靠不靠谱，以及哪些特征最重要。"]),
            ("uci", U["analysis"], U["a_roc"], ["下方模型分析给出依据：先是选客群数量和各客群雷达图；"]),
            ("uci", U["a_roc"], U["a_month"], ["然后是流失模型的 ROC 曲线和混淆矩阵；"]),
            ("uci", U["a_month"], U["download"], ["最后是销售规律、趋势分解、预测检验和地区对比。"], 1.2),
            ("uci", U["download"], U["end"], ["点击下载，得到 Excel 运营报表。"]),
            ("excel", X["s1"], X["s3"], ["用 Excel 打开报表：总览页汇总主要结论，", "客群概览页列出各客群的规模和策略。"]),
            ("excel", X["s3"], X["s5"], ["挽回名单 960 人，附流失概率和建议；", ("客户明细列出全部 5,860 位客户。", "客户明细列出全部 5860 位客户。")]),
            ("excel", X["s5"], X["end"], ["最后是备货预警、未来 7 天销量预测和模型评估。"]),
            (src_card, 0, 0, [("规模测试用 H&M 数据，来自 Kaggle 公开比赛，是真实交易记录。", "规模测试用 H 和 M 数据，来自 Kaggle 公开比赛，是真实交易记录。"),
                              ("2018 到 2020 年，共 3,179 万行、136 万个客户。", "2018 到 2020 年，共三千一百七十九万行、136 万个客户。")]),
            ("hm", 0, M["run"] + 3, ["导入后，程序同样自动识别字段，开始分析。"], 1.2),
            (ff, 0, 0, [(f"实际运行约 {wait_min} 分钟，视频中已快进。", f"实际运行约 {wait_min} 分钟，视频中已快进。")]),
            ("hm", M["dash"] - 0.5, M["end"], [(f"分析完成：{hm['customers'] / 1e4:.0f} 万个客户，{hm['k']} 个客群，流失模型 AUC 为 {hm['auc']}。",
                                                 f"分析完成：{hm['customers'] / 1e4:.0f} 万个客户，{hm['k']} 个客群，流失模型 A U C 为 {hm['auc']}。"),
                                                "数千万行的数据同样可以使用。"], 1.3),
            (outro, 0, 0, ["以上是电商运营助手的完整演示，谢谢观看。"]),
        ]

    # 配音
    items, plan = [], []
    pieces = [pc if len(pc) == 5 else (*pc, 1.0) for pc in pieces]
    tag = "m" if medium else "s" if short else ""
    for i, (_, _, _, sents, _) in enumerate(pieces):
        lines = []
        for j, sent in enumerate(sents):
            sub, say = sent if isinstance(sent, tuple) else (sent, sent)
            w = WORK / "tts" / f"{tag}{i:02d}_{j}.wav"
            w.parent.mkdir(parents=True, exist_ok=True)
            items.append((say, w))
            lines.append((sub, w))
        plan.append(lines)
    tts_all(items, rate=1 if medium else 0)

    ff_exe = ffmpeg()
    parts = []
    for i, ((src, a, b, _, speed), lines) in enumerate(zip(pieces, plan)):
        gap = 0.3
        subs, t = [], 0.4
        for k, (sub, w) in enumerate(lines):
            d = wav_len(w)
            png = WORK / "subs" / f"{tag}{i:02d}_{k}.png"
            png.parent.mkdir(parents=True, exist_ok=True)
            subprocess.run([PY, str(BASE / "video" / "web_pages.py"), "sub", str(png), sub], check=True)
            subs.append((png, t, t + d, w))
            t += d + gap
        audio_len = t
        if medium and isinstance(src, str):  # 3 分钟版：画面比配音长时自动加速（最多 2 倍），让画面跟着解说走
            speed = min(2.0, max(speed, (b - a) / (audio_len + 0.6)))
        vid_len = (b - a) / speed if isinstance(src, str) else 0
        dur = max(vid_len, audio_len + 0.6)
        cmd = [ff_exe, "-y", "-loglevel", "error"]
        if isinstance(src, str):
            cmd += ["-ss", f"{a:.2f}", "-to", f"{b:.2f}", "-i", str(REC / (f"{src}.mp4" if src == "excel" else f"{src}.webm"))]
        else:
            cmd += ["-loop", "1", "-t", f"{dur:.2f}", "-i", str(src)]
        for png, *_ in subs:
            cmd += ["-i", str(png)]
        for *_, w in subs:
            cmd += ["-i", str(w)]
        n = len(subs)
        fl = [f"[0:v]setpts=(PTS-STARTPTS)/{speed},fps=30,scale=1440:900:out_range=tv,format=yuv420p,setsar=1,tpad=stop_mode=clone:stop_duration={dur:.2f},trim=0:{dur:.2f}[v0]"]
        for k, (_, s0, s1, _) in enumerate(subs):
            fl.append(f"[v{k}][{k + 1}:v]overlay=0:770:enable='between(t,{s0:.2f},{s1:.2f})'[v{k + 1}]")
        for k, (_, s0, _, _) in enumerate(subs):
            ms = int(s0 * 1000)
            fl.append(f"[{n + k + 1}:a]aresample=48000,adelay={ms}|{ms}[a{k}]")
        fl.append("".join(f"[a{k}]" for k in range(n)) + f"amix=inputs={n}:normalize=0,apad,atrim=0:{dur:.2f}[aout]")
        part = WORK / f"part_{tag}{i:02d}.mp4"
        cmd += ["-filter_complex", ";".join(fl), "-map", f"[v{n}]", "-map", "[aout]", "-c:v", "libx264", "-preset", "medium",
                "-crf", "20", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2", str(part)]
        subprocess.run(cmd, check=True)
        parts.append(part)
        print(f"第 {i + 1} 段：{dur:.1f} 秒")
    out = OUT_MEDIUM if medium else OUT_SHORT if short else OUT
    lst = WORK / f"parts{tag}.txt"
    lst.write_text("".join(f"file '{p.as_posix()}'\n" for p in parts), encoding="utf-8")
    subprocess.run([ff_exe, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy",
                    "-movflags", "+faststart", str(out)], check=True)
    print("完成：", out, f"{sum(_dur(p) for p in parts):.0f} 秒")


def dub(voice: str, delay: float):
    """用真人配音替换 3 分钟版的配音（画面和字幕不变）。delay：配音整体推后的秒数，用来对齐画面。
    python video/make_web_demo.py --dub 配音.m4a 1.3"""
    tts = WORK / "演示_3分钟_语音合成配音.mp4"
    if not tts.exists():
        OUT_MEDIUM.replace(tts)  # 保留合成配音的版本
    ms = int(delay * 1000)
    subprocess.run([ffmpeg(), "-y", "-loglevel", "error", "-i", str(tts), "-i", voice,
                    "-filter_complex", f"[0:v]tpad=stop_mode=clone:stop_duration=1[v];"
                    f"[1:a]aresample=48000,highpass=f=80,afftdn=nf=-25,adelay={ms}|{ms},loudnorm=I=-16:TP=-1.5,aresample=48000[a]",
                    "-map", "[v]", "-map", "[a]", "-shortest", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "160k", "-ac", "2", "-movflags", "+faststart", str(OUT_MEDIUM)], check=True)
    print("完成：", OUT_MEDIUM, f"{_dur(OUT_MEDIUM):.1f} 秒")


if __name__ == "__main__":
    if "--dub" in sys.argv:
        i = sys.argv.index("--dub")
        dub(sys.argv[i + 1], float(sys.argv[i + 2]))
        sys.exit()
    WORK.mkdir(parents=True, exist_ok=True)
    if "--excel-only" in sys.argv:
        record_excel()
    elif "--compose-only" not in sys.argv:
        record()
    compose(short="--short" in sys.argv, medium="--medium" in sys.argv)
