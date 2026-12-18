# Compiled exclusively with windows/build.ps1 -Validate. This test never
# opens the normal executable or uses the player's LocalAppData folder.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $root 'preview\WindowsTest.exe'
if (-not (Test-Path -LiteralPath $exe)) { throw 'Build the validation target first.' }
$base = Join-Path $root ('preview\SealCheck-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
$folder = Join-Path $base 'preview\WinTest'
New-Item -ItemType Directory -Path $folder -Force | Out-Null
$auto = Join-Path $folder 'Autosave.aeons'
$run = [Guid]::NewGuid().ToString('N')
$fixture = @{
  run = $run
  when = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  save = @{
    version = 1; seed = 742913; species = 12; t = 1384; since = 0; weatherSince = 0
    strife = 'normal'; risk = 'normal'; allowOverride = $true
    actions = @(); branches = @(); path = @()
  }
  view = @{ mode = 3; id = 0; ix = 2 }
  clock = @{ paused = $true; length = 68 }
}
[System.IO.File]::WriteAllText($auto, ($fixture | ConvertTo-Json -Depth 6 -Compress), [Text.UTF8Encoding]::new($false))
function Invoke-EndingCheck([string]$Action) {
  $process = Start-Process -FilePath $exe -ArgumentList $Action -WorkingDirectory $base -WindowStyle Hidden -PassThru
  if (-not $process.WaitForExit(72000)) { throw 'The hidden validation build did not exit.' }
  $errorPath = Join-Path $folder 'error.txt'
  if (Test-Path -LiteralPath $errorPath) { throw (Get-Content -Raw -LiteralPath $errorPath) }
  if ($process.ExitCode -ne 0) { throw 'Unexpected game exit.' }
  Get-Content -LiteralPath $auto -Raw | ConvertFrom-Json
}
"Validation folder $folder"
$ended = Invoke-EndingCheck '--ending'
if ($ended.run -ne $run -or $ended.sealed -ne $true) { throw 'Missing sealed save.' }
if ((Get-Content -LiteralPath (Join-Path $folder 'ClosedUniverses.txt') -Raw).Trim() -ne $run) { throw 'Unexpected lock record.' }
if (-not (Test-Path -LiteralPath (Join-Path $folder 'UniversalNetwork'))) { throw 'Missing completion flag.' }
'PASS ending closed the Windows host, preserved and sealed the correct run'
Copy-Item -LiteralPath (Join-Path $folder 'window0.png') -Destination (Join-Path $folder 'ending.png')
$newGame = Invoke-EndingCheck '--relaunch'
if ($newGame.sealed -or $newGame.run -eq $run -or $newGame.run.Length -ne 32 -or $newGame.save.allowOverride -ne $false) { throw 'New run or unlock did not persist.' }
'PASS relaunched at creation, selected the unlocked option and saved a separate run'
