[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string]$Source,
    [Parameter(Mandatory)] [string]$Archive,
    [Parameter(Mandatory)] [string[]]$Files,
    [string]$Prefix = ''
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$Source = (Resolve-Path -LiteralPath $Source).Path
$Archive = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Archive)

$temp = $Archive + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
try {
    $zip = [IO.Compression.ZipFile]::Open($temp, [IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($name in $files) {
            $path = Join-Path $Source $name
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $path, "$Prefix$name")
        }
    } finally { $zip.Dispose() }

    # Complete the handoff only once a second reader can open and verify each entry.
    $zip = [IO.Compression.ZipFile]::OpenRead($temp)
    try {
        if ($zip.Entries.Count -ne $files.Count) { throw 'Unexpected number of release files.' }
        foreach ($name in $files) {
            $entry = $zip.GetEntry("$Prefix$name")
            if (-not $entry) { throw "Missing archive entry $name" }
            $stream = $entry.Open()
            try { $archived = (Get-FileHash -InputStream $stream).Hash }
            finally { $stream.Dispose() }
            if ($archived -ne (Get-FileHash -LiteralPath (Join-Path $Source $name)).Hash) {
                throw "Archive entry does not match $name"
            }
        }
    } finally { $zip.Dispose() }
    if ([IO.File]::Exists($Archive)) {
        [IO.File]::Replace($temp, $Archive, [System.Management.Automation.Language.NullString]::Value)
    } else { [IO.File]::Move($temp, $Archive) }
    Write-Output "Packaged and verified $($files.Count) files in $Archive"
} finally {
    if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) }
}
