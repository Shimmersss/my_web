# Run with PowerShell 7 after build-windows.cmd on a clean checkout.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$Destination = $env:RUNNER_TEMP
)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows -or -not $Destination) {
    throw 'Use PowerShell 7 on Windows with a separate destination directory.'
}
$Destination = (Resolve-Path -LiteralPath $Destination).Path
$folder = Join-Path $Destination 'Shimmer-Windows-x64'
$zip = "$folder.zip"
$unpacked = Join-Path $Destination '闪闪小站 Windows'
foreach ($entry in @($folder, $zip, $unpacked)) {
    if (Test-Path -LiteralPath $entry) { throw "Use a fresh folder, already present: $entry" }
}
node "$PSScriptRoot/../ci/package-preview.mjs" $folder
if ($LASTEXITCODE) { throw 'Package assembly failed' }
[IO.Compression.ZipFile]::CreateFromDirectory($folder, $zip, [IO.Compression.CompressionLevel]::Optimal, $true)
[IO.Compression.ZipFile]::ExtractToDirectory($zip, $unpacked)
node "$PSScriptRoot/../ci/package-preview.mjs" (Join-Path $unpacked 'Shimmer-Windows-x64') --verify
if ($LASTEXITCODE) { throw 'Package verification failed' }
Get-FileHash -Algorithm SHA256 -LiteralPath $zip | Format-List
