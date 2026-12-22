[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string]$Program,
    [Parameter(Mandatory)] [string]$Archive,
    [Parameter(Mandatory)] [System.Collections.IDictionary]$Resources
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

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

$files = @('Family Calendar.exe','Read me.txt','Notices/Preact.txt','Notices/Valibot.txt',
    'Notices/WebView2-LICENSE.txt','Notices/WebView2-NOTICE.txt')
$temp = $Archive + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
try {
    $zip = [IO.Compression.ZipFile]::Open($temp, [IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($name in $files) {
            $path = Join-Path $Program $name
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $path, "Family Calendar/$name")
        }
    } finally { $zip.Dispose() }

    # Complete the handoff only once a second reader can open and verify each entry.
    $zip = [IO.Compression.ZipFile]::OpenRead($temp)
    try {
        if ($zip.Entries.Count -ne $files.Count) { throw 'Unexpected number of release files.' }
        foreach ($name in $files) {
            $entry = $zip.GetEntry("Family Calendar/$name")
            if (-not $entry) { throw "Missing archive entry $name" }
            $stream = $entry.Open()
            try { $archived = (Get-FileHash -InputStream $stream).Hash }
            finally { $stream.Dispose() }
            if ($archived -ne (Get-FileHash -LiteralPath (Join-Path $Program $name)).Hash) {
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
