param(
    [ValidateSet('Lite', 'Full')][string]$Quality = 'Lite',
    [switch]$Tour,
    [switch]$Tank,
    [switch]$Warrior,
    [switch]$CheckOnly
)
$ErrorActionPreference = 'Stop'
$demoRoot = $PSScriptRoot
$godotPath = $env:GODOT4
if (-not $godotPath) {
    $installed = Get-Command godot, godot4 -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($installed) { $godotPath = $installed.Source }
}
if (-not $godotPath) {
    $packageRoot = Join-Path $env:USERPROFILE 'AppData\Local\Microsoft\WinGet\Packages'
    $installed = Get-ChildItem -LiteralPath $packageRoot -Filter 'GodotEngine.GodotEngine*' -Directory -ErrorAction SilentlyContinue |
        Get-ChildItem -Filter '*win64_console.exe' -File -Recurse | Select-Object -First 1
    if ($installed) { $godotPath = $installed.FullName }
}
if (-not $godotPath -or -not (Test-Path -LiteralPath $godotPath)) {
    Write-Host 'Godot 4.7 or newer was not found. Install Godot, or set GODOT4 to the engine executable.'
    Read-Host 'Press Enter to close'
    exit 1
}
if ($CheckOnly) {
    Write-Host "Engine: $godotPath"
    Write-Host "Project: $demoRoot"
    exit 0
}
New-Item -ItemType Directory -Path (Join-Path $demoRoot 'qa') -Force | Out-Null
Write-Host 'Preparing 3D models and materials. The first launch takes longer; please wait...'
$importLog = Join-Path $demoRoot 'qa\launch-import.log'
& $godotPath --headless --editor --path $demoRoot --import --log-file $importLog *> (Join-Path $demoRoot 'qa\launch-import-console.log')
if ($LASTEXITCODE -ne 0 -or (Select-String -LiteralPath $importLog -Pattern 'SCRIPT ERROR:|Parse Error:|Failed loading resource:' -Quiet)) {
    Write-Host "Import failed. See $importLog"
    Read-Host 'Press Enter to close'
    exit 1
}
$renderer = if ($Quality -eq 'Full') { 'forward_plus' } else { 'gl_compatibility' }
$launchArgs = @('--path', $demoRoot, '--rendering-method', $renderer, '--resolution', '1280x720', '--position', '80,80')
if ($Tank -or $Warrior) { $launchArgs += 'res://tank-showcase.tscn' }
$demoUserArgs = @()
if ($Tour) { $demoUserArgs += '--tour' }
if ($Warrior) { $demoUserArgs += '--warrior' }
if ($demoUserArgs.Count -gt 0) { $launchArgs += '--'; $launchArgs += $demoUserArgs }
Write-Host "Opening $Quality demo. Esc closes it."
& $godotPath @launchArgs
