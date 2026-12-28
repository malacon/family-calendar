# Sign a copy of a program with a temporary certificate, without trusting it.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$folder = Join-Path ([IO.Path]::GetTempPath()) ('family-calendar-signing-' + [Guid]::NewGuid().ToString('N'))
$previous = $env:FAMILY_CALENDAR_SIGNING
$certificate = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=Family Calendar signing test' -CertStoreLocation Cert:\CurrentUser\My -NotAfter (Get-Date).AddHours(2)
try {
    [void][IO.Directory]::CreateDirectory($folder)
    $program = Join-Path $folder 'Program with spaces.exe'
    Copy-Item -LiteralPath (Join-Path $root 'build\HomeLink.exe') -Destination $program
    $env:FAMILY_CALENDAR_SIGNING = Join-Path $folder 'signing.json'
    @{ thumbprint = $certificate.Thumbprint; timestamp = $false } | ConvertTo-Json | Set-Content -LiteralPath $env:FAMILY_CALENDAR_SIGNING -Encoding ascii
    & "$root\scripts\sign.ps1" -File $program
    $signature = Get-AuthenticodeSignature -LiteralPath $program
    if ($signature.SignerCertificate.Thumbprint -ne $certificate.Thumbprint -or $signature.Status -eq 'HashMismatch') { throw 'The program was not signed.' }
    Write-Output 'Signed with the chosen certificate.'
    & "$root\scripts\build-installer.ps1" -Trial | Out-Null
    $setup = Get-AuthenticodeSignature -LiteralPath (Join-Path $root '.test-build\FamilyCalendarTrialSetup.exe')
    if ($setup.SignerCertificate.Thumbprint -ne $certificate.Thumbprint -or $setup.Status -eq 'HashMismatch') { throw 'The installer was not signed.' }
    Write-Output 'Signed the trial installer. Run build-installer.ps1 -Trial again for an unsigned one.'
} finally {
    $env:FAMILY_CALENDAR_SIGNING = $previous
    Remove-Item -LiteralPath "Cert:\CurrentUser\My\$($certificate.Thumbprint)" -DeleteKey
    if ([IO.Directory]::Exists($folder)) { [IO.Directory]::Delete($folder, $true) }
}
