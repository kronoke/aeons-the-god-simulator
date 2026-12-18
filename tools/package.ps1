# Create redistributable archives from an explicit list of game files.
param([switch]$Media)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$project = (Get-Location).Path
function Write-AeonsArchive([string]$archiveName, [System.Collections.IDictionary]$files) {
  $file = Join-Path $project $archiveName
  $stream = [IO.File]::Open($file,[IO.FileMode]::Create,[IO.FileAccess]::Write,[IO.FileShare]::None)
  try {
    $archive = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$true)
    try {
      foreach($item in $files.GetEnumerator()){
        $path = Join-Path $project $item.Value
        if(!(Test-Path -LiteralPath $path -PathType Leaf)){throw "Missing package input $path"}
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$path,$item.Key,[IO.Compression.CompressionLevel]::Optimal)
      }
    } finally { $archive.Dispose() }
  } finally { $stream.Dispose() }
  $check = [IO.Compression.ZipFile]::OpenRead($file)
  try {
    if($check.Entries.Count -ne $files.Count){throw "Entry count mismatch in $archiveName"}
    foreach($item in $files.GetEnumerator()){
      $entry = $check.GetEntry($item.Key)
      if($null -eq $entry -or $entry.Length -lt 1){throw "Missing or empty $($item.Key)"}
      $content = $entry.Open()
      try {$hash = (Get-FileHash -InputStream $content -Algorithm SHA256).Hash}
      finally {$content.Dispose()}
      if($hash -ne (Get-FileHash -LiteralPath $item.Value -Algorithm SHA256).Hash){throw "Verification failed for $($item.Key)"}
    }
    Write-Host "Verified $($files.Count) files in $archiveName"
  } finally { $check.Dispose() }
}

# Refuse to ship mismatched editions or a development build.
node -e "const f=require('node:fs'),a=f.readFileSync('Aeons.html'),e=f.readFileSync('Aeons.exe');if(!e.includes(a)||a.includes('window.game=')||a.includes('window.show=')||e.includes(Buffer.from('WinTest','utf16le')))throw Error('Check the Windows and HTML release builds')"
if($LASTEXITCODE){throw "The game builds need to be checked."}
$play = [ordered]@{}
$source = [ordered]@{}
foreach($file in 'Aeons.exe','Aeons.html'){$play[$file]=$file}
foreach($file in 'README.txt','THIRD-PARTY-NOTICES.txt'){$play[$file]=$file;$source[$file]=$file}
foreach($name in '01 - A medieval neighborhood','02 - The first simulation','03 - First contact','04 - The connected universe'){
  $file="Examples/$name.aeons"
  $play[$file]=$file
  $source[$file]=$file
}
foreach($file in 'README.md','BUILDING.md','package.json','pnpm-lock.yaml','.gitignore','.gitattributes'){$source[$file]=$file}
foreach($folder in 'src','tests','tools','windows'){
  foreach($item in (Get-ChildItem -LiteralPath $folder -File | Sort-Object Name)){
    if($item.Extension -notin '.js','.mjs','.cjs','.css','.html','.ps1','.py','.cpp','.rc','.ico'){continue}
    $relative="$folder/$($item.Name)"
    $source[$relative]=$relative
  }
}
$sdk = if(Test-Path -LiteralPath 'vendor/webview2/LICENSE.txt'){'vendor/webview2'}else{'.cache/sdk/webview2'}
foreach($path in 'LICENSE.txt','NOTICE.txt','build/native/include/WebView2.h','build/native/include/WebView2EnvironmentOptions.h','build/native/x64/WebView2LoaderStatic.lib'){
  $source["vendor/webview2/$path"]="$sdk/$path"
}
Write-AeonsArchive 'Aeons-Windows.zip' $play
Write-AeonsArchive 'Aeons-Source.zip' $source
$verified = @('Aeons-Windows.zip','Aeons-Source.zip','Aeons.exe','Aeons.html')
if($Media){
  $assets = [ordered]@{
    'Aeons cover.png'='Screenshots/Aeons cover.png'
    '01 - Founders.png'='Screenshots/05 - Founders.png'
    '02 - A medieval neighborhood.png'='Screenshots/01 - A medieval neighborhood.png'
    '03 - Walk among them.png'='Screenshots/07 - Walk among them.png'
    '04 - Docked on the Starling.png'='Screenshots/12 - Docked on the Starling.png'
    '05 - The connected universe.png'='Screenshots/04 - The connected universe.png'
    'Aeons-Gameplay.mp4'='Aeons-Gameplay.mp4'
  }
  Write-AeonsArchive 'Aeons-Store-Media.zip' $assets
  $verified += @('Aeons-Store-Media.zip','Aeons-Gameplay.mp4')
}
$lines = foreach($name in $verified){
  $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $name).Hash.ToLowerInvariant()
  "$hash  $name"
}
Set-Content -LiteralPath 'SHA256SUMS.txt' -Value $lines -Encoding ascii
Get-Item -LiteralPath $verified | Select-Object Name,Length
