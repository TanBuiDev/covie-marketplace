[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$repositoryRoot = Split-Path -Parent $PSScriptRoot
$apiDirectory = Join-Path $repositoryRoot 'apps/api'
$stateDirectory = Join-Path $repositoryRoot '.local/dev'
$environmentFile = Join-Path $repositoryRoot '.env.local'
$privateKey = Join-Path $repositoryRoot 'infra/secrets/dev/jwt-private.pem'
$publicKey = Join-Path $repositoryRoot 'infra/secrets/dev/jwt-public.pem'

. (Join-Path $PSScriptRoot 'dev-session.ps1')
. (Join-Path $PSScriptRoot 'dev-cloudflared.ps1')

function Start-IsolatedWebProcess {
  param([scriptblock]$Start)

  $privateEnvironment = @{}
  try {
    foreach ($name in [Environment]::GetEnvironmentVariables('Process').Keys) {
      if ($name -match '^(PAYOS_|GOOGLE_OAUTH_|DB_|COVIE_JWT_|COVIE_BILLING_|COVIE_STORAGE_|COVIE_RATE_LIMIT_|COVIE_PUSH_|SMTP_|RESTIC_|AWS_|MINIO_|SPRING_DATASOURCE_)') {
        $privateEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
        [Environment]::SetEnvironmentVariable($name, $null, 'Process')
      }
    }
    & $Start
  } finally {
    foreach ($name in $privateEnvironment.Keys) {
      [Environment]::SetEnvironmentVariable($name, $privateEnvironment[$name], 'Process')
    }
  }
}

function Import-LocalEnvironment {
  param([string]$Path)

  if (-not (Test-Path $Path)) {
    throw "Missing .env.local. Create it once with: Copy-Item .env.example .env.local"
  }

  Get-Content $Path |
    Where-Object { $_ -match '^\s*[^#\s][^=]*=' } |
    ForEach-Object {
      $name, $value = $_ -split '=', 2
      Set-Item -Path "Env:$name" -Value $value
    }
}

function Test-HttpOk {
  param([string]$Url)

  try {
    return (Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 2).StatusCode -eq 200
  } catch {
    if ($Url -match 'localhost') {
      try {
        $ipv4Url = $Url -replace 'localhost', '127.0.0.1'
        return (Invoke-WebRequest -UseBasicParsing -Uri $ipv4Url -TimeoutSec 2).StatusCode -eq 200
      } catch {}
    }
    return $false
  }
}

function Test-PortInUse {
  param([int]$Port)

  return $null -ne (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1)
}

function Wait-ForHealthyService {
  param([string]$Name, [string]$Url, [int]$Port)

  foreach ($attempt in 1..60) {
    if (Test-HttpOk $Url) { return }
    Start-Sleep -Seconds 1
  }

  throw "$Name did not become healthy at $Url. Check logs in $stateDirectory."
}

function Initialize-JavaHome {
  if ($env:JAVA_HOME) { return }

  $javaCommand = Get-Command java -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($null -eq $javaCommand) {
    if (Test-Path 'E:\Tools\Java\jdk-25\bin\java.exe') {
      $env:JAVA_HOME = 'E:\Tools\Java\jdk-25'
      return
    }
    throw 'Java is required to start the CoVie API. Install JDK 25 or set JAVA_HOME.'
  }

  $candidate = Split-Path -Parent (Split-Path -Parent $javaCommand.Source)
  if (-not (Test-Path (Join-Path $candidate 'bin/java.exe'))) {
    throw "Could not infer JAVA_HOME from '$($javaCommand.Source)'. Set JAVA_HOME to the JDK installation directory."
  }

  $env:JAVA_HOME = $candidate
}

function Find-DockerDesktop {
  $candidates = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe'),
    (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'Docker\Docker\Docker Desktop.exe')
  )
  $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($dockerCmd) {
    $parent = Split-Path -Parent $dockerCmd.Source
    $candidates += (Join-Path $parent 'Docker Desktop.exe')
    $candidates += (Join-Path (Split-Path -Parent $parent) 'Docker Desktop.exe')
    $candidates += (Join-Path (Split-Path -Parent (Split-Path -Parent $parent)) 'Docker Desktop.exe')
  }
  foreach ($c in $candidates) {
    if ($c -and (Test-Path -LiteralPath $c)) {
      return (Resolve-Path $c).Path
    }
  }
  return $null
}

function Ensure-DockerDesktopReady {
  $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue | Select-Object -First 1
  $desktopExe = Find-DockerDesktop

  if (-not $dockerCmd -and -not $desktopExe) {
    Write-Host '========================================' -ForegroundColor Red
    Write-Host 'Docker Desktop is not installed.' -ForegroundColor Red
    Write-Host 'Please download and install Docker Desktop for Windows from:' -ForegroundColor Yellow
    Write-Host '  https://www.docker.com/products/docker-desktop' -ForegroundColor Cyan
    Write-Host '========================================' -ForegroundColor Red
    throw 'Docker Desktop is required for CoVie development.'
  }

  # Test if Docker Engine is currently responding
  $engineResponding = $false
  try {
    $null = & docker info 2>&1
    if ($LASTEXITCODE -eq 0) {
      $engineResponding = $true
    }
  } catch {
    $engineResponding = $false
  }

  if ($engineResponding) {
    Write-Host 'Docker Desktop: READY' -ForegroundColor Green
    Write-Host 'Docker Engine:  READY' -ForegroundColor Green
    return @{ Desktop = 'READY'; Engine = 'READY' }
  }

  # Docker Engine is not ready. Check if Docker Desktop process is running
  $desktopProc = Get-Process 'Docker Desktop' -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $desktopProc) {
    if (-not $desktopExe) {
      throw 'Docker CLI exists but Docker Desktop.exe could not be located to start it automatically. Please launch Docker Desktop manually.'
    }
    Write-Host 'Docker Desktop: STARTING...' -ForegroundColor Yellow
    Start-Process -FilePath $desktopExe -WindowStyle Minimized
  } else {
    Write-Host 'Docker Desktop: STARTING (process active, waiting for engine)...' -ForegroundColor Yellow
  }

  Write-Host 'Docker Engine:  WAITING...' -ForegroundColor Yellow
  $ready = $false
  for ($attempt = 1; $attempt -le 45; $attempt++) {
    Start-Sleep -Seconds 2
    try {
      $null = & docker info 2>&1
      if ($LASTEXITCODE -eq 0) {
        $ready = $true
        break
      }
    } catch {}
  }

  if ($ready) {
    Write-Host 'Docker Desktop: READY' -ForegroundColor Green
    Write-Host 'Docker Engine:  READY' -ForegroundColor Green
    return @{ Desktop = 'READY'; Engine = 'READY' }
  } else {
    Write-Host 'Docker Engine:  FAILED' -ForegroundColor Red
    throw 'Docker Engine failed to become responsive within timeout. Ensure Docker Desktop is running and WSL2 is functional.'
  }
}

function Ensure-ComposeServicesReady {
  $pgHealthy = $false
  $redisHealthy = $false
  $minioHealthy = $false

  try {
    $pgStatus = (& docker inspect --format '{{.State.Health.Status}}' compose-postgres-1 2>$null)
    if ($pgStatus -and $pgStatus.Trim() -eq 'healthy') { $pgHealthy = $true }
  } catch {}

  try {
    $redisStatus = (& docker inspect --format '{{.State.Health.Status}}' compose-redis-1 2>$null)
    if ($redisStatus -and $redisStatus.Trim() -eq 'healthy') { $redisHealthy = $true }
  } catch {}

  try {
    $minioStatus = (& docker inspect --format '{{.State.Status}}' compose-minio-1 2>$null)
    if ($minioStatus -and $minioStatus.Trim() -eq 'running' -and (Test-HttpOk 'http://localhost:9000/minio/health/live')) {
      $minioHealthy = $true
    }
  } catch {}

  if ($pgHealthy -and $redisHealthy -and $minioHealthy) {
    Write-Host 'Local infrastructure (PostgreSQL, Redis, MinIO) is already healthy. Reusing containers.'
    return @{ PostgreSQL = 'READY'; Redis = 'READY'; MinIO = 'READY' }
  }

  # Check for port conflicts by non-docker processes
  $redisPort = if ($env:COVIE_REDIS_PORT) { [int]$env:COVIE_REDIS_PORT } else { 6380 }
  foreach ($port in @(5433, $redisPort, 9000)) {
    if (Test-PortInUse $port) {
      $conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($conn) {
        $ownerProcess = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
        if ($ownerProcess -and $ownerProcess.ProcessName -notmatch '(?i)(com\.docker|docker|wslservice|wsl|vpnkit)') {
          throw "Port $port is in use by an unrecognized process '$($ownerProcess.ProcessName)' (PID $($conn.OwningProcess)). Stop that process to allow CoVie infrastructure to start."
        }
      }
    }
  }

  Write-Host 'Starting PostgreSQL, Redis and MinIO...'
  & docker compose -f infra/compose/compose.local.yml -f infra/compose/compose.local.runtime.yml -f infra/compose/compose.local.restore.yml up -d
  if ($LASTEXITCODE -ne 0) { throw 'Local infrastructure failed to start.' }

  Write-Host 'Waiting for database and cache services to become healthy...'
  $healthy = $false
  for ($attempt = 1; $attempt -le 45; $attempt++) {
    $pg = (& docker inspect --format '{{.State.Health.Status}}' compose-postgres-1 2>$null)
    $rd = (& docker inspect --format '{{.State.Health.Status}}' compose-redis-1 2>$null)
    $mn = Test-HttpOk 'http://localhost:9000/minio/health/live'
    if ($pg -and $pg.Trim() -eq 'healthy' -and $rd -and $rd.Trim() -eq 'healthy' -and $mn) {
      $healthy = $true
      break
    }
    Start-Sleep -Seconds 1
  }

  if (-not $healthy) {
    throw 'Database/cache services did not become healthy within timeout. Check `docker compose logs`.'
  }

  return @{ PostgreSQL = 'READY'; Redis = 'READY'; MinIO = 'READY' }
}

function Test-BridgeHealth {
  param([string]$BaseUrl = 'http://127.0.0.1:18889')
  try {
    $req = [System.Net.HttpWebRequest]::Create("$BaseUrl/seller/billing/return")
    $req.Method = 'GET'
    $req.Timeout = 3000
    $req.AllowAutoRedirect = $false
    $resp = $req.GetResponse()
    $statusCode = [int]$resp.StatusCode
    $location = $resp.Headers['Location']
    $resp.Close()
    return ($statusCode -eq 302 -and $location -match '/seller/billing/return')
  } catch [System.Net.WebException] {
    if ($_.Exception -and $_.Exception.Response) {
      $resp = $_.Exception.Response
      $statusCode = [int]$resp.StatusCode
      $location = $resp.Headers['Location']
      $resp.Close()
      return ($statusCode -eq 302 -and $location -match '/seller/billing/return')
    }
    return $false
  } catch {
    return $false
  }
}

function Ensure-PayosBridgeReady {
  $bridgeScript = Join-Path $repositoryRoot '.local/payos-live/bridge.mjs'
  if (-not (Test-Path -LiteralPath $bridgeScript)) {
    return 'NOT_CONFIGURED'
  }

  if (Test-PortInUse 18889) {
    if (Test-BridgeHealth) {
      Write-Host 'payOS bridge is already running and healthy on 127.0.0.1:18889. Reusing.'
      $session.bridgeReused = $true
      $session.bridge = $null
      Save-DevSession
      return 'READY'
    } else {
      $conn = Get-NetTCPConnection -LocalPort 18889 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
      $pName = if ($conn) { (Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue).ProcessName } else { 'Unknown' }
      throw "Port 18889 is in use by an unrecognized process '$pName' that is not a healthy CoVie payOS bridge. Stop that process before running pnpm dev."
    }
  }

  Write-Host 'Starting payOS bridge on 127.0.0.1:18889...'
  $bridgeLog = Join-Path $stateDirectory 'bridge.log'
  $bridgeErr = Join-Path $stateDirectory 'bridge.error.log'
  $bridge = Start-Process -FilePath 'node.exe' -ArgumentList @("`"$bridgeScript`"") `
    -WorkingDirectory $repositoryRoot -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $bridgeLog -RedirectStandardError $bridgeErr
  Set-Content -LiteralPath (Join-Path $stateDirectory 'bridge.pid') -Value $bridge.Id
  $session.bridge = @{ pid = $bridge.Id; startedAt = $bridge.StartTime.ToUniversalTime().ToString('o') }
  $session.bridgeReused = $false
  Save-DevSession

  $bridgeReady = $false
  for ($attempt = 1; $attempt -le 15; $attempt++) {
    if (Test-BridgeHealth) {
      $bridgeReady = $true
      break
    }
    $running = Get-Process -Id $bridge.Id -ErrorAction SilentlyContinue
    if (-not $running) {
      $errContent = if (Test-Path $bridgeErr) { Get-Content $bridgeErr -Raw } else { '' }
      throw "payOS bridge failed to start. Error: $errContent"
    }
    Start-Sleep -Milliseconds 500
  }

  if (-not $bridgeReady) {
    throw 'payOS bridge did not become healthy on 127.0.0.1:18889 within timeout.'
  }

  return 'READY'
}

function Ensure-DevCloudflaredReady {
  Save-DevSession -RequestCloudflared
  $requestClock = [Diagnostics.Stopwatch]::StartNew()
  do {
    $current = Read-DevSession $sessionPath
    if ($current.id -ne $session.id -or $current.stopping) { return 'SESSION_STOPPING' }
    $status = $current.cloudflared.status
    if ($status -notin @('START_REQUESTED', 'STARTING')) { break }
    Start-Sleep -Milliseconds 250
  } while ($requestClock.Elapsed.TotalSeconds -lt 45)

  if ($status -in @('START_REQUESTED', 'STARTING')) { return 'START_REQUEST_TIMEOUT' }
  if ($status -ne 'WAITING') { return $status }

  $startupClock = [Diagnostics.Stopwatch]::StartNew()
  do {
    $current = Read-DevSession $sessionPath
    if ($current.id -ne $session.id -or $current.stopping) { return 'SESSION_STOPPING' }
    try {
      $service = Get-DevCloudflaredService
      if (-not $service) { return 'NOT_INSTALLED' }
      if ($service.Status -eq 'Running') { return 'READY' }
      if ($service.Status -eq 'Stopped') { return 'SERVICE_STOPPED' }
    } catch {
      return 'SERVICE_QUERY_FAILED'
    }
    Start-Sleep -Milliseconds 250
  } while ($startupClock.Elapsed.TotalSeconds -lt 15)

  return "START_TIMEOUT (last service status: $($service.Status))"
}

function Test-CloudflareTunnel {
  $tunnelHost = 'https://payos-covie.builehoangtan.id.vn'
  $returnUrl = "$tunnelHost/seller/billing/return"
  try {
    $req = [System.Net.HttpWebRequest]::Create($returnUrl)
    $req.Method = 'GET'
    $req.Timeout = 6000
    $req.AllowAutoRedirect = $false
    $resp = $req.GetResponse()
    $statusCode = [int]$resp.StatusCode
    $loc = $resp.Headers['Location']
    $resp.Close()
    if ($statusCode -eq 302 -and $loc -match '/seller/billing/return') {
      return 'READY'
    }
    return "HTTP_$statusCode"
  } catch [System.Net.WebException] {
    if ($_.Exception -and $_.Exception.Response) {
      $resp = $_.Exception.Response
      $statusCode = [int]$resp.StatusCode
      $loc = $resp.Headers['Location']
      $resp.Close()
      if ($statusCode -eq 302 -and $loc -match '/seller/billing/return') {
        return 'READY'
      }
      if ($statusCode -eq 502) {
        return 'BRIDGE_UNREACHABLE'
      }
      return "HTTP_$statusCode"
    }
    return 'OFFLINE'
  } catch {
    return 'OFFLINE'
  }
}

function Test-WebhookHttpsReady {
  $webhookUrl = 'https://payos-covie.builehoangtan.id.vn/api/v1/billing/webhooks/payos'
  try {
    $req = [System.Net.HttpWebRequest]::Create($webhookUrl)
    $req.Method = 'POST'
    $req.ContentType = 'application/json'
    $req.Timeout = 8000
    $req.AllowAutoRedirect = $false
    $bytes = [System.Text.Encoding]::UTF8.GetBytes('{"data":{},"signature":"invalid_verification_probe"}')
    $req.ContentLength = $bytes.Length
    $stream = $req.GetRequestStream()
    $stream.Write($bytes, 0, $bytes.Length)
    $stream.Close()
    $resp = $req.GetResponse()
    $resp.Close()
    return 'UNEXPECTED_200'
  } catch [System.Net.WebException] {
    if ($_.Exception -and $_.Exception.Response) {
      $resp = $_.Exception.Response
      $code = [int]$resp.StatusCode
      $resp.Close()
      if ($code -eq 401) {
        return 'READY'
      }
      if ($code -eq 502) {
        return 'BRIDGE_OR_API_502'
      }
      if ($code -eq 503) {
        return 'PAYOS_DISABLED_503'
      }
      return "HTTP_$code"
    }
    return 'FAILED'
  } catch {
    return 'FAILED'
  }
}

function Test-PaymentReadiness {
  param(
    [string]$WebhookStatus,
    [string]$TunnelStatus,
    [string]$BridgeStatus
  )

  $creationEnabled = $false
  try {
    $metric = Invoke-RestMethod -Uri 'http://localhost:8081/actuator/metrics/covie.billing.payment.creation.enabled' -TimeoutSec 3 -ErrorAction SilentlyContinue
    if ($metric -and $metric.measurements -and $metric.measurements[0].value -eq 1) {
      $creationEnabled = $true
    }
  } catch {}

  $payosEnabledEnv = [Environment]::GetEnvironmentVariable('PAYOS_PAYMENT_ENABLED', 'Process') -eq 'true'
  $releaseApprovedEnv = [Environment]::GetEnvironmentVariable('COVIE_BILLING_RELEASE_APPROVED', 'Process') -eq 'true'

  if (-not $payosEnabledEnv -or -not $releaseApprovedEnv) {
    return 'DISABLED'
  }

  if ($creationEnabled -and $WebhookStatus -eq 'READY' -and $TunnelStatus -eq 'READY' -and $BridgeStatus -eq 'READY') {
    return 'READY (PILOT)'
  }

  return 'NOT_READY'
}

function Show-DevStatusDashboard {
  param(
    [string]$DockerDesktopStatus,
    [string]$DockerEngineStatus,
    [string]$PostgresStatus,
    [string]$RedisStatus,
    [string]$MinioStatus,
    [string]$ApiStatus,
    [string]$WebStatus,
    [string]$BridgeStatus,
    [string]$TunnelStatus,
    [string]$WebhookStatus,
    [string]$PaymentStatus
  )

  Write-Host ''
  Write-Host '========================================' -ForegroundColor Cyan
  Write-Host '           CoVie DEV STATUS             ' -ForegroundColor Cyan
  Write-Host '========================================' -ForegroundColor Cyan

  function Format-StatusLine {
    param([string]$Label, [string]$Status)
    $paddedLabel = $Label.PadRight(20)
    $color = switch -Regex ($Status) {
      'READY' { 'Green' }
      'STARTING|WAITING' { 'Yellow' }
      'DISABLED|NOT_CONFIGURED' { 'DarkGray' }
      default { 'Red' }
    }
    Write-Host $paddedLabel -NoNewline
    Write-Host $Status -ForegroundColor $color
  }

  Format-StatusLine 'Docker Desktop' $DockerDesktopStatus
  Format-StatusLine 'Docker Engine' $DockerEngineStatus
  Format-StatusLine 'PostgreSQL' $PostgresStatus
  Format-StatusLine 'Redis' $RedisStatus
  Format-StatusLine 'MinIO' $MinioStatus
  Format-StatusLine 'Backend API' $ApiStatus
  Format-StatusLine 'Frontend Web' $WebStatus
  Format-StatusLine 'payOS Bridge' $BridgeStatus
  Format-StatusLine 'Cloudflare Tunnel' $TunnelStatus
  Format-StatusLine 'Webhook HTTPS' $WebhookStatus
  Format-StatusLine 'Real Payment' $PaymentStatus

  Write-Host '========================================' -ForegroundColor Cyan
  Write-Host ''
  Write-Host 'Web:' -ForegroundColor White
  Write-Host 'http://localhost:3001' -ForegroundColor Cyan
  Write-Host ''
  Write-Host 'payOS Webhook Host:' -ForegroundColor White
  Write-Host 'https://payos-covie.builehoangtan.id.vn' -ForegroundColor Cyan
  Write-Host ''
  if ($PaymentStatus -eq 'READY (PILOT)') {
    Write-Host 'CoVie development environment is ready for pilot testing.' -ForegroundColor Green
  } else {
    Write-Host 'CoVie development environment is ready.' -ForegroundColor Green
  }
  Write-Host '========================================' -ForegroundColor Cyan
  Write-Host ''
  Write-Host "Logs: $stateDirectory"
  Write-Host 'Keep this terminal open. Press Ctrl+C to stop the services started by this session.'
  Write-Host 'Docker volumes and database data remain preserved.'
  Write-Host 'You can also stop this session with: pnpm dev:stop'
}

function Save-DevSession {
  param([switch]$RequestCloudflared)

  Invoke-WithDevSessionLock {
    $current = Read-DevSession $sessionPath
    if ($current.id -ne $session.id -or $current.stopping) {
      throw 'This CoVie dev session has been stopped.'
    }
    $session.cloudflared = $current.cloudflared
    if ($RequestCloudflared) {
      $session.cloudflared = @{ status = 'START_REQUESTED'; owned = $false }
    }
    Write-DevSession $sessionPath $session
  }
}

Set-Location $repositoryRoot
Import-LocalEnvironment $environmentFile
$pushSetup = Join-Path $repositoryRoot 'scripts/prepare-dev-push.mjs'
if ((Test-Path -LiteralPath $pushSetup) -and -not $env:COVIE_PUSH_KEY_FILE) {
  & node $pushSetup
  if ($LASTEXITCODE -ne 0) { throw 'Unable to prepare the local Web Push key.' }
}

if (-not (Test-Path $privateKey) -or -not (Test-Path $publicKey)) {
  throw "Missing local JWT keys. Generate them once with: & 'C:\Program Files\Git\bin\bash.exe' infra/scripts/generate-dev-jwt-keys.sh"
}

New-Item -ItemType Directory -Force -Path $stateDirectory | Out-Null
$env:COVIE_JWT_PRIVATE_KEY_PATH = $privateKey
$env:COVIE_JWT_PUBLIC_KEY_PATH = $publicKey
$env:SPRING_PROFILES_ACTIVE = 'local'
$env:SERVER_PORT = '8081'
$env:API_INTERNAL_BASE_URL = 'http://localhost:8081'
$env:NEXT_PUBLIC_APP_URL = 'http://localhost:3001'
$env:COVIE_PUBLIC_URL = $env:NEXT_PUBLIC_APP_URL
$env:COVIE_API_INTERNAL_URL = $env:API_INTERNAL_BASE_URL
$env:GOOGLE_OAUTH_REDIRECT_URI = "$env:COVIE_PUBLIC_URL/api/v1/auth/google/callback/google"
if (-not $env:REDIS_URL) { $env:REDIS_URL = 'redis://localhost:6380' }

$sessionPath = Join-Path $stateDirectory 'session.json'
$priorSession = Read-DevSession $sessionPath
if ($priorSession) {
  $priorOwner = Get-Process -Id $priorSession.ownerPid -ErrorAction SilentlyContinue
  if ($priorOwner -and $priorOwner.StartTime.ToUniversalTime().ToString('o') -eq $priorSession.ownerStartedAt) {
    throw 'A CoVie dev session is already running. Stop it with Ctrl+C or pnpm dev:stop.'
  }
  & (Join-Path $PSScriptRoot 'stop-dev.ps1') -SessionId $priorSession.id
}

foreach ($port in @(8081, 3001)) {
  if (Test-PortInUse $port) {
    $isReusable = $false
    if ($port -eq 8081 -and (Test-HttpOk 'http://localhost:8081/actuator/health')) {
      $isReusable = $true
    } elseif ($port -eq 3001 -and (Test-HttpOk 'http://localhost:3001/')) {
      $isReusable = $true
    }
    if (-not $isReusable) {
      throw "Port $port is already in use by an unrecognized service. Stop the old session first (Ctrl+C or pnpm dev:stop), then run pnpm dev again."
    }
  }
}

Initialize-JavaHome
$ownerStartedAt = (Get-Process -Id $PID).StartTime.ToUniversalTime().ToString('o')
$session = @{
  id = [guid]::NewGuid().ToString()
  ownerPid = $PID
  ownerStartedAt = $ownerStartedAt
  api = $null
  apiReused = $false
  web = $null
  webReused = $false
  bridge = $null
  bridgeReused = $false
  cloudflared = $null
  stopping = $false
}
Invoke-WithDevSessionLock {
  if (Read-DevSession $sessionPath) {
    throw 'A CoVie dev session already exists. Stop it with pnpm dev:stop.'
  }
  Write-DevSession $sessionPath $session
}

try {
  $watchdogPath = Join-Path $PSScriptRoot 'dev-watchdog.ps1'
  $watchdog = Start-Process powershell.exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$watchdogPath`"", '-OwnerProcessId', $PID, '-OwnerStartedAt', $ownerStartedAt, '-SessionId', $session.id) `
    -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $stateDirectory 'watchdog.log') `
    -RedirectStandardError (Join-Path $stateDirectory 'watchdog.error.log')

  # 1. Ensure Docker Desktop & Docker Engine
  $dockerState = Ensure-DockerDesktopReady

  # 2. Ensure Compose Services (PostgreSQL, Redis, MinIO)
  $composeState = Ensure-ComposeServicesReady

  # 3. Ensure API
  $apiHealth = 'http://localhost:8081/actuator/health'
  if (Test-PortInUse 8081) {
    if (Test-HttpOk $apiHealth) {
      Write-Host 'CoVie API is already healthy on http://localhost:8081. Reusing.' -ForegroundColor Green
      $session.apiReused = $true
    } else {
      throw 'Port 8081 is in use by a service that is not a healthy local CoVie API.'
    }
  } else {
    Write-Host 'Starting CoVie API on http://localhost:8081...'
    Initialize-JavaHome
    $api = Start-Process -FilePath (Join-Path $apiDirectory 'mvnw.cmd') `
      -ArgumentList @('-f', (Join-Path $apiDirectory 'pom.xml'), 'spring-boot:run') `
      -WorkingDirectory $apiDirectory -WindowStyle Hidden -PassThru `
      -RedirectStandardOutput (Join-Path $stateDirectory 'api.log') `
      -RedirectStandardError (Join-Path $stateDirectory 'api.error.log')
    Set-Content -LiteralPath (Join-Path $stateDirectory 'api.pid') -Value $api.Id
    $session.api = @{ pid = $api.Id; startedAt = $api.StartTime.ToUniversalTime().ToString('o') }
    $session.apiReused = $false
    Save-DevSession
    Wait-ForHealthyService 'API' $apiHealth 8081
  }

  # 4. Ensure Web
  $webUrl = 'http://localhost:3001/'
  if (Test-PortInUse 3001) {
    if (Test-HttpOk $webUrl) {
      Write-Host 'CoVie Web app is already healthy on http://localhost:3001. Reusing.' -ForegroundColor Green
      $session.webReused = $true
    } else {
      throw 'Port 3001 is in use by a service that is not a healthy CoVie web app.'
    }
  } else {
    Write-Host 'Starting CoVie web on http://localhost:3001...'
    $web = Start-IsolatedWebProcess { Start-Process -FilePath 'pnpm.cmd' -ArgumentList @('--dir', $repositoryRoot, 'web:dev') `
      -WorkingDirectory $repositoryRoot -WindowStyle Hidden -PassThru `
      -RedirectStandardOutput (Join-Path $stateDirectory 'web.log') `
      -RedirectStandardError (Join-Path $stateDirectory 'web.error.log') }
    Set-Content -LiteralPath (Join-Path $stateDirectory 'web.pid') -Value $web.Id
    $session.web = @{ pid = $web.Id; startedAt = $web.StartTime.ToUniversalTime().ToString('o') }
    $session.webReused = $false
    Save-DevSession
    Wait-ForHealthyService 'Web app' $webUrl 3001
  }

  # 5. Ensure payOS Bridge
  $bridgeState = Ensure-PayosBridgeReady

  # 6. Start or reuse the tunnel only when the local bridge is ready.
  $tunnelState = if ($bridgeState -eq 'READY') {
    $serviceState = Ensure-DevCloudflaredReady
    if ($serviceState -eq 'READY') {
      Test-CloudflareTunnel
    } else {
      Write-Warning "Cloudflared tunnel unavailable ($serviceState). Local API and web are available. See docs/operations/local-development.md."
      $serviceState
    }
  } else {
    'NOT_CHECKED (bridge unavailable)'
  }

  # 7. Test Webhook HTTPS
  $webhookState = if ($bridgeState -eq 'READY' -and $tunnelState -eq 'READY') {
    Test-WebhookHttpsReady
  } else {
    'NOT_CHECKED'
  }

  # 8. Test Payment Readiness
  $paymentState = Test-PaymentReadiness -WebhookStatus $webhookState -TunnelStatus $tunnelState -BridgeStatus $bridgeState

  # 9. Show Comprehensive Dashboard
  Show-DevStatusDashboard `
    -DockerDesktopStatus $dockerState.Desktop `
    -DockerEngineStatus $dockerState.Engine `
    -PostgresStatus $composeState.PostgreSQL `
    -RedisStatus $composeState.Redis `
    -MinioStatus $composeState.MinIO `
    -ApiStatus 'READY' `
    -WebStatus 'READY' `
    -BridgeStatus $bridgeState `
    -TunnelStatus $tunnelState `
    -WebhookStatus $webhookState `
    -PaymentStatus $paymentState

  # Main supervision loop
  $bridgeRestarts = 0
  $bridgeScript = Join-Path $repositoryRoot '.local/payos-live/bridge.mjs'

  while ($true) {
    Start-Sleep -Seconds 2
    $current = Read-DevSession $sessionPath
    if ($current.id -ne $session.id -or $current.stopping) { break }

    foreach ($childName in @('api', 'web')) {
      $child = $session.$childName
      $reused = $session."$($childName)Reused"
      if ($child -and -not $reused) {
        $running = Get-Process -Id $child.pid -ErrorAction SilentlyContinue
        if (-not $running -or $running.StartTime.ToUniversalTime().ToString('o') -ne $child.startedAt) {
          throw "CoVie $childName process stopped unexpectedly. Shutting down the dev session."
        }
      }
    }

    # Supervise bridge process if launcher created it
    if ($session.bridge -and -not $session.bridgeReused) {
      $bProc = Get-Process -Id $session.bridge.pid -ErrorAction SilentlyContinue
      if (-not $bProc -or $bProc.StartTime.ToUniversalTime().ToString('o') -ne $session.bridge.startedAt) {
        if ($bridgeRestarts -lt 3) {
          $bridgeRestarts++
          Write-Warning "payOS bridge process stopped unexpectedly. Restarting (attempt $bridgeRestarts of 3)..."
          $bridgeLog = Join-Path $stateDirectory 'bridge.log'
          $bridgeErr = Join-Path $stateDirectory 'bridge.error.log'
          $bridge = Start-Process -FilePath 'node.exe' -ArgumentList @("`"$bridgeScript`"") `
            -WorkingDirectory $repositoryRoot -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput $bridgeLog -RedirectStandardError $bridgeErr
          Set-Content -LiteralPath (Join-Path $stateDirectory 'bridge.pid') -Value $bridge.Id
          $session.bridge = @{ pid = $bridge.Id; startedAt = $bridge.StartTime.ToUniversalTime().ToString('o') }
          Save-DevSession
          Start-Sleep -Seconds 1
        } else {
          throw 'payOS bridge process failed repeatedly after 3 restart attempts. Shutting down the dev session.'
        }
      }
    }
  }
} finally {
  & (Join-Path $PSScriptRoot 'stop-dev.ps1') -SessionId $session.id -KeepDataContainers
}
