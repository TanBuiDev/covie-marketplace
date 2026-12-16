[CmdletBinding()]
param(
  [string]$SessionId,
  [switch]$KeepDataContainers
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = Split-Path -Parent $PSScriptRoot
$stateDirectory = Join-Path $repositoryRoot '.local/dev'

. (Join-Path $PSScriptRoot 'dev-session.ps1')
. (Join-Path $PSScriptRoot 'dev-cloudflared.ps1')

function Stop-ProcessTree {
  param([int]$RootProcessId)

  $children = @(Get-CimInstance Win32_Process -Filter "ParentProcessId = $RootProcessId" -ErrorAction SilentlyContinue)
  foreach ($child in $children) {
    Stop-ProcessTree -RootProcessId ([int]$child.ProcessId)
  }
  Stop-Process -Id $RootProcessId -Force -ErrorAction SilentlyContinue
}

function Stop-RecordedProcess {
  param([string]$Name, [string]$ExpectedCommandFragment)

  $pidFile = Join-Path $stateDirectory "$Name.pid"
  if (-not (Test-Path $pidFile)) { return }

  $processId = [int](Get-Content $pidFile -Raw)
  $process = Get-CimInstance Win32_Process -Filter "ProcessId = $processId" -ErrorAction SilentlyContinue
  $commandLine = if ($null -eq $process.CommandLine) { '' } else { [string]$process.CommandLine }
  $isOwnedLauncher = $null -ne $process `
    -and $commandLine.IndexOf($repositoryRoot, [StringComparison]::OrdinalIgnoreCase) -ge 0 `
    -and $commandLine.IndexOf($ExpectedCommandFragment, [StringComparison]::OrdinalIgnoreCase) -ge 0
  if ($isOwnedLauncher) {
    Stop-ProcessTree -RootProcessId $processId
    Write-Host "Stopped $Name (PID $processId)."
  }
  Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
}

function Stop-ManagedDevSession {
  param(
    [string]$ExpectedSessionId,
    [switch]$KeepDataContainers
  )
  $sessionPath = Join-Path $stateDirectory 'session.json'
  $session = Read-DevSession $sessionPath
  if (-not $session -or $session.id -ne $ExpectedSessionId) { return }

  $session | Add-Member -NotePropertyName stopping -NotePropertyValue $true -Force
  Write-DevSession $sessionPath $session
  $tunnelError = $null
  if ($session.cloudflared.owned -eq $true) {
    try {
      Stop-OwnedDevCloudflared
      $session.cloudflared = $null
      Write-DevSession $sessionPath $session
      Write-Host 'Stopped session-owned Cloudflared.'
    } catch {
      $tunnelError = $_
      Write-Warning "Cloudflared tunnel cleanup incomplete: $($_.Exception.Message)"
    }
  }

  foreach ($name in @('web', 'api', 'bridge')) {
    $record = $session.$name
    if (-not $record) { continue }
    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($record.pid)" -ErrorAction SilentlyContinue
    $started = Get-Process -Id $record.pid -ErrorAction SilentlyContinue
    $expectedFragment = if ($name -eq 'web') { 'web:dev' } elseif ($name -eq 'api') { 'spring-boot:run' } else { 'bridge.mjs' }
    if ($process -and $started -and $started.StartTime.ToUniversalTime().ToString('o') -eq $record.startedAt `
      -and $process.CommandLine.IndexOf($repositoryRoot, [StringComparison]::OrdinalIgnoreCase) -ge 0 `
      -and $process.CommandLine.IndexOf($expectedFragment, [StringComparison]::OrdinalIgnoreCase) -ge 0) {
      Stop-ProcessTree -RootProcessId $record.pid
      Write-Host "Stopped $name."
    }
    Remove-Item -LiteralPath (Join-Path $stateDirectory "$name.pid") -Force -ErrorAction SilentlyContinue
  }

  if (-not $KeepDataContainers) {
    Push-Location $repositoryRoot
    try {
      & docker compose -f infra/compose/compose.local.yml -f infra/compose/compose.local.runtime.yml -f infra/compose/compose.local.restore.yml stop
      if ($LASTEXITCODE -ne 0) { throw 'Docker shutdown failed. Retry pnpm dev:stop.' }
    } finally { Pop-Location }
  }

  if ($tunnelError) { throw $tunnelError }
  [IO.File]::Delete($sessionPath)
  Write-Host 'CoVie dev session stopped. Docker volumes and data retained.'
}

$sessionPath = Join-Path $stateDirectory 'session.json'
if (-not $SessionId) { $SessionId = (Read-DevSession $sessionPath).id }

# Serialize cleanup with other callers and the watchdog's Cloudflared start request.
Invoke-WithDevSessionLock {
  if ($SessionId) {
    Stop-ManagedDevSession -ExpectedSessionId $SessionId -KeepDataContainers:$KeepDataContainers
  } elseif (-not (Read-DevSession $sessionPath)) {
    # Compatibility for the previous detached launcher, with command ownership checks.
    Stop-RecordedProcess 'web' 'web:dev'
    Stop-RecordedProcess 'api' 'spring-boot:run'
    Stop-RecordedProcess 'bridge' 'bridge.mjs'
    if (-not $KeepDataContainers) {
      Push-Location $repositoryRoot
      try {
        & docker compose -f infra/compose/compose.local.yml -f infra/compose/compose.local.runtime.yml -f infra/compose/compose.local.restore.yml stop
        if ($LASTEXITCODE -ne 0) { throw 'Docker shutdown failed.' }
      } finally { Pop-Location }
    }
  }
}
