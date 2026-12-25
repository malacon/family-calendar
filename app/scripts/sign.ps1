[CmdletBinding()]
param([Parameter(Mandatory)] [string]$File)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

# Sign one program with the certificate described in the private signing.json:
#   { "endpoint": "https://eus.codesigning.azure.net", "account": "...", "profile": "..." }
#       Azure Artifact Signing. Sign in first with `az login`, or set the
#       AZURE_TENANT_ID, AZURE_CLIENT_ID and AZURE_CLIENT_SECRET variables.
#   { "thumbprint": "..." }
#       A certificate in this Windows account, including one on a USB token.
# Without that file, builds stay unsigned and Windows warns about them.
$root = Split-Path -Parent $PSScriptRoot
$settings = if ($env:FAMILY_CALENDAR_SIGNING) { $env:FAMILY_CALENDAR_SIGNING } else { Join-Path $root 'signing.json' }
if (-not (Test-Path -LiteralPath $settings)) { throw 'Add signing.json first. See RELEASING.md.' }
$signing = Get-Content -Raw -LiteralPath $settings | ConvertFrom-Json
$cache = Join-Path $root '.cache'

function Get-Package([string]$Name, [string]$Version, [string]$Hash) {
    $package = Join-Path $cache "$Name.$Version.nupkg"
    if (-not (Test-Path -LiteralPath $package)) {
        [void](New-Item -ItemType Directory -Force $cache)
        $id = $Name.ToLowerInvariant()
        Invoke-WebRequest -UseBasicParsing -OutFile $package -Uri "https://api.nuget.org/v3-flatcontainer/$id/$Version/$id.$Version.nupkg"
    }
    if ((Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash -ne $Hash) { throw "$Name package verification failed." }
    $folder = Join-Path $cache "$Name-$Version"
    if (-not (Test-Path -LiteralPath $folder)) {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::ExtractToDirectory($package, $folder)
    }
    return $folder
}

if ($signing.thumbprint) {
    $certificate = Get-Item -LiteralPath "Cert:\CurrentUser\My\$($signing.thumbprint)"
    $options = @{ FilePath = $File; Certificate = $certificate; HashAlgorithm = 'SHA256' }
    # The time stamp keeps a signature valid after its certificate expires.
    if ($signing.timestamp -ne $false) { $options.TimestampServer = 'http://timestamp.digicert.com' }
    $result = Set-AuthenticodeSignature @options
    if (-not $result.SignerCertificate) { throw "Could not sign ${File}: $($result.StatusMessage)" }
} else {
    if (-not $signing.endpoint -or -not $signing.account -or -not $signing.profile) { throw 'signing.json needs endpoint, account and profile, or a thumbprint.' }
    $sdk = Get-Package 'Microsoft.Windows.SDK.BuildTools' '10.0.28000.3231' '8A4264AE5B6294FBE74718F954FE276A5EE88C0DF2B2483A6E5F53CE2BE963D0'
    $client = Get-Package 'Microsoft.ArtifactSigning.Client' '1.0.151' '35375A4BC4E1102DA729FC3D8D9925F774C3BAAE6B8B7FF6398D948CA9AB0D8A'
    $tool = (Get-ChildItem -LiteralPath (Join-Path $sdk 'bin') -Recurse -Filter signtool.exe | Where-Object { $_.DirectoryName -like '*\x64' })[0].FullName
    $library = (Get-ChildItem -LiteralPath $client -Recurse -Filter Azure.CodeSigning.Dlib.dll | Where-Object { $_.DirectoryName -like '*\x64' })[0].FullName
    $metadata = Join-Path $cache ('signing-' + [Guid]::NewGuid().ToString('N') + '.json')
    try {
        [ordered]@{ Endpoint = $signing.endpoint; CodeSigningAccountName = $signing.account; CertificateProfileName = $signing.profile } |
            ConvertTo-Json | Set-Content -LiteralPath $metadata -Encoding ascii
        & $tool sign /q /fd SHA256 /tr http://timestamp.acs.microsoft.com /td SHA256 /dlib $library /dmdf $metadata $File
        if ($LASTEXITCODE) { throw "Could not sign $File." }
    } finally { if (Test-Path -LiteralPath $metadata) { Remove-Item -LiteralPath $metadata } }
}
Write-Output "Signed $File"
