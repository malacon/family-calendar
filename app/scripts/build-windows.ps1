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
    $homeHelper = & "$PSScriptRoot\build-home.ps1" -TestBuild:$TestBuild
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
        'uqr.txt' = 'node_modules\uqr\LICENSE'
        'OCR.txt' = 'build\OCR.txt'
        'Home.txt' = 'build\Home.txt'
    }
    foreach ($name in $notices.Keys) {
        Copy-Item -LiteralPath $notices[$name] -Destination (Join-Path $licenses $name)
    }
    Copy-Item -LiteralPath 'windows\Read me.txt','build\Start here.html','COMPANION.md','GOOGLE.md','PRIVACY.md','CLOUD.md','OFFLINE.md','scripts\setup-offline.ps1' -Destination $out
    $core = "$sdk\lib\net462\Microsoft.Web.WebView2.Core.dll"
    $forms = "$sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll"
    $loader = "$sdk\runtimes\win-x64\native\WebView2Loader.dll"

    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    # Compile separately. A WebView process can hold the previous file
    # briefly, even after the test window has closed.
    $staging = Join-Path $cache ([Guid]::NewGuid().ToString('N'))
    $candidate = Join-Path $staging 'Family Calendar.exe'
    $program = Join-Path $out 'Family Calendar.exe'
    Add-Type -AssemblyName System.Speech
    $speech = [System.Speech.Recognition.SpeechRecognitionEngine].Assembly.Location
    $options = @("/reference:$speech",'/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001',
        "/out:$candidate", '/win32manifest:windows\FamilyCalendar.manifest',
        '/win32icon:windows\FamilyCalendar.ico', "/reference:$core", "/reference:$forms",
        '/reference:System.Management.dll','/reference:System.Net.Http.dll','/reference:System.Web.dll',
        '/reference:System.Security.dll','/reference:System.Web.Extensions.dll','/reference:System.IO.Compression.dll',
        '/reference:System.Drawing.dll','/reference:System.Windows.Forms.dll')
    if ($TestBuild) {
        $options += '/define:TEST_BUILD;VOICE_PROBE','tests\voice\Probe.cs'
    }
    # Keep both the single executable and the ZIP on an explicit file list.
    # A backup or a personal photo placed alongside them must never ship.
    $resources = [ordered]@{
        'FamilyCalendar/Family Calendar Sharing.exe' = $homeHelper
        'FamilyCalendar/dashboard/index.html' = 'index.html'
        'FamilyCalendar/dashboard/build/dashboard.js' = 'build\dashboard.js'
        'FamilyCalendar/dashboard/build/dashboard.css' = 'build\dashboard.css'
        'FamilyCalendar/dashboard/reader/eng.traineddata' = 'build\eng.traineddata'
        'FamilyCalendar/dashboard/reader/tesseract-worker.js' = 'node_modules\tesseract-wasm\dist\tesseract-worker.js'
        'FamilyCalendar/dashboard/reader/tesseract-core.wasm' = 'node_modules\tesseract-wasm\dist\tesseract-core.wasm'
        'FamilyCalendar/dashboard/reader/tesseract-core-fallback.wasm' = 'node_modules\tesseract-wasm\dist\tesseract-core-fallback.wasm'
        'FamilyCalendar/companion/phone.html' = 'phone.html'
        'FamilyCalendar/companion/phone.js' = 'build\phone.js'
        'FamilyCalendar/companion/phone.css' = 'build\phone.css'
        'FamilyCalendar/companion/phone-worker.js' = 'build\phone-worker.js'
        'FamilyCalendar/companion/icon.svg' = 'assets\icon.svg'
        'FamilyCalendar/companion/companion.webmanifest' = 'companion.webmanifest'
        'FamilyCalendar/companion/phone-192.png' = 'assets\phone-192.png'
        'FamilyCalendar/companion/phone-512.png' = 'assets\phone-512.png'
    }
    foreach ($name in 'index.html','shop.js','shop.css','worker.js','shop.webmanifest','phone-192.png','phone-512.png','icon.svg','notices.txt') {
        $resources["FamilyCalendar/lists/$name"] = "build\shop\$name"
    }
    foreach ($name in 'chicken.webp','farm.svg','forest.webp','icon.svg','lake.webp','pasta.webp','peaks.webp','pizza.webp','tacos.webp') {
        $resources["FamilyCalendar/dashboard/assets/$name"] = "assets\$name"
    }
    foreach ($item in Get-Item -LiteralPath $core,$forms,$loader,'windows\Read me.txt') {
        $resources["FamilyCalendar/$($item.Name)"] = $item.FullName
    }
    foreach ($name in $notices.Keys) { $resources["FamilyCalendar/Notices/$name"] = $notices[$name] }
    # Installed displays trust only updates signed with the matching private key.
    $resources['UpdateKey.xml'] = 'windows\UpdateKey.xml'
    # The app's own Google desktop client stays out of the public repository.
    # Without it, each household brings a client from its own Google project.
    # Keep this name outside FamilyCalendar/ so it is never unpacked to disk.
    if (-not $TestBuild) {
        $client = Join-Path $root 'google-client.json'
        if (Test-Path -LiteralPath $client) {
            $installed = (Get-Content -Raw -LiteralPath $client | ConvertFrom-Json).installed
            if ($installed.client_id -notmatch '\.apps\.googleusercontent\.com$' -or -not $installed.client_secret) {
                throw 'google-client.json must be a Google OAuth client of type Desktop app.'
            }
            $resources['GoogleClient.json'] = $client
        } else {
            Write-Warning 'No google-client.json. Each household will need its own Google project.'
        }
    }
    foreach ($name in $resources.Keys) {
        $item = Get-Item -LiteralPath $resources[$name]
        $options += "/resource:$($item.FullName),$name"
    }
    [void][IO.Directory]::CreateDirectory($staging)
    try {
        & $compiler @options windows\FamilyCalendar.cs windows\CompanionServer.cs windows\HomeNetwork.cs windows\HomeAddress.cs windows\HomeLink.cs windows\ChildLifetime.cs windows\OfflineTools.cs windows\RecipeAssistant.cs windows\OnlineReader.cs windows\SpeechAudio.cs windows\SpeechDecoder.cs windows\Voice.cs windows\Microphone.cs windows\LocalStore.cs windows\Bundle.cs windows\DedicatedDisplay.cs windows\Updates.cs windows\GoogleStore.cs windows\PhoneConsent.cs windows\GoogleTransport.cs windows\GoogleCalendars.cs windows\FamilyCalendars.cs windows\CalendarColors.cs windows\GoogleEvents.cs windows\CalendarLinks.cs windows\GoogleChanges.cs windows\GooglePhotos.cs windows\GoogleDrive.cs windows\ShoppingSheet.cs windows\PersonalSheet.cs
        if ($LASTEXITCODE -ne 0) { throw 'Windows build failed.' }
        # Settings shows the executable's product version. Refuse to ship
        # conflicting versions in Windows, the manifest and the npm package.
        $releaseVersion = (Get-Content -Raw -LiteralPath 'package.json' | ConvertFrom-Json).version
        $identity = ([xml](Get-Content -Raw -LiteralPath 'windows\FamilyCalendar.manifest')).assembly.assemblyIdentity
        $info = [Diagnostics.FileVersionInfo]::GetVersionInfo($candidate)
        if ($info.ProductVersion -cne $releaseVersion -or $info.FileVersion -ne $identity.version -or
            ([version]$info.FileVersion).ToString(3) -ne ($releaseVersion -split '-')[0]) {
            throw "Check the version in package.json, FamilyCalendar.cs and FamilyCalendar.manifest before packaging."
        }
        if (-not $TestBuild -and (Test-Path -LiteralPath (Join-Path $root 'signing.json'))) {
            & "$PSScriptRoot\sign.ps1" -File $candidate
        }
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
        & "$PSScriptRoot\package-lists.ps1" -Source (Join-Path $root 'build\shop') -Archive (Join-Path $root 'release\Family-Calendar-Lists.zip')
    }
} finally {
    Pop-Location
}
