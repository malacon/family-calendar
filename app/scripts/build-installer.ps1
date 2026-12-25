[CmdletBinding()]
param([switch]$Trial)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

# Package an existing build as one setup program. Run build:windows first.
# -Trial wraps the test executable under another name for tests/installer.ps1.
$root = Split-Path -Parent $PSScriptRoot
$cache = Join-Path $root '.cache'
$version = '6.7.3'
$hash = 'F780898E402FF80612CC8D9FCB8C6E02932BD1CB4C900FFDAA31F9341CFB49F4'
$package = Join-Path $cache "Tools.InnoSetup.$version.nupkg"
if (-not (Test-Path -LiteralPath $package)) {
    [void](New-Item -ItemType Directory -Force $cache)
    Invoke-WebRequest -UseBasicParsing -OutFile $package -Uri "https://api.nuget.org/v3-flatcontainer/tools.innosetup/$version/tools.innosetup.$version.nupkg"
}
if ((Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash -ne $hash) { throw 'Inno Setup package verification failed.' }
$tools = Join-Path $cache "InnoSetup-$version"
if (-not (Test-Path -LiteralPath $tools)) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory($package, $tools)
}

$release = Join-Path $root 'release\Family Calendar'
$program = if ($Trial) { Join-Path $root '.test-build\Family Calendar.exe' } else { Join-Path $release 'Family Calendar.exe' }
$out = if ($Trial) { Join-Path $root '.test-build' } else { Join-Path $root 'release' }
$name = if ($Trial) { 'FamilyCalendarTrialSetup' } else { 'FamilyCalendarSetup' }
$info = [Diagnostics.FileVersionInfo]::GetVersionInfo($program)
$expected = (Get-Content -Raw -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json).version
if ($info.ProductVersion -cne $expected) { throw 'Build this version of the app before its installer.' }

# Ship only the named release files, never something else left in the folder.
$stage = Join-Path $cache ('installer-' + [Guid]::NewGuid().ToString('N'))
try {
    foreach ($file in (& "$PSScriptRoot\release-files.ps1")) {
        if ($file -eq 'Family Calendar.exe') { continue }
        $target = Join-Path $stage $file
        [void][IO.Directory]::CreateDirectory((Split-Path -Parent $target))
        Copy-Item -LiteralPath (Join-Path $release $file) -Destination $target
    }
    $options = @('/Qp', "/DVersion=$($info.ProductVersion)", "/DFileVersion=$($info.FileVersion)",
        "/DSource=$stage", "/DProgram=$program", "/DOutDir=$out", "/DOutName=$name")
    if ($Trial) { $options += '/DTrial' }
    # Sign the setup program and the uninstaller inside it. See sign.ps1.
    $signing = if ($env:FAMILY_CALENDAR_SIGNING) { $env:FAMILY_CALENDAR_SIGNING } else { Join-Path $root 'signing.json' }
    if ((Test-Path -LiteralPath $signing) -and (-not $Trial -or $env:FAMILY_CALENDAR_SIGNING)) {
        $options += '/DSign', ('/Ssigner=powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $q' + $PSScriptRoot + '\sign.ps1$q -File $f')
    } elseif (-not $Trial) {
        Write-Warning 'No signing.json. Windows will warn people before this installer opens.'
    }
    & (Join-Path $tools 'tools\ISCC.exe') @options (Join-Path $root 'windows\installer.iss')
    if ($LASTEXITCODE) { throw 'Could not build the installer.' }
} finally {
    if ([IO.Directory]::Exists($stage)) { [IO.Directory]::Delete($stage, $true) }
}
$setup = Join-Path $out "$name.exe"
Write-Output "Built $setup"
Write-Output "SHA256 $((Get-FileHash -LiteralPath $setup).Hash)"
