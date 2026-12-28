[CmdletBinding(DefaultParameterSetName='Installed')]
param(
    [Parameter(ParameterSetName='Trial')] [switch]$TestInstall,
    [Parameter(ParameterSetName='Installed')] [switch]$CheckRuntime
)
$ErrorActionPreference = 'Stop'

# Read-only check of the local install. Never launch the app, open a household,
# change a shortcut or read the WebView profile as part of verification.
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'release\Family Calendar'
if ($TestInstall) {
    $test = Join-Path $root '.cache\install-check'
    $folder = Join-Path $test 'Programs\Family Calendar'
    $menu = Join-Path $test 'Start Menu'
    $desktop = Join-Path $test 'Desktop'
} else {
    $local = [Environment]::GetFolderPath('LocalApplicationData')
    $folder = Join-Path $local 'Programs\Family Calendar'
    $menu = [Environment]::GetFolderPath('Programs')
    $desktop = [Environment]::GetFolderPath('DesktopDirectory')
}

$shell = New-Object -ComObject WScript.Shell
$menuLink = Join-Path $menu 'Family Calendar.lnk'
$id = (Get-FileHash -LiteralPath (Join-Path $source 'Family Calendar.exe')).Hash
$version = Join-Path $folder "Versions\$id"
if ([IO.File]::Exists($menuLink) -and $shell.CreateShortcut($menuLink).TargetPath -eq (Join-Path $version 'Family Calendar.exe')) {
    $folder = $version
}
$exe = Join-Path $folder 'Family Calendar.exe'
$files = @(& "$PSScriptRoot\release-files.ps1")
foreach ($file in $files) {
    $expected = (Get-FileHash -LiteralPath (Join-Path $source $file)).Hash
    if ($expected -ne (Get-FileHash -LiteralPath (Join-Path $folder $file)).Hash) {
        throw "Installed file differs from the local release: $file"
    }
}
foreach ($dir in $menu, $desktop) {
    $path = Join-Path $dir 'Family Calendar.lnk'
    if (-not [IO.File]::Exists($path)) { throw "Shortcut missing: $path" }
    $link = $shell.CreateShortcut($path)
    if ($link.TargetPath -ne $exe -or $link.WorkingDirectory -ne $folder -or
        $link.Arguments -or $link.IconLocation -ne "$exe,0") {
        throw "Unexpected shortcut settings: $path"
    }
}
Write-Output "Matched $($files.Count) release files and both shortcuts in the installation of $exe"

if ($CheckRuntime) {
    # Runtime files are unpacked when the installed program first opens.
    $runtime = Join-Path $local 'Family Calendar\Runtime'
    $assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($exe))
    $names = $assembly.GetManifestResourceNames()
    $prefix = 'FamilyCalendar/'
    if (-not $names.Count) { throw 'Missing program resources.' }
    foreach ($name in $names) {
        if ($name -in 'GoogleClient.json','UpdateKey.xml') { continue } # Read from memory, never unpacked.
        if (-not $name.StartsWith($prefix, [StringComparison]::Ordinal)) { throw "Unknown resource: $name" }
        $file = [IO.Path]::GetFullPath((Join-Path $runtime $name.Substring($prefix.Length)))
        if (-not $file.StartsWith($runtime + '\', [StringComparison]::OrdinalIgnoreCase)) {
            throw "Unexpected runtime path: $name"
        }
        $stream = $assembly.GetManifestResourceStream($name)
        try { $expected = (Get-FileHash -InputStream $stream).Hash }
        finally { $stream.Dispose() }
        if ($expected -ne (Get-FileHash -LiteralPath $file).Hash) { throw "Runtime differs: $name" }
    }
    Write-Output "Matched all $(@($names | Where-Object { $_.StartsWith($prefix) }).Count) runtime files to the installed executable."
}
