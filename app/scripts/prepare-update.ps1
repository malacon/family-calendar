[CmdletBinding()]
param([string]$Setup, [string]$Out)
$ErrorActionPreference = 'Stop'

# Describe and sign one installer for displays that update themselves. Upload
# the installer and update.json together to a GitHub release tagged v<version>.
Add-Type -AssemblyName System.Security
$root = Split-Path -Parent $PSScriptRoot
if (-not $Setup) { $Setup = Join-Path $root 'release\FamilyCalendarSetup.exe' }
if (-not $Out) { $Out = Join-Path $root 'release\update.json' }
$version = (Get-Content -Raw -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json).version
$info = [Diagnostics.FileVersionInfo]::GetVersionInfo($Setup)
$program = [Diagnostics.FileVersionInfo]::GetVersionInfo((Join-Path $root 'release\Family Calendar\Family Calendar.exe'))
if ($program.ProductVersion -cne $version -or $info.FileVersion.Trim() -ne $program.FileVersion) {
    throw 'Build the app and its installer for this version first.'
}
$payload = [ordered]@{
    version = $program.FileVersion
    name = $version
    size = (Get-Item -LiteralPath $Setup).Length
    sha256 = (Get-FileHash -LiteralPath $Setup -Algorithm SHA256).Hash
} | ConvertTo-Json -Compress
$bytes = [Text.Encoding]::UTF8.GetBytes($payload)
$private = [Security.Cryptography.ProtectedData]::Unprotect(
    [IO.File]::ReadAllBytes((Join-Path $root 'update-key.bin')), $null,
    [Security.Cryptography.DataProtectionScope]::CurrentUser)
$signer = New-Object Security.Cryptography.RSACryptoServiceProvider((New-Object Security.Cryptography.CspParameters(24)))
$reader = New-Object Security.Cryptography.RSACryptoServiceProvider((New-Object Security.Cryptography.CspParameters(24)))
try {
    $signer.PersistKeyInCsp = $false; $reader.PersistKeyInCsp = $false
    $signer.FromXmlString([Text.Encoding]::UTF8.GetString($private))
    $signature = $signer.SignData($bytes, 'SHA256')
    # Check it the way a display will, with the key built into the app.
    $reader.FromXmlString([IO.File]::ReadAllText((Join-Path $root 'windows\UpdateKey.xml')))
    if (-not $reader.VerifyData($bytes, 'SHA256', $signature)) { throw 'Displays would not accept this signature.' }
} finally { $signer.Dispose(); $reader.Dispose() }
$json = [ordered]@{ payload = [Convert]::ToBase64String($bytes); signature = [Convert]::ToBase64String($signature) } | ConvertTo-Json
[IO.File]::WriteAllText($Out, $json, (New-Object Text.UTF8Encoding($false)))
Write-Output "Signed $payload"
Write-Output "Upload $Setup and $Out to a release tagged v$version. Don't mark it as a pre-release: displays only look at the latest full release."
