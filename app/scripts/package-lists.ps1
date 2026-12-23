[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string]$Source,
    [Parameter(Mandatory)] [string]$Archive
)
$ErrorActionPreference = 'Stop'
# Build from a closed list. Never distribute a household's OAuth export or browser settings.
$files = 'config.json','index.html','worker.js','shop.js','shop.css','shop.webmanifest',
    'phone-192.png','phone-512.png','icon.svg','notices.txt'
$settings = Get-Content -LiteralPath (Join-Path $Source 'config.json') -Encoding UTF8 -Raw
if ($settings.Trim() -cne '{"clientId":"","apiKey":""}') {
    throw 'Package Family lists with blank public settings. Configure the extracted site instead.'
}
& "$PSScriptRoot\package-files.ps1" -Source $Source -Archive $Archive -Files $files
