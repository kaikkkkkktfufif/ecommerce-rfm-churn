"""在本机真实录屏：打开一个 PowerShell 窗口运行 demo/run_demo.ps1，同时用 ffmpeg 只录这个窗口。

输出：video/代码运行与应用演示_录屏.mp4
运行：python video/record_demo.py
需要：ffmpeg（环境变量 FFMPEG 或 pip install imageio-ffmpeg）。录屏期间不要遮挡、最小化或移动演示窗口。
"""

import os
import subprocess
import sys
import time
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
OUT = BASE / "video" / "代码运行与应用演示_录屏.mp4"
TITLE = "ECOMMERCE-DEMO"


def main() -> None:
    ff = os.environ.get("FFMPEG")
    if not ff:
        import imageio_ffmpeg
        ff = imageio_ffmpeg.get_ffmpeg_exe()
    root = os.environ.get("SystemRoot", "C:\\Windows")
    powershell = os.path.join(root, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    conhost = os.path.join(root, "System32", "conhost.exe")

    # 1. 打开真实的控制台窗口运行演示（用经典控制台，窗口标题固定，方便只录这个窗口）
    demo = subprocess.Popen([conhost, powershell, "-NoProfile", "-ExecutionPolicy", "Bypass",
                             "-File", str(BASE / "demo" / "run_demo.ps1")], cwd=BASE)
    time.sleep(3)
    # 2. 只录标题为 ECOMMERCE-DEMO 的窗口
    rec = subprocess.Popen([ff, "-y", "-loglevel", "error", "-f", "gdigrab", "-framerate", "15", "-draw_mouse", "0",
                            "-i", f"title={TITLE}", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2",
                            "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", str(OUT)],
                           stdin=subprocess.PIPE)
    t0 = time.time()
    demo.wait()
    time.sleep(1)
    rec.communicate(b"q")
    print(f"录屏结束：{OUT}（{(time.time() - t0) / 60:.1f} 分钟，{OUT.stat().st_size / 1e6:.1f} MB）")


if __name__ == "__main__":
    sys.exit(main())
