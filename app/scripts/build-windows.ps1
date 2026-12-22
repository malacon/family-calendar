[CmdletBinding()]
param([switch]$TestBuild, [switch]$SkipWeb)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
    if (-not $SkipWeb) {
        node scripts/build.mjs
        if ($LASTEXITCODE -ne 0) { throw 'Dashboard build failed.' }
    }

    $version = '1.0.4402.50'
    $hash = 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B'
    $cache = Join-Path $root '.cache'
    [void](New-Item -ItemType Directory -Force $cache)
    $package = Join-Path $cache "Microsoft.Web.WebView2.$version.nupkg"
    if (-not (Test-Path -LiteralPath $package)) {
        $url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $package
    }
    if ((Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash -ne $hash) {
        throw 'WebView2 package verification failed.'
    }
    $sdk = Join-Path $cache "WebView2-$version"
    if (-not (Test-Path -LiteralPath $sdk)) {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [System.IO.Compression.ZipFile]::ExtractToDirectory($package, $sdk)
    }

    $target = if ($TestBuild) { '.test-build' } else { 'release\Family Calendar' }
    $out = Join-Path $root $target
    $licenses = Join-Path $out 'Notices'
    [void](New-Item -ItemType Directory -Force $out,$licenses)
    $notices = [ordered]@{
        'WebView2-LICENSE.txt' = "$sdk\LICENSE.txt"
        'WebView2-NOTICE.txt' = "$sdk\NOTICE.txt"
        'Preact.txt' = 'node_modules\preact\LICENSE'
        'Valibot.txt' = 'node_modules\valibot\LICENSE.md'
    }
    foreach ($name in $notices.Keys) {
        Copy-Item -LiteralPath $notices[$name] -Destination (Join-Path $licenses $name)
    }
    Copy-Item -LiteralPath 'windows\Read me.txt' -Destination $out
    $core = "$sdk\lib\net462\Microsoft.Web.WebView2.Core.dll"
    $forms = "$sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll"
    $loader = "$sdk\runtimes\win-x64\native\WebView2Loader.dll"

    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    # Compile separately. A WebView process can hold the previous file
    # briefly, even after the test window has closed.
    $staging = Join-Path $cache ([Guid]::NewGuid().ToString('N'))
    $candidate = Join-Path $staging 'Family Calendar.exe'
    $program = Join-Path $out 'Family Calendar.exe'
    $options = @('/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001',
        "/out:$candidate", '/win32manifest:windows\FamilyCalendar.manifest',
        '/win32icon:windows\FamilyCalendar.ico', "/reference:$core", "/reference:$forms",
        '/reference:System.Net.Http.dll','/reference:System.Web.dll',
        '/reference:System.Security.dll','/reference:System.Web.Extensions.dll','/reference:System.IO.Compression.dll',
        '/reference:System.Drawing.dll','/reference:System.Windows.Forms.dll')
    if ($TestBuild) { $options += '/define:TEST_BUILD' }
    # Keep both the single executable and the ZIP on an explicit file list.
    # A backup or a personal photo placed alongside them must never ship.
    $resources = [ordered]@{
        'FamilyCalendar/dashboard/index.html' = 'index.html'
        'FamilyCalendar/dashboard/build/dashboard.js' = 'build\dashboard.js'
        'FamilyCalendar/dashboard/build/dashboard.css' = 'build\dashboard.css'
    }
    foreach ($name in 'chicken.jpg','farm.svg','forest.jpg','icon.svg','lake.jpg','pasta.jpg','peaks.jpg','pizza.jpg','tacos.jpg') {
        $resources["FamilyCalendar/dashboard/assets/$name"] = "assets\$name"
    }
    foreach ($item in Get-Item -LiteralPath $core,$forms,$loader,'windows\Read me.txt') {
        $resources["FamilyCalendar/$($item.Name)"] = $item.FullName
    }
    foreach ($name in $notices.Keys) { $resources["FamilyCalendar/Notices/$name"] = $notices[$name] }
    foreach ($name in $resources.Keys) {
        $item = Get-Item -LiteralPath $resources[$name]
        $options += "/resource:$($item.FullName),$name"
    }
    [void][IO.Directory]::CreateDirectory($staging)
    try {
        & $compiler @options windows\FamilyCalendar.cs windows\LocalStore.cs windows\Bundle.cs windows\GoogleStore.cs windows\GoogleTransport.cs windows\GoogleCalendars.cs windows\GoogleEvents.cs windows\GoogleChanges.cs windows\GooglePhotos.cs
        if ($LASTEXITCODE -ne 0) { throw 'Windows build failed.' }
        if ([IO.File]::Exists($program)) {
            [IO.File]::Replace($candidate, $program, [System.Management.Automation.Language.NullString]::Value)
        } else {
            [IO.File]::Move($candidate, $program)
        }
    } finally {
        if ([IO.File]::Exists($candidate)) { [IO.File]::Delete($candidate) }
        [IO.Directory]::Delete($staging)
    }
    Write-Output "Built $out\Family Calendar.exe"
    if (-not $TestBuild) {
        $archive = Join-Path $root 'release\Family-Calendar-Windows-x64.zip'
        & "$PSScriptRoot\package-windows.ps1" -Program $out -Archive $archive -Resources $resources
    }
} finally {
    Pop-Location
}
