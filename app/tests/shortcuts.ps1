# Run after building both the test executable and the release. Exercise the
# Windows shell's .lnk handling in a separate trial installation, offscreen.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$trial = Join-Path $root '.test-build\Family Calendar.exe'
$release = Join-Path $root 'release\Family Calendar'
$releaseExe = Join-Path $release 'Family Calendar.exe'
$testAssembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($trial))
$shipAssembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($releaseExe))
function Get-CalendarBuildKind($assembly) {
    $assembly.GetCustomAttributes([Reflection.AssemblyConfigurationAttribute], $false)[0].Configuration
}
if ((Get-CalendarBuildKind $testAssembly) -ne 'Test' -or (Get-CalendarBuildKind $shipAssembly) -ne 'Release') {
    throw 'Build the test and release programs first.'
}

$files = @{}
foreach ($name in $shipAssembly.GetManifestResourceNames()) {
    if ($name -in 'GoogleClient.json','UpdateKey.xml') { continue } # Read from memory, never unpacked.
    if (-not $name.StartsWith('FamilyCalendar/')) { throw "Unexpected resource $name" }
    $one = $testAssembly.GetManifestResourceStream($name)
    $two = $shipAssembly.GetManifestResourceStream($name)
    if (-not $one) { throw "Missing test resource $name" }
    try {
        $hash = (Get-FileHash -InputStream $two).Hash
        $testHash = (Get-FileHash -InputStream $one).Hash
        if ($name -eq 'FamilyCalendar/Family Calendar Sharing.exe') {
            # The loopback-only trial authority is intentionally a different binary.
            if ($testHash -eq $hash -or
                $testHash -ne (Get-FileHash -LiteralPath (Join-Path $root 'build\HomeLink.Trial.exe')).Hash -or
                $hash -ne (Get-FileHash -LiteralPath (Join-Path $root 'build\HomeLink.exe')).Hash) {
                throw 'Wrong embedded HTTPS helper in a test or release build.'
            }
        } elseif ($testHash -ne $hash) { throw "Rebuild both programs. Different resource $name" }
        $files[$name.Substring('FamilyCalendar/'.Length)] = $testHash
    } finally { $one.Dispose(); $two.Dispose() }
}
if (-not $files.ContainsKey('Family Calendar Sharing.exe') -or $files.Count -ne @($testAssembly.GetManifestResourceNames() -ne 'UpdateKey.xml').Count) {
    throw 'Different resource inventories.'
}

$parent = (Get-Item -LiteralPath ([IO.Path]::GetTempPath())).FullName.TrimEnd('\')
$leaf = 'family-calendar-shortcuts-' + [Guid]::NewGuid().ToString('N')
$scratch = (New-Item -ItemType Directory -Path (Join-Path $parent $leaf)).FullName
$program = Join-Path $scratch 'release\Family Calendar'
$install = Join-Path $scratch '.cache\install-check'
$scripts = Join-Path $scratch 'scripts'
$wanted = (Get-FileHash -LiteralPath $trial).Hash
$shell = New-Object -ComObject WScript.Shell
$targets = @{}
$originalProfile = $env:FAMILY_CALENDAR_TEST_DATA

function Invoke-CalendarTrialInstall {
    & (Join-Path $scripts 'install-windows.ps1') -TestInstall
    & (Join-Path $scripts 'verify-windows.ps1') -TestInstall
}

function Open-CalendarTrialShortcut($label, $versioned) {
    $link = Join-Path $install "$label\Family Calendar.lnk"
    $dir = Join-Path $install 'Programs\Family Calendar'
    if ($versioned) { $dir = Join-Path $dir "Versions\$wanted" }
    $expected = Join-Path $dir 'Family Calendar.exe'
    if ($shell.CreateShortcut($link).TargetPath -ne $expected -or (Get-FileHash -LiteralPath $expected).Hash -ne $wanted) {
        throw 'The link must point at the isolated test program.'
    }
    $folder = (New-Item -ItemType Directory -Path (Join-Path $scratch "profile-$label")).FullName
    $env:FAMILY_CALENDAR_TEST_DATA = $folder
    $targets[$label] = $expected
    # A shortcut can return before the new process has a readable Path.
    $app = Start-Process -FilePath $link -WindowStyle Hidden -PassThru
    if (-not $app) { throw "Windows did not open the trial from $label." }
    $timer = [Diagnostics.Stopwatch]::StartNew()
    $demo = Join-Path $folder 'Data\demo.json'
    while (-not [IO.File]::Exists($demo)) {
        if ($timer.Elapsed.TotalSeconds -gt 45 -or $app.WaitForExit(200)) { throw "Startup failed from $label." }
    }
    if ((Get-Process -Id $app.Id).Path -ne $expected) { throw "Unexpected program for $label." }
    foreach ($name in $files.Keys) {
        $extracted = Join-Path (Join-Path $folder 'Runtime') $name
        if ((Get-FileHash -LiteralPath $extracted).Hash -ne $files[$name]) { throw "Resource differed $name" }
    }
    Write-Output "Opened $label and verified all $($files.Count) installed resources against the trial build."
}

try {
    [void][IO.Directory]::CreateDirectory($scripts)
    [void][IO.Directory]::CreateDirectory((Join-Path $program 'Notices'))
    foreach ($script in 'install-windows.ps1','verify-windows.ps1','release-files.ps1') {
        Copy-Item -LiteralPath (Join-Path $root "scripts\$script") -Destination $scripts
    }
    foreach ($item in (& "$scripts\release-files.ps1")) {
        if ($item -eq 'Family Calendar.exe') { continue }
        Copy-Item -LiteralPath (Join-Path $release $item) -Destination (Join-Path $program $item)
    }
    Copy-Item -LiteralPath $trial -Destination $program
    Invoke-CalendarTrialInstall
    Open-CalendarTrialShortcut 'Desktop' $false
    Invoke-CalendarTrialInstall
    Open-CalendarTrialShortcut 'Start Menu' $true
    if (-not (Get-Process -Name 'Family Calendar' | Where-Object { $_.Path -eq $targets.Desktop })) {
        throw 'The upgrade closed the original window.'
    }
} finally {
    $env:FAMILY_CALENDAR_TEST_DATA = $originalProfile
    foreach ($app in Get-Process -Name 'Family Calendar' -ErrorAction SilentlyContinue) {
        if ($app.Path -in $targets.Values -and -not $app.HasExited -and
            $app.Path.StartsWith($install + '\', [StringComparison]::OrdinalIgnoreCase) -and
            (Get-FileHash -LiteralPath $app.Path).Hash -eq $wanted) {
            [void]$app.CloseMainWindow()
            if (-not $app.WaitForExit(3500)) { $app.Kill(); [void]$app.WaitForExit(3500) }
        }
    }
    $owned = Get-Item -LiteralPath $scratch -Force
    if ($owned.Parent.FullName -eq $parent -and $owned.Name -eq $leaf -and
        -not ($owned.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        for ($attempt = 0; $attempt -lt 40; $attempt++) {
            try {
                Remove-Item -LiteralPath $owned.FullName -Recurse -Force
                break
            } catch {
                if ($attempt -eq 39) { throw }
                # The WebView process can hold its cache briefly after exit.
                Start-Sleep -Milliseconds 500
            }
        }
    }
}
