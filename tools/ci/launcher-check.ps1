# Desktop smoke test. Run only against our freshly unpacked Windows artifact.
param([string]$Directory = (Join-Path $env:RUNNER_TEMP '闪闪小站 Windows\Shimmer-Windows-x64'))
$ErrorActionPreference = 'Stop'
$Directory = (Resolve-Path -LiteralPath $Directory).Path
$env:SHIMMER_LIBRARY_PROFILE = 'cinema-test-' + [Guid]::NewGuid().ToString('N').Substring(0,16)
$env:LOCALAPPDATA = Join-Path $env:RUNNER_TEMP "窗口测试 $env:SHIMMER_LIBRARY_PROFILE"
$env:SHIMMER_PREVIEW_PORT = '4298'
$null = New-Item -ItemType Directory -Path $env:LOCALAPPDATA
$profileDirectory = Join-Path $env:LOCALAPPDATA "ShimmerWeb\$env:SHIMMER_LIBRARY_PROFILE"
$probe = Join-Path $Directory 'LauncherCheck.exe'
if (Test-Path -LiteralPath $probe) { throw 'Unexpected file in unpacked application' }
$compiler = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$manifest = Join-Path $PSScriptRoot '..\windows\Launcher.manifest'
$child = $null
try {
    & $compiler /nologo /codepage:65001 /target:exe /platform:x64 /optimize+ /warnaserror+ `
        /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Core.dll `
        "/win32icon:$Directory\runtime\Shimmer.ico" "/win32manifest:$manifest" "/out:$probe" "$PSScriptRoot\LauncherCheck.cs"
    if ($LASTEXITCODE -ne 0) { throw 'Could not compile the Windows UI check' }
    $launch = [Diagnostics.ProcessStartInfo]::new($probe)
    $launch.UseShellExecute = $false
    $launch.WorkingDirectory = $Directory
    $child = [Diagnostics.Process]::Start($launch)
    if (-not $child.WaitForExit(175000)) {
        $child.Kill()
        $null = $child.WaitForExit(5000)
        throw 'Windows UI check timed out'
    }
    if ($child.ExitCode -ne 0) { throw 'Windows UI check failed' }
    $database = Join-Path $profileDirectory 'server\cinema.mv.db'
    $exclusive = [IO.File]::Open($database, 'Open', 'ReadWrite', 'None')
    $exclusive.Dispose()
    Write-Output 'PASS Windows control panel, masked accounts, reuse, clean exit and database unlock'
} finally {
    if ($null -eq $child -or $child.HasExited) {
        if (Test-Path -LiteralPath $probe) { Remove-Item -LiteralPath $probe -Force }
        Remove-Item -LiteralPath $env:LOCALAPPDATA -Recurse -Force
    }
}
