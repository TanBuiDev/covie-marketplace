function Get-DevCloudflaredService {
  try {
    Get-Service -Name Cloudflared -ErrorAction Stop
  } catch {
    if ($_.FullyQualifiedErrorId -notlike 'NoServiceFoundForGivenName,*') { throw }
  }
}

function Invoke-DevCloudflaredControl {
  param([ValidateSet('start', 'stop')][string]$Action)

  # sc.exe sends the control request without waiting for the resulting state.
  $PSNativeCommandUseErrorActionPreference = $false
  & (Join-Path $env:SystemRoot 'System32/sc.exe') $Action Cloudflared | Out-Null
  return $LASTEXITCODE
}

function Start-RequestedDevCloudflared {
  param([string]$Path, [string]$ExpectedSessionId)

  Invoke-WithDevSessionLock {
    $current = Read-DevSession $Path
    if ($current.id -ne $ExpectedSessionId -or $current.stopping -or
        $current.cloudflared.status -ne 'START_REQUESTED') { return }

    $record = $current.cloudflared
    $record.status = 'SERVICE_QUERY_FAILED'
    try {
      $service = Get-DevCloudflaredService
      $record.status = if (-not $service) {
        'NOT_INSTALLED'
      } elseif ($service.Status -in @('Running', 'StartPending')) {
        'WAITING'
      } elseif ($service.Status -ne 'Stopped') {
        "SERVICE_$($service.Status.ToString().ToUpperInvariant())"
      } elseif ($service.StartType -eq 'Disabled') {
        'SERVICE_DISABLED'
      } else {
        'STARTING'
      }
    } catch {
      Write-Warning 'Cloudflared service could not be queried. Check the Windows service query permissions.'
    }

    if ($record.status -eq 'STARTING') {
      # The watchdog owns the request so closing the launcher cannot interrupt it.
      # Persist intent before sending it, and serialize it with all cleanup paths.
      $record.owned = $true
      Write-DevSession $Path $current
      $record.status = 'START_FAILED'
      try {
        $result = Invoke-DevCloudflaredControl start
        switch ($result) {
          0    { $record.status = 'WAITING' }
          5    { $record.status = 'START_ACCESS_DENIED'; $record.owned = $false }
          1053 { $record.status = 'START_TIMEOUT (Windows error 1053)' }
          1056 { $record.status = 'WAITING'; $record.owned = $false }
          1058 { $record.status = 'SERVICE_DISABLED'; $record.owned = $false }
          1060 { $record.status = 'NOT_INSTALLED'; $record.owned = $false }
          default {
            $record.status = "START_FAILED (Windows error $result)"
            $record.owned = $false
          }
        }
      } catch {
        Write-Warning 'Cloudflared start request failed. Check the Windows service status.'
      }
    }
    Write-DevSession $Path $current
  }
}

function Stop-OwnedDevCloudflared {
  param([int]$TimeoutSeconds = 20)

  $clock = [Diagnostics.Stopwatch]::StartNew()
  do {
    try {
      $service = Get-DevCloudflaredService
      if (-not $service -or $service.Status -eq 'Stopped') { return }
      $serviceStatus = [string]$service.Status
      if ($serviceStatus -notin @('StartPending', 'StopPending')) {
        $result = Invoke-DevCloudflaredControl stop
        if ($result -eq 5) {
          throw 'STOP_ACCESS_DENIED. Retry pnpm dev:stop with permission to stop Cloudflared.'
        }
        if ($result -notin @(0, 1060, 1061, 1062)) {
          throw "STOP_FAILED (Windows error $result). Retry pnpm dev:stop."
        }
      }
    } catch {
      if ($_.Exception.Message -like 'STOP_*') { throw }
      throw 'STOP_FAILED. Check Cloudflared status and service query/stop permissions, then retry pnpm dev:stop.'
    }
    Start-Sleep -Milliseconds 250
  } while ($clock.Elapsed.TotalSeconds -lt $TimeoutSeconds)

  throw "STOP_TIMEOUT (last service status: $serviceStatus). Retry pnpm dev:stop."
}
