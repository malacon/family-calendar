# Run separately before enabling Voice or reading recipes with local AI.
# The calendar never downloads an engine or sends a page or recording to set it up.
[CmdletBinding()]
param(
    [ValidateSet('Voice','Recipes','Both','Benchmark')][string]$Pack,
    [switch]$TestTools,
    [ValidateNotNullOrEmpty()][string]$Source
)
$ErrorActionPreference='Stop'
if (-not [Environment]::Is64BitOperatingSystem) { throw 'These packs need x64 Windows.' }
if (-not $Pack) {
    Write-Output '1   Offline voice in English       about 160 MB'
    Write-Output '2   Recipe reader and meal ideas  about 1.6 GB'
    Write-Output '3   Both'
    $question = if ($Source) { 'Use the local pack files?' } else { 'Download from GitHub and Hugging Face?' }
    switch (Read-Host "$question Enter 1, 2 or 3. Enter anything else to stop") {
        '1' {$Pack='Voice'}
        '2' {$Pack='Recipes'}
        '3' {$Pack='Both'}
        default {return}
    }
}
$homeDir=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Family Calendar\Offline tools'
if ($TestTools) { $homeDir=Join-Path (Split-Path -Parent $PSScriptRoot) '.cache\offline-tools' }
if ($Source) {
    if (-not (Test-Path -LiteralPath $Source -PathType Container)) { throw 'Choose an Offline tools folder.' }
    $Source=(Resolve-Path -LiteralPath $Source).Path
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
function New-CalendarToolDirectory([string]$path) {
    [void][IO.Directory]::CreateDirectory($path)
    if ((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Choose a local folder without links.' }
}
New-CalendarToolDirectory $homeDir
$downloads=Join-Path $homeDir 'Downloads'
New-CalendarToolDirectory $downloads
function Get-CalendarPackFile([string]$leaf,[string]$url,[string]$hash,[string]$folder) {
    $path=Join-Path $folder $leaf
    if (Test-Path -LiteralPath $path) {
        $item=Get-Item -LiteralPath $path -Force
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Link found at $path" }
        if ((Get-FileHash -LiteralPath $path).Hash -eq $hash) {return $path}
        throw "Unexpected file. Move $path aside before trying again."
    }
    $part=Join-Path $folder ([Guid]::NewGuid().ToString('N')+'.partial')
    try {
        Write-Host "Getting $leaf"
        if ($Source) {
            # Use only the pinned archives and weights. Extract fresh libraries
            # on this computer, never copy executable files or runtime paths.
            $local=Join-Path (Join-Path $Source (Split-Path -Leaf $folder)) $leaf
            if (-not (Test-Path -LiteralPath $local -PathType Leaf)) { throw "Missing local pack file: $leaf" }
            Copy-Item -LiteralPath $local -Destination $part
        } else {
            & "$env:WINDIR\System32\curl.exe" -fSL --proto '=https' --proto-redir '=https' --retry 3 --max-time 3600 -o $part $url
            if ($LASTEXITCODE) {throw "Could not download $leaf. Check your connection."}
        }
        if ((Get-FileHash -LiteralPath $part).Hash -ne $hash) {throw "Verification failed for $leaf."}
        [IO.File]::Move($part,$path)
    } finally {
        if ([IO.File]::Exists($part)) {[IO.File]::Delete($part)}
    }
    return $path
}
function Expand-CalendarEngine([string]$archive,[string]$folder,[string]$pattern) {
    $zip=[IO.Compression.ZipFile]::OpenRead($archive)
    try {
        foreach ($entry in $zip.Entries) {
            if ($entry.FullName -notmatch $pattern) {continue}
            $file=Join-Path $folder $entry.Name
            if ([IO.File]::Exists($file)) {
                $stream=$entry.Open()
                try {$hash=(Get-FileHash -InputStream $stream).Hash} finally {$stream.Dispose()}
                if ((Get-Item -LiteralPath $file -Force).Attributes -band [IO.FileAttributes]::ReparsePoint -or
                    (Get-FileHash -LiteralPath $file).Hash -ne $hash) {throw "Unexpected file. Move $file aside before trying again."}
            } else {
                [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$file)
            }
        }
    } finally {$zip.Dispose()}
}
# Some Windows devices carry the Microsoft C++ runtime in a Store package
# instead of System32. Keep a reference, never redistribute those DLLs.
$runtime=Get-AppxPackage -Name Microsoft.VCLibs.140.00.UWPDesktop -ErrorAction SilentlyContinue |
    Where-Object { $_.Architecture -eq 'X64' -and $_.SignatureKind -in 'Store','System' -and $_.Publisher -like 'CN=Microsoft Corporation, O=Microsoft Corporation,*' } |
    Sort-Object -Property Version -Descending | Select-Object -First 1
if ($runtime) {
    $hint=Join-Path $homeDir 'Runtime.txt'
    if ([IO.File]::Exists($hint) -and ((Get-Item -LiteralPath $hint -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'Check the runtime path file.'}
    [IO.File]::WriteAllText($hint,$runtime.InstallLocation)
}
if ($Pack -in 'Voice','Both','Benchmark') {
    $out=Join-Path $homeDir 'whisper-v1.9.2'
    New-CalendarToolDirectory $out
    $archive=Get-CalendarPackFile 'whisper-v1.9.2.zip' 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.9.2/whisper-bin-x64.zip' '49dcc16de826f20bd53d44f947a1ae49dfa81f86cad67a64d80820cb192d674a' $downloads
    Expand-CalendarEngine $archive $out '^Release/(whisper-cli\.exe|(whisper|ggml|ggml-base|ggml-cpu-[a-z0-9_-]+)\.dll)$'
    $base='https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/'
    [void](Get-CalendarPackFile 'ggml-base.en.bin' ($base+'ggml-base.en.bin?download=true') 'a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002' $out)
    if ($Pack -eq 'Benchmark') {
        [void](Get-CalendarPackFile 'ggml-tiny.en.bin' ($base+'ggml-tiny.en.bin?download=true') '921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f' $out)
        [void](Get-CalendarPackFile 'ggml-small.en.bin' ($base+'ggml-small.en.bin?download=true') 'c6138d6d58ecc8322097e0f987c32f1be8bb0a18532a3f88f734d1bbf9c41e5d' $out)
    }
    Write-Host 'Verified offline voice files. Voice stays off until you enable it.'
}
if ($Pack -in 'Recipes','Both') {
    $out=Join-Path $homeDir 'recipes-b13643'
    New-CalendarToolDirectory $out
    $archive=Get-CalendarPackFile 'recipes-b13643.zip' 'https://github.com/ggml-org/llama.cpp/releases/download/b13643/llama-b13643-bin-win-cpu-x64.zip' '3fbf27a1e6c70a31a3665646c72edac46dfab312eec51301c6d4b804e381e23c' $downloads
    Expand-CalendarEngine $archive $out '^(llama-server\.exe|LICENSE-LLVM-OpenMP|(libomp|llama-server-impl|llama-common|llama|mtmd|ggml|ggml-base|ggml-cpu-[a-z0-9_-]+)\.dll)$'
    $base='https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF/resolve/52d6c8ffea26cc873ac5ad116f8631268d7eb503/'
    [void](Get-CalendarPackFile 'Qwen3VL-2B-Instruct-Q4_K_M.gguf' ($base+'Qwen3VL-2B-Instruct-Q4_K_M.gguf?download=true') '089d75c52f4b7ffc56ba998ffc50aae89fcafc755f9e7208aacca281dca6c2ae' $out)
    [void](Get-CalendarPackFile 'mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf' ($base+'mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf?download=true') 'f9a68fabba69c3b81e153367b2c7521030b0fa8bb0de400c9599c8e6725f9c82' $out)
    Write-Host 'Verified offline recipe files. Choose Read with local AI on a recipe page.'
}
Write-Host "Ready in $homeDir"
