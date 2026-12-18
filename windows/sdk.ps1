# Restore the exact WebView2 SDK used by the Windows build from NuGet.
# An existing package in the local cache can be used offline.
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$folder = Join-Path $project '.cache/sdk'
$archive = Join-Path $folder 'webview2.zip'
$sdk = Join-Path $folder 'webview2'
$expected = '5EA526BBD728ADDA0DA4D31219267E96460494A427E4894C4E09D9F320F4B9AA'
$version = '1.0.3537.50'
[void](New-Item -ItemType Directory -Force -Path $folder)
if (!(Test-Path -LiteralPath $archive -PathType Leaf)) {
    $url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
    Invoke-WebRequest -Uri $url -UseBasicParsing -OutFile $archive
}
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $expected) {
    throw 'The WebView2 package failed its SHA-256 check. The cached archive was left untouched.'
}
Expand-Archive -LiteralPath $archive -DestinationPath $sdk -Force
foreach ($file in 'LICENSE.txt','NOTICE.txt','build/native/include/WebView2.h','build/native/include/WebView2EnvironmentOptions.h','build/native/x64/WebView2LoaderStatic.lib') {
    if (!(Test-Path -LiteralPath (Join-Path $sdk $file) -PathType Leaf)) {throw "Missing SDK file $file"}
}
Write-Host "Microsoft.Web.WebView2 $version ready."
