$ErrorActionPreference = 'Stop'

$repositoryRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$scriptPath = Join-Path $repositoryRoot 'scripts/dev.ps1'

$tokens = $null
$parseErrors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($scriptPath, [ref]$tokens, [ref]$parseErrors)
if ($parseErrors.Count -gt 0) {
  throw "Expected scripts/dev.ps1 to parse successfully: $($parseErrors[0].Message)"
}

function Load-Function($name) {
  $fn = $ast.Find({
    param($node)
    $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name
  }, $true)
  if ($null -eq $fn) { throw "Expected scripts/dev.ps1 to define $name." }
  $decl = $fn.Extent.Text -replace '^function\s+', 'function script:'
  . ([scriptblock]::Create($decl))
}

Load-Function 'Test-BridgeHealth'
Load-Function 'Test-PaymentReadiness'
Load-Function 'Show-DevStatusDashboard'

# Exercise the bridge response contract on an ephemeral loopback port.
$fixtureDirectory = Join-Path $repositoryRoot ('.local/dev-bridge-tests/' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $fixtureDirectory -Force | Out-Null
$bridgeScript = Join-Path $fixtureDirectory 'bridge.mjs'
$portFile = Join-Path $fixtureDirectory 'bridge.port'
@'
import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
const server = createServer((request, response) => {
  if (request.url === '/seller/billing/return') {
    response.writeHead(302, { Location: 'http://localhost:3000/seller/billing/return' });
  } else {
    response.writeHead(404);
  }
  response.end();
});
server.listen(0, '127.0.0.1', () => writeFileSync('bridge.port', String(server.address().port)));
'@ | Set-Content -LiteralPath $bridgeScript
$bridgeProc = Start-Process -FilePath 'node.exe' -ArgumentList 'bridge.mjs' -WorkingDirectory $fixtureDirectory -WindowStyle Hidden -PassThru
try {
  $port = 0
  foreach ($attempt in 1..50) {
    if ((Test-Path -LiteralPath $portFile) -and [int]::TryParse([IO.File]::ReadAllText($portFile), [ref]$port)) { break }
    if ($bridgeProc.HasExited) { throw 'Bridge HTTP fixture exited before listening.' }
    Start-Sleep -Milliseconds 100
  }
  if (-not $port) { throw 'Bridge HTTP fixture did not report its port.' }
  $healthy = Test-BridgeHealth "http://127.0.0.1:$port"
  if (-not $healthy) {
    throw 'Expected Test-BridgeHealth to accept the bridge redirect.'
  }
} finally {
  if ($bridgeProc -and -not $bridgeProc.HasExited) {
    Stop-Process -Id $bridgeProc.Id -Force -ErrorAction SilentlyContinue
    $bridgeProc.WaitForExit()
  }
}

# Probe the same port after the fixture exits.
$unhealthy = Test-BridgeHealth "http://127.0.0.1:$port"
if ($unhealthy) {
  throw 'Expected Test-BridgeHealth to return false for non-listening port.'
}

# 3. Test Test-PaymentReadiness logic
$origPayos = [Environment]::GetEnvironmentVariable('PAYOS_PAYMENT_ENABLED', 'Process')
$origRelease = [Environment]::GetEnvironmentVariable('COVIE_BILLING_RELEASE_APPROVED', 'Process')

try {
  # When disabled:
  [Environment]::SetEnvironmentVariable('PAYOS_PAYMENT_ENABLED', 'false', 'Process')
  [Environment]::SetEnvironmentVariable('COVIE_BILLING_RELEASE_APPROVED', 'false', 'Process')
  $resDisabled = Test-PaymentReadiness -WebhookStatus 'READY' -TunnelStatus 'READY' -BridgeStatus 'READY'
  if ($resDisabled -ne 'DISABLED') {
    throw "Expected DISABLED when flags are false, got: $resDisabled"
  }

  # When enabled but webhook not ready:
  [Environment]::SetEnvironmentVariable('PAYOS_PAYMENT_ENABLED', 'true', 'Process')
  [Environment]::SetEnvironmentVariable('COVIE_BILLING_RELEASE_APPROVED', 'true', 'Process')
  $resNotReady = Test-PaymentReadiness -WebhookStatus 'FAILED' -TunnelStatus 'READY' -BridgeStatus 'READY'
  if ($resNotReady -ne 'NOT_READY') {
    throw "Expected NOT_READY when webhook is FAILED, got: $resNotReady"
  }
} finally {
  [Environment]::SetEnvironmentVariable('PAYOS_PAYMENT_ENABLED', $origPayos, 'Process')
  [Environment]::SetEnvironmentVariable('COVIE_BILLING_RELEASE_APPROVED', $origRelease, 'Process')
}

# 4. Test Show-DevStatusDashboard renders expected table
$stateDirectory = Join-Path $repositoryRoot '.local/dev'
$output = (& {
  Show-DevStatusDashboard `
    -DockerDesktopStatus 'READY' `
    -DockerEngineStatus 'READY' `
    -PostgresStatus 'READY' `
    -RedisStatus 'READY' `
    -MinioStatus 'READY' `
    -ApiStatus 'READY' `
    -WebStatus 'READY' `
    -BridgeStatus 'READY' `
    -TunnelStatus 'READY' `
    -WebhookStatus 'READY' `
    -PaymentStatus 'READY (PILOT)'
} *>&1 | Out-String)

foreach ($expected in @('CoVie DEV STATUS', 'Docker Desktop', 'Docker Engine', 'PostgreSQL', 'Redis', 'MinIO', 'Backend API', 'Frontend Web', 'payOS Bridge', 'Cloudflare Tunnel', 'Webhook HTTPS', 'Real Payment', 'http://localhost:3000', 'https://payos-covie.builehoangtan.id.vn')) {
  if ($output -notmatch [regex]::Escape($expected)) {
    throw "Expected dashboard to include '$expected'."
  }
}

Write-Host 'PASS: dev-bridge.test.ps1 - Bridge healthcheck, payment readiness decision matrix, and dashboard output verified.'
