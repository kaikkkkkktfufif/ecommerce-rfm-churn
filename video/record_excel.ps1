# 在本机用真正的 Excel 打开网页版导出的报表，逐页展示并录屏。
# 只截 Excel 窗口本身（PrintWindow），即使窗口被别的程序挡住也不会录到其他内容；不录鼠标、不录任务栏。
# 由 video/make_web_demo.py 调用：powershell -File video/record_excel.ps1 <xlsx> <输出mp4> <marks.json> <ffmpeg>
param([string]$Xlsx, [string]$Out, [string]$Marks, [string]$Ffmpeg)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing @"
using System; using System.Drawing; using System.Runtime.InteropServices;
public class W {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
  public static Bitmap Grab(IntPtr h) {
    RECT r; GetWindowRect(h, out r);
    var bmp = new Bitmap(r.R - r.L, r.B - r.T);
    using (var g = Graphics.FromImage(bmp)) { var dc = g.GetHdc(); PrintWindow(h, dc, 2); g.ReleaseHdc(dc); }
    return bmp;
  }
}
"@
[W]::SetProcessDPIAware() | Out-Null

$frames = Join-Path ([IO.Path]::GetDirectoryName($Out)) "excel_frames"
if (Test-Path $frames) { Remove-Item -Recurse -Force $frames }
New-Item -ItemType Directory $frames | Out-Null

$xl = New-Object -ComObject Excel.Application
$xl.DisplayAlerts = $false
$wb = $xl.Workbooks.Open($Xlsx, 0, $true)   # 只读打开，不改动文件
$xl.Visible = $true
$xl.WindowState = -4137                      # 最大化
[W]::ShowWindow([IntPtr]$xl.Hwnd, 3) | Out-Null
$wb.Worksheets.Item(1).Rows(3).Hidden = $true   # 只在画面上隐藏“数据文件”这一行（本机路径），不保存
Start-Sleep -Milliseconds 1500

$script:list = New-Object System.Collections.Generic.List[string]
$script:n = 0
$t0 = Get-Date
$m = [ordered]@{}
function Mark($k) { $script:m[$k] = [math]::Round(((Get-Date) - $script:t0).TotalSeconds, 2) }
function Shot {
    $b = [W]::Grab([IntPtr]$xl.Hwnd)
    $f = Join-Path $frames ("{0:D5}.jpg" -f $script:n)
    $b.Save($f, [System.Drawing.Imaging.ImageFormat]::Jpeg); $b.Dispose()
    $script:list.Add("$([math]::Round(((Get-Date) - $script:t0).TotalSeconds, 3))|$f")
    $script:n++
}
function Hold($ms) { $end = (Get-Date).AddMilliseconds($ms); do { Shot } while ((Get-Date) -lt $end) }

$k = 0
foreach ($ws in $wb.Worksheets) {
    $k++
    $ws.Activate()
    $xl.ActiveWindow.Zoom = 115
    $xl.ActiveWindow.ScrollRow = 1
    $xl.ActiveWindow.ScrollColumn = 1
    $ws.Range("A2").Select() | Out-Null
    Mark "s$k"
    if ($k -eq 3 -or $k -eq 4) {   # 挽回名单、客户明细：往下翻一翻
        Hold 2500
        for ($i = 0; $i -lt 6; $i++) { $xl.ActiveWindow.SmallScroll(4) | Out-Null; Hold 350 }
        Hold 1200
        $xl.ActiveWindow.ScrollRow = 1
        Hold 800
    } else {
        Hold 4000
    }
}
Mark "end"
Shot
$wb.Close($false)
$xl.Quit()
[System.Runtime.InteropServices.Marshal]::ReleaseComObject($xl) | Out-Null

# 按每帧的真实时间写成 ffmpeg concat 列表，再合成 30fps 视频
$sb = New-Object System.Text.StringBuilder
for ($i = 0; $i -lt $list.Count; $i++) {
    $t, $f = $list[$i].Split("|")
    $d = if ($i + 1 -lt $list.Count) { [double]$list[$i + 1].Split("|")[0] - [double]$t } else { 0.5 }
    [void]$sb.Append("file '$($f.Replace('\','/'))'`nduration $([math]::Round($d, 3))`n")
}
[void]$sb.Append("file '$($list[$list.Count - 1].Split('|')[1].Replace('\','/'))'`n")
$cl = Join-Path $frames "list.txt"
[IO.File]::WriteAllText($cl, $sb.ToString())
# 时间点以第一帧为 0 秒
$first = [double]$list[0].Split("|")[0]
foreach ($key in @($m.Keys)) { $m[$key] = [math]::Round([math]::Max(0.0, [double]$m[$key] - $first), 2) }
& $Ffmpeg -y -loglevel error -f concat -safe 0 -i $cl -vf "scale=1440:900:force_original_aspect_ratio=decrease,pad=1440:900:(ow-iw)/2:(oh-ih)/2:color=0x0A0910,fps=30,scale=out_range=tv,format=yuv420p" -c:v libx264 -crf 18 -pix_fmt yuv420p $Out
($m | ConvertTo-Json) | Out-File -Encoding utf8 $Marks
"frames: $($list.Count)"
$m | ConvertTo-Json
