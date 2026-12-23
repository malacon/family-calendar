[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string]$Program,
    [Parameter(Mandatory)] [string]$Archive,
    [Parameter(Mandatory)] [System.Collections.IDictionary]$Resources
)
$ErrorActionPreference = 'Stop'

# Verify what the standalone program actually contains, including the dashboard.
# Load a copy in memory to avoid locking the executable during updates.
$exe = Join-Path $Program 'Family Calendar.exe'
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($exe))
$config = $assembly.GetCustomAttributes([Reflection.AssemblyConfigurationAttribute], $false)
if ($config.Count -ne 1 -or $config[0].Configuration -cne 'Release') {
    throw 'Refusing to package a test executable.'
}
$names = $assembly.GetManifestResourceNames()
if ($names.Count -ne $Resources.Count) { throw 'Unexpected number of embedded resources.' }
foreach ($name in $Resources.Keys) {
    $stream = $assembly.GetManifestResourceStream($name)
    if (-not $stream) { throw "Missing embedded resource $name" }
    try { $embedded = (Get-FileHash -InputStream $stream).Hash }
    finally { $stream.Dispose() }
    if ($embedded -ne (Get-FileHash -LiteralPath $Resources[$name]).Hash) {
        throw "Embedded resource does not match $name"
    }
}
Write-Output "Verified $($Resources.Count) embedded files."

$files = @(& "$PSScriptRoot\release-files.ps1")
& "$PSScriptRoot\package-files.ps1" -Source $Program -Archive $Archive -Files $files -Prefix "Family Calendar/"
