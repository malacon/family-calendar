[CmdletBinding()]
param([string]$Backup, [string]$Restore)
$ErrorActionPreference = 'Stop'

# The private key that signs automatic updates. Every installed display trusts
# its public half in windows\UpdateKey.xml, so whoever holds this key can send
# programs to those displays. Windows protects the working copy for this user.
#   update-key.ps1                    Create the key once
#   update-key.ps1 -Backup <file>     Write an unprotected copy for safe keeping
#   update-key.ps1 -Restore <file>    Use that copy on another PC
Add-Type -AssemblyName System.Security
$root = Split-Path -Parent $PSScriptRoot
$private = Join-Path $root 'update-key.bin'
$public = Join-Path $root 'windows\UpdateKey.xml'
$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
$utf8 = New-Object Text.UTF8Encoding($false)

function New-Rsa {
    # Provider 24 supports SHA-256. The key never enters a Windows key container.
    $rsa = New-Object Security.Cryptography.RSACryptoServiceProvider(3072, (New-Object Security.Cryptography.CspParameters(24)))
    $rsa.PersistKeyInCsp = $false
    return $rsa
}
function Save-Key($rsa) {
    if ((Test-Path -LiteralPath $public) -and [IO.File]::ReadAllText($public).Trim() -cne $rsa.ToXmlString($false)) {
        throw 'This is not the key that installed displays trust.'
    }
    $bytes = [Security.Cryptography.ProtectedData]::Protect($utf8.GetBytes($rsa.ToXmlString($true)), $null, $scope)
    [IO.File]::WriteAllBytes($private, $bytes)
    [IO.File]::WriteAllText($public, $rsa.ToXmlString($false) + "`n", $utf8)
}

$rsa = New-Rsa
try {
    if ($Backup) {
        if (Test-Path -LiteralPath $Backup) { throw 'Choose a new file for the copy.' }
        $bytes = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($private), $null, $scope)
        [IO.File]::WriteAllBytes($Backup, $bytes)
        Write-Output "Saved an unprotected copy in $Backup. Move it to a password manager, then delete the file."
    } elseif ($Restore) {
        $rsa.FromXmlString([IO.File]::ReadAllText($Restore))
        Save-Key $rsa
        Write-Output 'Restored the update key on this PC.'
    } else {
        if ((Test-Path -LiteralPath $private) -or (Test-Path -LiteralPath $public)) { throw 'An update key already exists.' }
        Save-Key $rsa
        Write-Output "Created the update key. Commit windows\UpdateKey.xml, never update-key.bin. Save a copy with -Backup."
    }
} finally { $rsa.Dispose() }
