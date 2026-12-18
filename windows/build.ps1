param([switch]$Validate,[switch]$SkipGame)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
[void](New-Item -ItemType Directory -Path '.cache','preview' -Force)
if (!$SkipGame) {
  node tools/build.mjs
  if ($LASTEXITCODE) {throw 'HTML build failed'}
}
$vswhere = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Microsoft Visual Studio\Installer\vswhere.exe'
$vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
$vc = (Get-ChildItem -LiteralPath "$vs\VC\Tools\MSVC" -Directory | Sort-Object Name -Descending | Select-Object -First 1).FullName
$kits = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Windows Kits\10'
$version = (Get-ChildItem -LiteralPath "$kits\Include" -Directory | Where-Object Name -Like '10.*' | Sort-Object Name -Descending | Select-Object -First 1).Name
$sdk = if(Test-Path -LiteralPath 'vendor\webview2\build\native\include\WebView2.h'){'vendor\webview2'}else{'.cache\sdk\webview2'}
if (!(Test-Path -LiteralPath "$sdk\build\native\x64\WebView2LoaderStatic.lib")) {
  & (Join-Path $PSScriptRoot 'sdk.ps1')
}
$runtime = (Resolve-Path -LiteralPath "$sdk\build\native").Path
$inc = "$kits\Include\$version"
$lib = "$kits\Lib\$version"
$env:INCLUDE="$vc\include;$inc\ucrt;$inc\shared;$inc\um;$inc\winrt;$runtime\include"
$env:LIB="$vc\lib\x64;$lib\um\x64;$lib\ucrt\x64;$runtime\x64"
$env:PATH="$vc\bin\Hostx64\x64;$kits\bin\$version\x64;$env:PATH"
$flags=@('/nologo','/utf-8','/std:c++17','/MT','/O2','/EHsc','/DUNICODE','/D_UNICODE','/W3','/permissive-','/Fo.cache\Aeons.obj')
if ($Validate) {
  $flags+='/DAEONS_VALIDATE'
  $out='preview\WindowsTest.exe'
} else {
  $out='Aeons.exe'
}
& "$kits\bin\$version\x64\rc.exe" /nologo /fo '.cache\Aeons.res' 'windows\Aeons.rc'
if ($LASTEXITCODE) {throw 'Resource compilation failed'}
& "$vc\bin\Hostx64\x64\cl.exe" @flags 'windows\Aeons.cpp' 'WebView2LoaderStatic.lib' '.cache\Aeons.res' /link /SUBSYSTEM:WINDOWS /OPT:REF /OPT:ICF /DYNAMICBASE /NXCOMPAT /HIGHENTROPYVA /INCREMENTAL:NO "/OUT:$out"
if ($LASTEXITCODE) {throw 'Native build failed'}
Get-Item -LiteralPath $out | Select-Object FullName,Length,LastWriteTime
