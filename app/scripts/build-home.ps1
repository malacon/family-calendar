[CmdletBinding()]
param([switch]$TestBuild)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$cache = Join-Path $root '.cache'
$version = 'go1.27.5'
$sha = 'D32FAC0B088B92C35DF5C230FD5E8A71F3B68C5196C5C53DD349CBCB989E1847'
$archive = Join-Path $cache "$version.windows-amd64.zip"
$install = Join-Path $cache $version
$exe = Join-Path $install 'go\bin\go.exe'
if (-not (Test-Path -LiteralPath $archive)) {
    Invoke-WebRequest -UseBasicParsing -Uri "https://go.dev/dl/$version.windows-amd64.zip" -OutFile $archive
}
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $sha) { throw 'Go SDK verification failed.' }
if (-not (Test-Path -LiteralPath $exe)) {
    [void][IO.Directory]::CreateDirectory($install)
    & "$env:WINDIR\System32\tar.exe" -xf $archive -C $install
    if ($LASTEXITCODE) { throw 'Could not extract the Windows Go SDK.' }
}
$env:GOROOT = Join-Path $install 'go'
$env:GOPATH = Join-Path $cache 'go-local'
$env:GOMODCACHE = Join-Path $env:GOPATH 'pkg\mod'
$env:GOCACHE = Join-Path $cache 'go-build'
$env:GOENV = 'off'
$env:GOFLAGS = ''
$env:GOTOOLCHAIN = 'local'
$env:GOWORK = 'off'
$env:CGO_ENABLED = '0'
$env:GOOS = 'windows'
$env:GOARCH = 'amd64'
Push-Location (Join-Path $root 'windows\home')
try {
    # Keep the download small. The helper serves only HTTP/1.1, and a few phones
    # on home Wi-Fi do not need inlined code. The ciphers are assembly either way.
    $tags = 'nethttpomithttp2'
    if ($TestBuild) { $tags += ',calendarqa' }
    $options = @('build','-trimpath','-mod=readonly','-buildvcs=false','-ldflags','-s -w','-gcflags=all=-l',"-tags=$tags")
    $relative = if ($TestBuild) { 'build\HomeLink.Trial.exe' } else { 'build\HomeLink.exe' }
    $output = Join-Path $root $relative
    & $exe @options -o $output .
    if ($LASTEXITCODE) { throw 'Could not build the private HTTPS listener.' }
    # Test fixture handling must be missing from shipping code.
    $binary = [Text.Encoding]::ASCII.GetString([IO.File]::ReadAllBytes($output))
    foreach ($marker in @('FAMILY_CALENDAR_TRIAL_NETWORK','test-only-DNS-credential','cedar.test')) {
        if ($binary.Contains($marker) -ne $TestBuild.IsPresent) { throw 'Wrong sharing helper build.' }
    }
    $notice = @('Go standard library and golang.org/x/crypto', 'https://go.dev/', '',
        [IO.File]::ReadAllText((Join-Path $env:GOROOT 'LICENSE')),
        [IO.File]::ReadAllText((Join-Path $env:GOROOT 'PATENTS')))
    [IO.File]::WriteAllLines((Join-Path $root 'build\Home.txt'), [string[]]$notice)
    Write-Output $relative
} finally {
    Pop-Location
}
