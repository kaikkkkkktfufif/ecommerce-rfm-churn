# 项目现场演示：在真实的 PowerShell 窗口里依次运行全部代码和应用场景。
# 用法（在仓库根目录）：powershell -ExecutionPolicy Bypass -File demo\run_demo.ps1
# 可选参数 -Python 指定 Python 路径（默认用 conda 环境 ds）；-Pause 每步之间停几秒。
param(
    [string]$Python = "$env:USERPROFILE\anaconda3\envs\ds\python.exe",
    [int]$Pause = 4
)

$Host.UI.RawUI.WindowTitle = "ECOMMERCE-DEMO"
# 窗口放大一些，宽表格不折行（经典控制台有效；Windows Terminal 里忽略）
try {
    $ui = $Host.UI.RawUI
    $w = [Math]::Min(165, $ui.MaxPhysicalWindowSize.Width)
    $h = [Math]::Min(46, $ui.MaxPhysicalWindowSize.Height)
    $ui.BufferSize = New-Object Management.Automation.Host.Size($w, 3000)
    $ui.WindowSize = New-Object Management.Automation.Host.Size($w, $h)
} catch {}
Start-Sleep -Seconds 5   # 给录屏程序留出启动时间
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$env:PYTHONIOENCODING = "utf-8"
Set-Location (Split-Path $PSScriptRoot -Parent)

function Show-Step($title, $note) {
    Write-Host ""
    Write-Host ("=" * 70) -ForegroundColor DarkCyan
    Write-Host "  $title" -ForegroundColor Cyan
    Write-Host "  $note" -ForegroundColor Gray
    Write-Host ("=" * 70) -ForegroundColor DarkCyan
    Start-Sleep -Seconds 2
}

function Run($cmdline) {
    Write-Host ""
    Write-Host "PS $((Get-Location).Path)> " -NoNewline -ForegroundColor Green
    Write-Host "python $cmdline" -ForegroundColor Yellow
    Start-Sleep -Milliseconds 800
    $parts = $cmdline -split " "
    & $Python -W ignore @parts
    Start-Sleep -Seconds $Pause
}

Clear-Host
Write-Host ""
Write-Host "  电商用户分群与流失预测 —— 代码运行与应用场景演示" -ForegroundColor White
Write-Host "  数据科学导论 · 罗祺骞  游泓柯" -ForegroundColor Gray
Write-Host "  电脑：$env:COMPUTERNAME    时间：$(Get-Date -Format 'yyyy-MM-dd HH:mm')" -ForegroundColor DarkGray
Start-Sleep -Seconds 4

Show-Step "第一步  数据清洗" "读入英国 UCI 和巴西 Olist 两份数据，去空值、退货、重复和被取消的原订单"
Run "src/01_clean.py"

Show-Step "第二步  RFM + K-Means 客户分群" "自动选 K，输出各客群画像和英德法澳四国对比"
Run "src/02_rfm_kmeans.py"

Show-Step "第二步补充  和 GitHub 基线项目对比" "按基线方法重跑一遍，和我们的方法比较分群效果"
Run "src/02b_baseline_compare.py"

Show-Step "第三步  巴西 Olist 分群 + 英国 vs 巴西对比" "同样方法分群，比较两个平台的复购率、客单价"
Run "src/03_olist.py"

Show-Step "第四步  流失预测模型" "随机森林 + XGBoost，RFM 之外加 7 个新特征"
Run "src/04_churn.py"

Show-Step "第五步  时间序列与备货预警" "季节分解、节日效应、Holt-Winters 与 ARIMA 预测、预警回测"
Run "src/05_timeseries.py"

Show-Step "应用演示  电商运营助手" "场景 1 查客户 / 场景 2 出挽回名单 / 场景 3 备货预警"
Run "demo/app_demo.py"

Show-Step "应用演示  输入客户编号直接查询" "现场查询客户 12346 和 17850"
Run "demo/app_demo.py 12346 17850"

Show-Step "最后  核对报告里的数字" "检查报告中的关键数字是否都和代码输出一致"
Run "src/check_report.py"

Write-Host ""
Write-Host "  演示结束，谢谢！" -ForegroundColor White
Start-Sleep -Seconds 4
