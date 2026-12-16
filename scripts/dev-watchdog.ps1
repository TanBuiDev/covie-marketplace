[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][int]$OwnerProcessId,
  [Parameter(Mandatory = $true)][string]$OwnerStartedAt,
  [Parameter(Mandatory = $true)][string]$SessionId
)
$ErrorActionPreference = 'Stop'
$repositoryRoot = Split-Path -Parent $PSScriptRoot
$sessionPath = Join-Path $repositoryRoot '.local/dev/session.json'

. (Join-Path $PSScriptRoot 'dev-session.ps1')
. (Join-Path $PSScriptRoot 'dev-cloudflared.ps1')

while ($session = Read-DevSession $sessionPath) {
  if ($session.id -ne $SessionId) { break }
  $owner = Get-Process -Id $OwnerProcessId -ErrorAction SilentlyContinue
  if (-not $owner -or $owner.StartTime.ToUniversalTime().ToString('o') -ne $OwnerStartedAt) {
    & (Join-Path $PSScriptRoot 'stop-dev.ps1') -SessionId $SessionId -KeepDataContainers
    break
  }
  if ($session.cloudflared.status -eq 'START_REQUESTED' -and -not $session.stopping) {
    Start-RequestedDevCloudflared -Path $sessionPath -ExpectedSessionId $SessionId
    continue
  }
  Start-Sleep -Seconds 2
}
