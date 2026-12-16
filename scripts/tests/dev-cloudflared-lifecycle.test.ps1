$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$pnpmCommand = (Get-Command pnpm.cmd -CommandType Application | Select-Object -First 1).Source
$fixtureRoot = Join-Path $projectRoot ('.local/dev-cloudflared-tests/' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $fixtureRoot -Force | Out-Null
. (Join-Path $projectRoot 'scripts/dev-session.ps1')

function Wait-Fixture {
  param([scriptblock]$Condition, [string]$Description)

  $clock = [Diagnostics.Stopwatch]::StartNew()
  do {
    if (& $Condition) { return }
    Start-Sleep -Milliseconds 100
  } while ($clock.Elapsed.TotalSeconds -lt 25)
  throw "Timed out waiting for $Description. Fixture logs: $caseRoot"
}

function Read-Trace {
  if (Test-Path $tracePath) { (Get-Content -LiteralPath $tracePath) -join ',' }
}

$consoleSignalPath = Join-Path $fixtureRoot 'console-signal.ps1'
@'
param([int]$Owner, [int]$TestRunner, [switch]$Close)
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class FixtureConsole {
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool FreeConsole();
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool AttachConsole(int process);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern uint GetConsoleProcessList(int[] processes, uint count);
    [DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool SetConsoleCtrlHandler(IntPtr handler, bool add);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool GenerateConsoleCtrlEvent(uint signal, uint group);
    [DllImport("user32.dll", SetLastError = true)] public static extern bool PostMessage(IntPtr window, uint message, IntPtr param, IntPtr data);
}
"@
$null = [FixtureConsole]::FreeConsole()
if (-not [FixtureConsole]::AttachConsole($Owner)) { throw 'Could not attach to the fixture console.' }
$attached = New-Object int[] 32
$count = [FixtureConsole]::GetConsoleProcessList($attached, $attached.Length)
if ($count -eq 0 -or $count -gt $attached.Length -or $attached -contains $TestRunner -or $attached -notcontains $Owner) {
  throw 'The target is not an isolated fixture console.'
}
if ($Close) {
  $window = [FixtureConsole]::GetConsoleWindow()
  # Detach the sender before posting the same message as the title-bar X.
  $null = [FixtureConsole]::FreeConsole()
  if ($window -eq [IntPtr]::Zero -or -not [FixtureConsole]::PostMessage($window, 0x0010, 0, 0)) {
    throw 'Could not send WM_CLOSE to the fixture console window.'
  }
} else {
  if (-not [FixtureConsole]::SetConsoleCtrlHandler([IntPtr]::Zero, $true) -or
      -not [FixtureConsole]::GenerateConsoleCtrlEvent(0, 0)) { throw 'Could not send Ctrl+C to the fixture console.' }
  Start-Sleep -Milliseconds 500
}
'@ | Set-Content -LiteralPath $consoleSignalPath

function Invoke-CloudflaredFixture {
  param(
    [string]$Name, [string]$Initial, [string]$Exit,
    [string]$ExpectedTunnel = 'READY', [int]$StartCode = 0, [int]$PendingSeconds = 1
  )

  $caseRoot = Join-Path $fixtureRoot $Name
  $scripts = Join-Path $caseRoot 'scripts'
  $stateDirectory = Join-Path $caseRoot '.local/dev'
  $sessionPath = Join-Path $stateDirectory 'session.json'
  $tracePath = Join-Path $caseRoot 'trace.log'
  foreach ($dir in @($scripts, $stateDirectory, (Join-Path $caseRoot 'infra/secrets/dev'), (Join-Path $caseRoot '.local/payos-live'))) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
  }
  Copy-Item (Join-Path $projectRoot 'scripts/dev*.ps1'), (Join-Path $projectRoot 'scripts/stop-dev.ps1') $scripts
  Copy-Item (Join-Path $projectRoot 'package.json') $caseRoot
  'PAYOS_PAYMENT_ENABLED=false', 'COVIE_BILLING_RELEASE_APPROVED=false' | Set-Content (Join-Path $caseRoot '.env.local')
  foreach ($key in @('private', 'public')) {
    'fixture only' | Set-Content (Join-Path $caseRoot "infra/secrets/dev/jwt-$key.pem")
  }
  if ($Name -ne 'no-bridge') { 'fixture only' | Set-Content (Join-Path $caseRoot '.local/payos-live/bridge.mjs') }
  @{ Initial = $Initial; Exit = $Exit; StartCode = $StartCode; PendingSeconds = $PendingSeconds } |
    ConvertTo-Json | Set-Content (Join-Path $caseRoot 'settings.json')

  # Replace external dependencies in an isolated copy. The launcher, watchdog
  # and cleanup still run in separate Windows PowerShell processes.
  $cloudflaredPath = Join-Path $scripts 'dev-cloudflared.ps1'
  @'
$script:fixtureRoot = Split-Path -Parent $PSScriptRoot
$script:fixtureSettings = Get-Content (Join-Path $fixtureRoot 'settings.json') -Raw | ConvertFrom-Json
function Add-FixtureTrace($Entry) { Add-Content -LiteralPath (Join-Path $fixtureRoot 'trace.log') -Value $Entry }
function Get-DevCloudflaredService {
  if ($fixtureSettings.Initial -eq 'Missing') { return }
  $beginFile = Join-Path $fixtureRoot 'start-time'
  $state = if (Test-Path (Join-Path $fixtureRoot 'service-stopped')) {
    'Stopped'
  } elseif (Test-Path $beginFile) {
    $begin = [long](Get-Content $beginFile)
    if ([datetime]::UtcNow.Ticks -lt $begin + [timespan]::FromSeconds($fixtureSettings.PendingSeconds).Ticks) {
      'StartPending'
    } else { 'Running' }
  } elseif ($fixtureSettings.Initial -eq 'Disabled') { 'Stopped' } else { $fixtureSettings.Initial }
  $mode = if ($fixtureSettings.Initial -eq 'Disabled') { 'Disabled' } else { 'Manual' }
  [pscustomobject]@{ Status = $state; StartType = $mode }
}
function Invoke-DevCloudflaredControl($Action) {
  if ($Action -eq 'start') {
    $current = Read-DevSession (Join-Path $fixtureRoot '.local/dev/session.json')
    if (-not $current.cloudflared.owned) { throw 'Start request lacked a persisted ownership record.' }
    if ($fixtureSettings.StartCode -in @(0, 1056)) {
      [datetime]::UtcNow.Ticks | Set-Content (Join-Path $fixtureRoot 'start-time')
    }
    Add-FixtureTrace start
    if ($fixtureSettings.Exit -eq 'close') { Start-Sleep -Seconds 6 }
    return $fixtureSettings.StartCode
  }
  if ((Get-DevCloudflaredService).Status -ne 'Running') { throw 'Cleanup requested stop before the service became controllable.' }
  'stopped' | Set-Content (Join-Path $fixtureRoot 'service-stopped')
  Add-FixtureTrace stop
  return 0
}
function docker {
  if (($args -join ' ') -notmatch 'compose.local.restore.yml stop$') { throw 'Unexpected Docker command in fixture.' }
  Add-FixtureTrace docker-stop
  $global:LASTEXITCODE = 0
}
'@ | Add-Content -LiteralPath $cloudflaredPath
  $launcherPath = Join-Path $scripts 'dev.ps1'
  $launcher = Get-Content -LiteralPath $launcherPath -Raw
  $entry = 'Set-Location $repositoryRoot'
  if (-not $launcher.Contains($entry)) { throw 'Could not find launcher entry point for fixture boundary overrides.' }
  $overrides = @'
function Initialize-JavaHome {}
function Ensure-DockerDesktopReady { @{Desktop='READY';Engine='READY'} }
function Ensure-ComposeServicesReady { @{PostgreSQL='READY';Redis='READY';MinIO='READY'} }
function Test-PortInUse { $true }
function Test-HttpOk { $true }
function Test-BridgeHealth { $true }
function Test-CloudflareTunnel {
  if ((Get-DevCloudflaredService).Status -ne 'Running') { throw 'HTTPS probe ran before Cloudflared was ready.' }
  Add-FixtureTrace tunnel
  'READY'
}
function Test-WebhookHttpsReady {
  Add-FixtureTrace webhook
  if ($fixtureSettings.Exit -eq 'error') { throw 'Injected failure after Cloudflared startup.' }
  'READY'
}
function Invoke-RestMethod {}
'@
  $launcher.Replace($entry, ($overrides + [Environment]::NewLine + $entry)) | Set-Content -LiteralPath $launcherPath

  $out = Join-Path $caseRoot 'launcher.log'
  $err = Join-Path $caseRoot 'launcher.error.log'
  $runner = Start-Process cmd.exe -ArgumentList ('/d /c ""{0}" --config.verify-deps-before-run=false run dev"' -f $pnpmCommand) -WorkingDirectory $caseRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $out -RedirectStandardError $err
  $devOwner = $null
  try {
    Wait-Fixture { Read-DevSession $sessionPath } 'launcher session'
    $session = Read-DevSession $sessionPath
    $devOwner = Get-Process -Id $session.ownerPid
    if ($Exit -eq 'close') {
      Wait-Fixture { (Read-Trace) -eq 'start' } 'in-flight service start'
    } elseif ($Exit -ne 'error') {
      Wait-Fixture {
        $output = Get-Content $out -Raw
        $output -match "(?m)^Cloudflare Tunnel +$([regex]::Escape($ExpectedTunnel))" -and
          $output -match '(?m)^Backend API +READY' -and $output -match '(?m)^Frontend Web +READY' -and
          $output -like '*CoVie development environment is ready.*'
      } 'dashboard'
      $current = Read-DevSession $sessionPath
      $expectOwned = $Initial -eq 'Stopped' -and $StartCode -eq 0 -and $Name -ne 'no-bridge'
      if ([bool]$current.cloudflared.owned -ne $expectOwned) { throw "Incorrect session ownership for $Name." }
    }
    if ($Exit -in @('ctrl-c', 'close')) {
      $closeArg = if ($Exit -eq 'close') { '-Close' } else { '' }
      $signalArgs = '-NoProfile -ExecutionPolicy Bypass -File "{0}" -Owner {1} -TestRunner {2} {3}' -f $consoleSignalPath, $devOwner.Id, $PID, $closeArg
      $sender = Start-Process powershell.exe -ArgumentList $signalArgs -WindowStyle Hidden -Wait -PassThru -RedirectStandardError (Join-Path $caseRoot 'console.error.log')
      if ($sender.ExitCode -ne 0) { throw "Console signal failed. Fixture logs: $caseRoot" }
    } elseif ($Exit -eq 'explicit') {
      Push-Location $caseRoot
      try {
        & $pnpmCommand --config.verify-deps-before-run=false run dev:stop
        if ($LASTEXITCODE -ne 0) { throw 'Fixture pnpm dev:stop failed.' }
      } finally { Pop-Location }
    }
    Wait-Fixture { -not (Test-Path -LiteralPath $sessionPath) } 'session cleanup'
    if ($Exit -eq 'close' -and (Get-Content (Join-Path $stateDirectory 'watchdog.log') -Raw) -notlike '*Stopped session-owned Cloudflared*') {
      throw 'Watchdog must finish Cloudflared cleanup after the console closes during start.'
    }
    if ($Exit -eq 'error') {
      Wait-Fixture { (Get-Content $err -Raw) -like '*Injected failure after Cloudflared startup*' } 'post-start failure'
    }
    $expectedTrace = @()
    if ($Initial -eq 'Stopped' -and $Name -ne 'no-bridge') { $expectedTrace += 'start' }
    if ($ExpectedTunnel -eq 'READY' -and $Exit -ne 'close') { $expectedTrace += 'tunnel', 'webhook' }
    if ($Initial -eq 'Stopped' -and $StartCode -eq 0 -and $Name -ne 'no-bridge') { $expectedTrace += 'stop' }
    if ($Exit -eq 'explicit') { $expectedTrace += 'docker-stop' }
    if ([string](Read-Trace) -ne ($expectedTrace -join ',')) { throw ('Unexpected trace for {0}: {1}' -f $Name, (Read-Trace)) }
    Write-Host "PASS: $Name"
  } finally {
    foreach ($process in @($devOwner, $runner)) {
      if ($process -and -not $process.HasExited) { Stop-Process -InputObject $process -Force -ErrorAction SilentlyContinue }
    }
  }
}

Invoke-CloudflaredFixture 'owned-ctrl-c' 'Stopped' 'ctrl-c'
Invoke-CloudflaredFixture 'owned-explicit-stop' 'Stopped' 'explicit'
Invoke-CloudflaredFixture 'borrowed-explicit-stop' 'Running' 'explicit'
Invoke-CloudflaredFixture 'external-start-wins' 'Stopped' 'explicit' -StartCode 1056
Invoke-CloudflaredFixture 'owner-error' 'Stopped' 'error'
Invoke-CloudflaredFixture 'close-during-start' 'Stopped' 'close' -PendingSeconds 8
Invoke-CloudflaredFixture 'missing-service' 'Missing' 'explicit' -ExpectedTunnel 'NOT_INSTALLED'
Invoke-CloudflaredFixture 'disabled-service' 'Disabled' 'explicit' -ExpectedTunnel 'SERVICE_DISABLED'
Invoke-CloudflaredFixture 'start-access-denied' 'Stopped' 'explicit' -ExpectedTunnel 'START_ACCESS_DENIED' -StartCode 5
Invoke-CloudflaredFixture 'start-timeout' 'Stopped' 'explicit' -ExpectedTunnel 'START_TIMEOUT' -PendingSeconds 19
Invoke-CloudflaredFixture 'no-bridge' 'Stopped' 'explicit' -ExpectedTunnel 'NOT_CHECKED (bridge unavailable)'
