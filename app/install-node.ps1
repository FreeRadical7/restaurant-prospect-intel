# Downloads Node.js (the current LTS line) into -Dest for the app's own use: no admin rights, nothing added to the system PATH.
# The Windows launcher runs this when the computer has no Node.js 20 or newer. The download is checked against nodejs.org's SHA-256 list.
param([Parameter(Mandatory = $true)][string]$Dest)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"   # the progress bar makes downloads in Windows PowerShell very slow
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$base = "https://nodejs.org/dist/latest-v24.x"
$arch = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "arm64" } else { "x64" }

# curl.exe (built into Windows 10 and 11) retries and gives up on a stalled download; Invoke-WebRequest does neither.
$curl = Get-Command curl.exe -ErrorAction SilentlyContinue
function Get-File([string]$Url, [string]$OutFile){
  if ($curl) {
    & $curl.Source --fail --location --silent --show-error --retry 3 --connect-timeout 20 --speed-limit 2048 --speed-time 30 --output $OutFile $Url
    if ($LASTEXITCODE -ne 0) { throw "Download failed: $Url" }
  } else {
    Invoke-WebRequest $Url -OutFile $OutFile -UseBasicParsing -TimeoutSec 120
  }
}

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("rpi-node-" + [Guid]::NewGuid())
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  $file = $null; $hash = $null
  Get-File "$base/SHASUMS256.txt" (Join-Path $tmp "SHASUMS256.txt")
  foreach ($line in (Get-Content (Join-Path $tmp "SHASUMS256.txt"))) {
    if ($line -match "^([0-9a-f]{64})\s+(node-v[\d.]+-win-$arch\.zip)$") { $hash = $Matches[1]; $file = $Matches[2]; break }
  }
  if (-not $file) { throw "Couldn't find a Node.js download for Windows $arch." }

  $zip = Join-Path $tmp $file
  Get-File "$base/$file" $zip
  $stream = [IO.File]::OpenRead($zip)
  try { $actual = -join ([Security.Cryptography.SHA256]::Create().ComputeHash($stream) | ForEach-Object { $_.ToString("x2") }) } finally { $stream.Dispose() }
  if ($actual -ne $hash) { throw "The Node.js download didn't match its checksum, so it wasn't used." }
  # tar (built into Windows 10 and 11) is much faster than Expand-Archive on the thousands of files in npm.
  & tar.exe -xf $zip -C $tmp
  if ($LASTEXITCODE -ne 0) { Expand-Archive $zip -DestinationPath $tmp -Force }
  # Extract first, then move into place, so a failed run never leaves a half-installed copy behind.
  New-Item -ItemType Directory -Path (Split-Path $Dest) -Force | Out-Null
  if (Test-Path $Dest) { Remove-Item $Dest -Recurse -Force }
  Move-Item (Join-Path $tmp ($file -replace '\.zip$', '')) $Dest
  Write-Host "Installed $($file -replace '\.zip$', '') for Restaurant Prospect Intel."
} finally {
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
