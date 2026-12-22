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
$installRoot = $dest
$originalExe = $exe
$ours = (Test-Path -LiteralPath $ownerFile -PathType Leaf) -and [System.IO.File]::ReadAllText($ownerFile) -eq $owner
if ((Test-Path -LiteralPath $dest) -and -not $ours -and
    (Get-ChildItem -LiteralPath $dest -Force | Select-Object -First 1)) {
    throw "Another installation already exists in $dest. It was left untouched."
}
[void](New-Item -ItemType Directory -Force $dest)
if (-not $ours) { [System.IO.File]::WriteAllText($ownerFile, $owner) }

# An open display may have a draft. Leave that process and all its files
# alone, then point our two shortcuts at the verified build for next launch.
if (Get-Process -Name 'Family Calendar' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $originalExe }) {
    $id = (Get-FileHash -LiteralPath "$source\Family Calendar.exe").Hash
    $versions = Join-Path $installRoot 'Versions'
    $dest = Join-Path $versions $id
    foreach ($directory in $versions, $dest) {
        if ((Test-Path -LiteralPath $directory) -and
            ((Get-Item -LiteralPath $directory).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Cannot install through a directory link in $directory"
        }
    }
    $marker = Join-Path $dest '.warm-modern-install'
    if ((Test-Path -LiteralPath $dest) -and
        (-not [IO.File]::Exists($marker) -or [IO.File]::ReadAllText($marker) -ne $owner)) {
        throw "An unrelated folder is already present at $dest"
    }
    [void][IO.Directory]::CreateDirectory($dest)
    [IO.File]::WriteAllText($marker, $owner)
    $exe = Join-Path $dest 'Family Calendar.exe'
    Write-Output 'The running app is unchanged. Close it normally and reopen from a shortcut to use the update.'
}
$artifacts = @(Get-Item -LiteralPath "$source\Read me.txt", "$source\Notices\Preact.txt",
    "$source\Notices\Valibot.txt", "$source\Notices\WebView2-LICENSE.txt",
    "$source\Notices\WebView2-NOTICE.txt", "$source\Family Calendar.exe")
foreach ($item in $artifacts) {
    $relative = $item.FullName.Substring($source.Length + 1)
    $target = Join-Path $dest $relative
    if ([IO.File]::Exists($target) -and (Get-FileHash -LiteralPath $target).Hash -eq (Get-FileHash -LiteralPath $item.FullName).Hash) {
        continue
    }
    $parent = Split-Path -Parent $target
    [void](New-Item -ItemType Directory -Force $parent)
    # Windows PowerShell can reject a long path when a versioned update
    # appends another full file name and a GUID to a deeply nested folder.
    $temp = Join-Path $parent ([System.IO.Path]::GetRandomFileName())
    $copied = $false
    try {
        [System.IO.File]::Copy($item.FullName, $temp, $false)
        $copied = $true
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
        if ($copied -and [System.IO.File]::Exists($temp)) { [System.IO.File]::Delete($temp) }
    }
}
$shell = New-Object -ComObject WScript.Shell
foreach ($folder in @($programs, $desktop)) {
    if ([string]::IsNullOrWhiteSpace($folder)) { continue }
    [void](New-Item -ItemType Directory -Force $folder)
    $link = Join-Path $folder 'Family Calendar.lnk'
    $shortcut = $shell.CreateShortcut($link)
    if (Test-Path -LiteralPath $link) {
        $old = $shortcut.TargetPath
        $managed = $ours -and $old -eq $originalExe
        $pattern = '^' + [regex]::Escape($installRoot) + '\\Versions\\[a-f0-9]{64}\\Family Calendar\.exe$'
        if ($ours -and $old -match $pattern) {
            $oldMarker = Join-Path (Split-Path -Parent $old) '.warm-modern-install'
            $managed = [IO.File]::Exists($oldMarker) -and [IO.File]::ReadAllText($oldMarker) -eq $owner
        }
        if (-not $managed -or $shortcut.Arguments) {
            Write-Warning "Kept the existing shortcut at $link"
            continue
        }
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
