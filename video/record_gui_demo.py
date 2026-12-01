"""在本机真实录屏：打开“电商运营助手”图形界面，自动演示四个功能，只录这个窗口，最后配上中文讲解。

流程：
1. 算出每一步的讲解词（数字来自真实数据），用 Windows 中文语音（Huihui）生成配音，得到每步时长
2. 打开 demo/assistant_gui.py --auto：程序自己切页面、输入客户编号、点按钮（真实运行）
3. 用 Windows 的 PrintWindow 接口逐帧抓取这个窗口自己的画面（只录演示窗口，
   即使被其他窗口挡住也不会录进别的内容），送给 ffmpeg 编码
4. 把配音按时间对齐，合成到录屏里
输出：video/电商运营助手_演示录屏.mp4
运行：python video/record_gui_demo.py（需要 ffmpeg：环境变量 FFMPEG 或 pip install imageio-ffmpeg）
"""

import ctypes
import ctypes.wintypes as wt
import importlib.util
import json
import os
import subprocess
import sys
import time
import wave
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
WORK = BASE / "video" / "_build_gui"
RAW = WORK / "screen.mp4"
OUT = BASE / "video" / "电商运营助手_演示录屏.mp4"
TITLE = "ECOMMERCE-DEMO"
FPS = 12

user32, gdi32 = ctypes.windll.user32, ctypes.windll.gdi32
# 64 位 Windows 上句柄是 64 位，必须声明类型，否则会被截断成 32 位导致抓图失败
user32.FindWindowW.restype = wt.HWND
user32.FindWindowW.argtypes = [wt.LPCWSTR, wt.LPCWSTR]
user32.GetClientRect.argtypes = [wt.HWND, ctypes.POINTER(wt.RECT)]
user32.GetDC.restype = wt.HDC
user32.GetDC.argtypes = [wt.HWND]
user32.ReleaseDC.argtypes = [wt.HWND, wt.HDC]
user32.PrintWindow.argtypes = [wt.HWND, wt.HDC, wt.UINT]
gdi32.CreateCompatibleDC.restype = wt.HDC
gdi32.CreateCompatibleDC.argtypes = [wt.HDC]
gdi32.CreateCompatibleBitmap.restype = wt.HBITMAP
gdi32.CreateCompatibleBitmap.argtypes = [wt.HDC, ctypes.c_int, ctypes.c_int]
gdi32.SelectObject.restype = wt.HGDIOBJ
gdi32.SelectObject.argtypes = [wt.HDC, wt.HGDIOBJ]
gdi32.PatBlt.argtypes = [wt.HDC, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, wt.DWORD]
gdi32.GetDIBits.argtypes = [wt.HDC, wt.HBITMAP, wt.UINT, wt.UINT, ctypes.c_void_p, ctypes.c_void_p, wt.UINT]
gdi32.DeleteObject.argtypes = [wt.HGDIOBJ]
gdi32.DeleteDC.argtypes = [wt.HDC]


class BITMAPINFOHEADER(ctypes.Structure):
    _fields_ = [("biSize", wt.DWORD), ("biWidth", wt.LONG), ("biHeight", wt.LONG), ("biPlanes", wt.WORD),
                ("biBitCount", wt.WORD), ("biCompression", wt.DWORD), ("biSizeImage", wt.DWORD),
                ("biXPelsPerMeter", wt.LONG), ("biYPelsPerMeter", wt.LONG), ("biClrUsed", wt.DWORD),
                ("biClrImportant", wt.DWORD)]


class WindowGrabber:
    """用 PrintWindow 抓取指定窗口的客户区画面（BGRA 原始字节）。"""

    def __init__(self, hwnd: int):
        self.hwnd = hwnd
        r = wt.RECT()
        user32.GetClientRect(hwnd, ctypes.byref(r))
        self.w, self.h = r.right - r.left, r.bottom - r.top
        self.hdc_win = user32.GetDC(hwnd)
        self.hdc = gdi32.CreateCompatibleDC(self.hdc_win)
        self.bmp = gdi32.CreateCompatibleBitmap(self.hdc_win, self.w, self.h)
        gdi32.SelectObject(self.hdc, self.bmp)
        self.bmi = BITMAPINFOHEADER(ctypes.sizeof(BITMAPINFOHEADER), self.w, -self.h, 1, 32, 0, 0, 0, 0, 0, 0)
        self.buf = ctypes.create_string_buffer(self.w * self.h * 4)

    def grab(self) -> bytes:
        gdi32.PatBlt(self.hdc, 0, 0, self.w, self.h, 0x00FF0062)  # 先涂白，避免残留上一帧
        user32.PrintWindow(self.hwnd, self.hdc, 3)  # PW_CLIENTONLY | PW_RENDERFULLCONTENT
        gdi32.GetDIBits(self.hdc, self.bmp, 0, self.h, self.buf, ctypes.byref(self.bmi), 0)
        return self.buf.raw

    def close(self):
        gdi32.DeleteObject(self.bmp)
        gdi32.DeleteDC(self.hdc)
        user32.ReleaseDC(self.hwnd, self.hdc_win)


def tts(text: str, wav: Path) -> float:
    txt = wav.with_suffix(".txt")
    txt.write_text(text, encoding="utf-8")
    ps = ("Add-Type -AssemblyName System.Speech;$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;"
          "$s.SelectVoice('Microsoft Huihui Desktop');"
          f"$s.SetOutputToWaveFile('{wav}');$s.Speak([IO.File]::ReadAllText('{txt}',[Text.Encoding]::UTF8));$s.Dispose()")
    shell = os.path.join(os.environ.get("SystemRoot", "C:\\Windows"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    subprocess.run([shell, "-NoProfile", "-Command", ps], check=True)
    with wave.open(str(wav)) as w:
        return w.getnframes() / w.getframerate()


def action_ms(do: list) -> int:
    """和 assistant_gui.run_auto 里的动作耗时一致。"""
    t = 0
    for kind, arg in do:
        t += 600 if kind == "tab" else (200 + 180 * len(arg) + 300 if kind == "type" else 900)
    return t


def main() -> None:
    user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))  # 和演示窗口一样：每显示器 DPI 感知 v2
    WORK.mkdir(parents=True, exist_ok=True)
    for f in WORK.glob("*"):
        f.unlink()
    ff = os.environ.get("FFMPEG")
    if not ff:
        import imageio_ffmpeg
        ff = imageio_ffmpeg.get_ffmpeg_exe()

    # 1. 讲解词 + 配音
    spec = importlib.util.spec_from_file_location("assistant_gui", BASE / "demo" / "assistant_gui.py")
    gui = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gui)
    steps = gui.script(gui.Data())
    wavs, durations = [], []
    for i, st in enumerate(steps):
        wav = WORK / f"a{i:02d}.wav"
        sec = tts(st["say"], wav)
        durations.append(max(sec + 1.2, action_ms(st["do"]) / 1000 + 2.5))
        wavs.append(wav)
        print(f"第 {i + 1} 步：{durations[-1]:.1f} 秒")

    # 2. 打开真实的图形界面（自动演示模式）
    cfg = {"durations": durations, "ready": str(WORK / "ready.flag"), "go": str(WORK / "go.flag")}
    (WORK / "cfg.json").write_text(json.dumps(cfg), encoding="utf-8")
    app = subprocess.Popen([sys.executable, "-W", "ignore", str(BASE / "demo" / "assistant_gui.py"),
                            "--auto", str(WORK / "cfg.json")], cwd=BASE)
    while not Path(cfg["ready"]).exists():
        if app.poll() is not None:
            raise SystemExit("图形界面启动失败")
        time.sleep(0.2)
    time.sleep(2.0)
    hwnd = user32.FindWindowW(None, TITLE)
    if not hwnd:
        raise SystemExit("找不到演示窗口")
    g = WindowGrabber(hwnd)
    print(f"录制窗口：{g.w}×{g.h}")

    # 3. 逐帧抓窗口 → ffmpeg
    enc = subprocess.Popen([ff, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra",
                            "-s", f"{g.w}x{g.h}", "-r", str(FPS), "-i", "-",
                            "-vf", "crop=floor(iw/2)*2:floor(ih/2)*2", "-c:v", "libx264", "-preset", "veryfast",
                            "-crf", "20", "-pix_fmt", "yuv420p", str(RAW)], stdin=subprocess.PIPE)
    t0 = time.time()
    written, go_at = 0, None
    frame = g.grab()
    while app.poll() is None:
        el = time.time() - t0
        if go_at is None and el >= 1.0:
            Path(cfg["go"]).write_text("go", encoding="utf-8")
            go_at = el
        frame = g.grab()
        while written <= el * FPS:  # 按真实时间补帧，保证视频时长和实际一致
            enc.stdin.write(frame)
            written += 1
        time.sleep(max(0.0, (written / FPS) - (time.time() - t0)))
    enc.stdin.close()
    enc.wait()
    g.close()
    lead = go_at or 1.0

    # 4. 配音按步骤对齐
    with wave.open(str(wavs[0])) as w0:
        prm = w0.getparams()
    audio = WORK / "voice.wav"
    with wave.open(str(audio), "wb") as wo:
        wo.setparams(prm)
        silence = lambda sec: b"\x00" * int(sec * prm.framerate) * prm.sampwidth * prm.nchannels
        wo.writeframes(silence(lead))
        for wav, dur in zip(wavs, durations):
            with wave.open(str(wav)) as wi:
                n = wi.getnframes()
                wo.writeframes(wi.readframes(n))
            wo.writeframes(silence(max(dur - n / prm.framerate, 0)))
    subprocess.run([ff, "-y", "-loglevel", "error", "-i", str(RAW), "-i", str(audio), "-c:v", "copy",
                    "-c:a", "aac", "-b:a", "128k", "-shortest", str(OUT)], check=True)
    print(f"已生成：{OUT}（{written / FPS / 60:.1f} 分钟，{OUT.stat().st_size / 1e6:.1f} MB）")


if __name__ == "__main__":
    main()
