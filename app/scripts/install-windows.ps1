[CmdletBinding()]
param([switch]$TestInstall)
$ErrorActionPreference = 'Stop'

# Install per user. Do not touch Windows startup, power settings, the default
# browser or the app's saved household. A test install uses only app/.cache.
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'release\Family Calendar'
$programs = [System.Environment]::GetFolderPath('Programs')
$desktop = [System.Environment]::GetFolderPath('DesktopDirectory')
$base = Join-Path ([System.Environment]::GetFolderPath('LocalApplicationData')) 'Programs'
if ($TestInstall) {
    $test = Join-Path $root '.cache\install-check'
    $programs = Join-Path $test 'Start Menu'
    $desktop = Join-Path $test 'Desktop'
    $base = Join-Path $test 'Programs'
}
$dest = Join-Path $base 'Family Calendar'
$exe = Join-Path $dest 'Family Calendar.exe'
if (-not (Test-Path -LiteralPath "$source\Family Calendar.exe" -PathType Leaf)) {
    throw 'Run the Windows build before installing.'
}
$ownerFile = Join-Path $dest '.warm-modern-install'
$owner = 'Warm Modern Family Calendar'
$ours = (Test-Path -LiteralPath $ownerFile -PathType Leaf) -and [System.IO.File]::ReadAllText($ownerFile) -eq $owner
if ((Test-Path -LiteralPath $dest) -and -not $ours -and
    (Get-ChildItem -LiteralPath $dest -Force | Select-Object -First 1)) {
    throw "Another installation already exists in $dest. It was left untouched."
}
if (Get-Process -Name 'Family Calendar' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) {
    throw 'Close Family Calendar before updating it.'
}
[void](New-Item -ItemType Directory -Force $dest)
[System.IO.File]::WriteAllText($ownerFile, $owner)
$artifacts = @(Get-Item -LiteralPath "$source\Read me.txt", "$source\Notices\Preact.txt",
    "$source\Notices\Valibot.txt", "$source\Notices\WebView2-LICENSE.txt",
    "$source\Notices\WebView2-NOTICE.txt", "$source\Family Calendar.exe")
foreach ($item in $artifacts) {
    $relative = $item.FullName.Substring($source.Length + 1)
    $target = Join-Path $dest $relative
    [void](New-Item -ItemType Directory -Force (Split-Path -Parent $target))
    $temp = $target + '.' + [System.Guid]::NewGuid().ToString('N') + '.tmp'
    try {
        Copy-Item -LiteralPath $item.FullName -Destination $temp
        if ((Get-FileHash -LiteralPath $temp).Hash -ne (Get-FileHash -LiteralPath $item.FullName).Hash) {
            throw "Could not verify $relative."
        }
        # Put the executable in place last. An interrupted update leaves the
        # previous executable available instead of a partially copied program.
        if ([System.IO.File]::Exists($target)) {
            # Windows PowerShell otherwise converts $null to an empty filename.
            [System.IO.File]::Replace($temp, $target, [System.Management.Automation.Language.NullString]::Value)
        }
        else { [System.IO.File]::Move($temp, $target) }
    } finally {
        if ([System.IO.File]::Exists($temp)) { [System.IO.File]::Delete($temp) }
    }
}
$shell = New-Object -ComObject WScript.Shell
foreach ($folder in @($programs, $desktop)) {
    if ([string]::IsNullOrWhiteSpace($folder)) { continue }
    [void](New-Item -ItemType Directory -Force $folder)
    $link = Join-Path $folder 'Family Calendar.lnk'
    $shortcut = $shell.CreateShortcut($link)
    if ((Test-Path -LiteralPath $link) -and $shortcut.TargetPath -ne $exe) {
        Write-Warning "Kept the existing shortcut at $link"
        continue
    }
    $shortcut.TargetPath = $exe
    $shortcut.WorkingDirectory = $dest
    $shortcut.Description = 'Open the family calendar, lists, meals and photos'
    $shortcut.IconLocation = "$exe,0"
    $shortcut.Save()
    if ($shell.CreateShortcut($link).TargetPath -ne $exe) { throw "Could not verify $link" }
    Write-Output "Created $link"
}
Write-Output "Installed and verified $($artifacts.Count) files in $dest"
