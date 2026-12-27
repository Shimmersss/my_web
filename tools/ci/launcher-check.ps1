# Desktop smoke test. Run only against our freshly unpacked Windows artifact.
param([string]$Directory = (Join-Path $env:RUNNER_TEMP '闪闪小站 Windows\Shimmer-Windows-x64'))
$ErrorActionPreference = 'Stop'
$Directory = (Resolve-Path -LiteralPath $Directory).Path
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PreviewCapture {
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr window, IntPtr device, uint flags);
}
'@

function Wait-ForPreviewCondition([scriptblock]$Condition, [string]$Message, [int]$Seconds = 30) {
    $limit = [DateTime]::UtcNow.AddSeconds($Seconds)
    do {
        if (& $Condition) { return }
        Start-Sleep -Milliseconds 250
    } until ([DateTime]::UtcNow -gt $limit)
    throw $Message
}

function Find-PreviewElement($Window, [string]$Name) {
    $condition = [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::NameProperty, $Name)
    return $Window.FindFirst([Windows.Automation.TreeScope]::Descendants, $condition)
}

function Find-AccountWindow($Window, $ProcessId) {
    # UI Automation can expose an owned modal as either a child or a top-level window.
    $dialog = Find-PreviewElement $Window '本机账号'
    if ($null -ne $dialog) { return $dialog }
    $name = [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::NameProperty, '本机账号')
    $owner = [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ProcessIdProperty, $ProcessId)
    $match = [Windows.Automation.AndCondition]::new($name, $owner)
    return [Windows.Automation.AutomationElement]::RootElement.FindFirst([Windows.Automation.TreeScope]::Children, $match)
}

$env:SHIMMER_LIBRARY_PROFILE = 'cinema-test-' + [Guid]::NewGuid().ToString('N').Substring(0,16)
$env:LOCALAPPDATA = Join-Path $env:RUNNER_TEMP "窗口测试 $env:SHIMMER_LIBRARY_PROFILE"
$env:SHIMMER_PREVIEW_PORT = '4298'
$null = New-Item -ItemType Directory -Path $env:LOCALAPPDATA
$profileDirectory = Join-Path $env:LOCALAPPDATA "ShimmerWeb\$env:SHIMMER_LIBRARY_PROFILE"
$address = "http://127.0.0.1:$env:SHIMMER_PREVIEW_PORT/"
$binary = Join-Path $Directory 'Shimmer.exe'
$launch = [Diagnostics.ProcessStartInfo]::new($binary, '--no-open')
$launch.UseShellExecute = $false
$launch.WorkingDirectory = $Directory
$child = [Diagnostics.Process]::Start($launch)
try {
    Wait-ForPreviewCondition {
        $child.Refresh()
        if ($child.HasExited) { throw 'The launcher exited before becoming ready' }
        $handle = $child.MainWindowHandle
        if ($handle -eq [IntPtr]::Zero) { return $false }
        $current = [Windows.Automation.AutomationElement]::FromHandle($handle)
        if (Find-PreviewElement $current '无法运行。请确认解压完整，或用 cinema.cmd 查看启动提示。') {
            throw 'The launcher reported a startup error'
        }
        try {
            $request = [Net.WebRequest]::Create($address)
            $request.Method = 'HEAD'
            $request.Proxy = $null
            $request.Timeout = 1500
            $result = $request.GetResponse()
            try { return $result.Headers['X-Shimmer-Profile'] -eq $env:SHIMMER_LIBRARY_PROFILE }
            finally { $result.Dispose() }
        } catch { return $false }
    } 'The desktop app did not start its own isolated library' 120
    Write-Output 'Windows launcher is serving the selected test library'
    $window = [Windows.Automation.AutomationElement]::FromHandle($child.MainWindowHandle)
    foreach ($name in @('月下收藏库','月下抽卡','月下占卜','放映馆','查看账号','资料目录','退出小站')) {
        Wait-ForPreviewCondition { (Find-PreviewElement $window $name).Current.IsEnabled } "Missing desktop control: $name"
    }
    # Capture the main screen only, before visiting the private account dialog.
    $size = $window.Current.BoundingRectangle.Size
    $image = [Drawing.Bitmap]::new([int]$size.Width, [int]$size.Height)
    $surface = [Drawing.Graphics]::FromImage($image)
    $device = $surface.GetHdc()
    try { $drawn = [PreviewCapture]::PrintWindow($child.MainWindowHandle, $device, 2) }
    finally { $surface.ReleaseHdc($device); $surface.Dispose() }
    if ($drawn) { $image.Save((Join-Path $env:RUNNER_TEMP 'Shimmer-Window.png'), [Drawing.Imaging.ImageFormat]::Png) }
    $image.Dispose()

    $view = Find-PreviewElement $window '查看账号'
    $view.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
    Wait-ForPreviewCondition { $null -ne (Find-AccountWindow $window $child.Id) } 'Account window was not displayed'
    $dialog = Find-AccountWindow $window $child.Id
    try {
        foreach ($name in @('普通用户口令','管理员口令')) {
            Wait-ForPreviewCondition { (Find-PreviewElement $dialog $name).Current.IsPassword } 'Password should be masked'
        }
    } finally {
        $dialog.GetCurrentPattern([Windows.Automation.WindowPattern]::Pattern).Close()
    }
    Wait-ForPreviewCondition { $window.Current.IsEnabled } 'Account window did not close'

    $second = [Diagnostics.Process]::Start($launch)
    if (-not $second.WaitForExit(20000) -or $second.ExitCode -ne 0 -or $child.HasExited) {
        throw 'Duplicate launch did not reuse the original service'
    }
    (Find-PreviewElement $window '退出小站').GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
    if (-not $child.WaitForExit(45000) -or $child.ExitCode -ne 0) { throw 'Desktop app did not close' }
    $database = Join-Path $profileDirectory 'server\cinema.mv.db'
    $exclusive = [IO.File]::Open($database, 'Open', 'ReadWrite', 'None')
    $exclusive.Dispose()
    Write-Output 'PASS Windows control panel, masked accounts, reuse, clean exit and database unlock'
} finally {
    if (-not $child.HasExited) {
        $null = $child.CloseMainWindow()
        $null = $child.WaitForExit(45000)
    }
    if ($child.HasExited) { Remove-Item -LiteralPath $env:LOCALAPPDATA -Recurse -Force }
}
