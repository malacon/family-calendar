# Run after build:test, build:windows and scripts/build-installer.ps1 -Trial.
# Install, update and remove the trial under its own name. The trial program
# keeps its household and simulated Windows settings in a temporary folder.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$setup = Join-Path $root '.test-build\FamilyCalendarTrialSetup.exe'
$app = Join-Path $env:LOCALAPPDATA 'Programs\Family Calendar Trial'
$exe = Join-Path $app 'Family Calendar.exe'
$links = foreach ($name in 'DesktopDirectory','Programs') { Join-Path ([Environment]::GetFolderPath($name)) 'Family Calendar Trial.lnk' }
$scratch = Join-Path ([IO.Path]::GetTempPath()) ('family-calendar-installer-' + [Guid]::NewGuid().ToString('N'))
$original = $env:FAMILY_CALENDAR_TEST_DATA
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
function Assert($ok, $message) { if (-not $ok) { throw $message } }
function Invoke-Setup($program, [string[]]$options) {
    $process = Start-Process -FilePath $program -ArgumentList (@('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART') + $options) -PassThru
    Assert $process.WaitForExit(60000) 'Setup did not finish.'
    Assert ($process.ExitCode -eq 0) "Setup ended with code $($process.ExitCode)."
}
function Get-Simulated { Get-Content -Raw -LiteralPath (Join-Path $scratch 'test-windows.json') | ConvertFrom-Json }
function Get-Startup { (Get-ItemProperty -LiteralPath $run).'Family Calendar' }

Assert (-not (Test-Path -LiteralPath $app)) "Remove the earlier trial in $app first."
$startup = Get-Startup
try {
    [void][IO.Directory]::CreateDirectory($scratch)
    $env:FAMILY_CALENDAR_TEST_DATA = $scratch
    Invoke-Setup $setup @('/TASKS=dedicated')
    foreach ($file in (& "$root\scripts\release-files.ps1")) {
        Assert (Test-Path -LiteralPath (Join-Path $app $file) -PathType Leaf) "Missing $file"
    }
    $shell = New-Object -ComObject WScript.Shell
    foreach ($link in $links) { Assert ($shell.CreateShortcut($link).TargetPath -eq $exe) "Unexpected shortcut $link" }
    Assert ((Get-Simulated).sleep -eq 0 -and (Get-Simulated).powerButton -eq 0 -and (Get-Simulated).launch -eq "`"$exe`"") 'The dedicated display is not set up.'
    Write-Output 'Installed as a dedicated display.'

    # The household turns the choice off. An update over the open app keeps that.
    $off = Start-Process -FilePath $exe -ArgumentList '--dedicated','off' -PassThru -Wait
    Assert ($off.ExitCode -eq 0 -and (Get-Simulated).sleep -eq 1800) 'Could not restore the settings.'
    $open = Start-Process -FilePath $exe -PassThru
    $clock = [Diagnostics.Stopwatch]::StartNew()
    while (-not (Test-Path -LiteralPath (Join-Path $scratch 'Data\demo.json'))) {
        Assert ($clock.Elapsed.TotalSeconds -lt 30) 'The installed app did not open.'
        Start-Sleep -Milliseconds 200
    }
    Invoke-Setup $setup @()
    Assert $open.HasExited 'The update left the old window open.'
    Assert ((Get-Simulated).sleep -eq 1800) 'The update changed a household choice.'
    Write-Output 'Updated an open display and kept its settings.'

    $on = Start-Process -FilePath $exe -ArgumentList '--dedicated','on' -PassThru -Wait
    Assert ($on.ExitCode -eq 0 -and (Get-Simulated).sleep -eq 0) 'Could not turn the display on again.'
    Invoke-Setup (Join-Path $app 'unins000.exe') @()
    $clock.Restart() # The uninstaller finishes from a temporary copy of itself.
    while ((Test-Path -LiteralPath $exe) -and $clock.Elapsed.TotalSeconds -lt 20) { Start-Sleep -Milliseconds 200 }
    Assert (-not (Test-Path -LiteralPath $exe)) 'The program was not removed.'
    foreach ($link in $links) { Assert (-not (Test-Path -LiteralPath $link)) "Left $link" }
    Assert ((Get-Simulated).sleep -eq 1800 -and (Get-Simulated).powerButton -eq 1 -and -not (Get-Simulated).launch) 'Uninstalling did not restore Windows.'
    Assert (Test-Path -LiteralPath (Join-Path $scratch 'Data\demo.json')) 'Uninstalling removed the household.'
    Assert ((Get-Startup) -eq $startup) 'The trial changed the real sign-in entry.'
    Write-Output 'Uninstalled, restored Windows and kept the household.'
} finally {
    $uninstall = Join-Path $app 'unins000.exe'
    if (Test-Path -LiteralPath $uninstall) { Start-Process -FilePath $uninstall -ArgumentList '/VERYSILENT','/SUPPRESSMSGBOXES' -Wait }
    $env:FAMILY_CALENDAR_TEST_DATA = $original
    if ([IO.Directory]::Exists($scratch)) { [IO.Directory]::Delete($scratch, $true) }
}
