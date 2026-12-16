$ErrorActionPreference = 'Stop'

Write-Host '1. Checking Web App (http://localhost:3000)...'
$web = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost:3000' -TimeoutSec 5
Write-Host "   Web status: $($web.StatusCode)"
if ($web.StatusCode -ne 200) { throw 'Web status is not 200' }

Write-Host '2. Checking API Health (http://localhost:8081/actuator/health)...'
$api = Invoke-RestMethod -Uri 'http://localhost:8081/actuator/health' -TimeoutSec 5
Write-Host "   API status: $($api.status)"
if ($api.status -ne 'UP') { throw 'API is not UP' }

Write-Host '3. Checking Payment Creation Metric...'
$metric = Invoke-RestMethod -Uri 'http://localhost:8081/actuator/metrics/covie.billing.payment.creation.enabled' -TimeoutSec 5
$gauge = $metric.measurements[0].value
Write-Host "   Payment creation gauge: $gauge"
if ($gauge -ne 1) { throw 'Payment creation gauge is not 1' }

Write-Host '4. Checking Bridge on 18889...'
$reqBridge = [System.Net.HttpWebRequest]::Create('http://127.0.0.1:18889/seller/billing/return')
$reqBridge.AllowAutoRedirect = $false
$respBridge = $reqBridge.GetResponse()
$bridgeStatus = [int]$respBridge.StatusCode
$bridgeLoc = $respBridge.Headers['Location']
$respBridge.Close()
Write-Host "   Bridge status: $bridgeStatus, Location: $bridgeLoc"
if ($bridgeStatus -ne 302 -or $bridgeLoc -notmatch '/seller/billing/return') {
  throw 'Bridge response does not match 302 redirect'
}

Write-Host '5. Checking Cloudflare Tunnel HTTPS route...'
$reqTunnel = [System.Net.HttpWebRequest]::Create('https://payos-covie.builehoangtan.id.vn/seller/billing/return')
$reqTunnel.AllowAutoRedirect = $false
$respTunnel = $reqTunnel.GetResponse()
$tunnelStatus = [int]$respTunnel.StatusCode
$tunnelLoc = $respTunnel.Headers['Location']
$respTunnel.Close()
Write-Host "   Tunnel status: $tunnelStatus, Location: $tunnelLoc"
if ($tunnelStatus -ne 302 -or $tunnelLoc -notmatch '/seller/billing/return') {
  throw 'Tunnel response does not match 302 redirect'
}

Write-Host '6. Checking Webhook Signature Probe through Cloudflare Tunnel...'
$hookProbeStatus = 0
try {
  $reqHook = [System.Net.HttpWebRequest]::Create('https://payos-covie.builehoangtan.id.vn/api/v1/billing/webhooks/payos')
  $reqHook.Method = 'POST'
  $reqHook.ContentType = 'application/json'
  $bytes = [System.Text.Encoding]::UTF8.GetBytes('{"data":{},"signature":"invalid_probe"}')
  $reqHook.ContentLength = $bytes.Length
  $s = $reqHook.GetRequestStream()
  $s.Write($bytes, 0, $bytes.Length)
  $s.Close()
  $respHook = $reqHook.GetResponse()
  $hookProbeStatus = [int]$respHook.StatusCode
  $respHook.Close()
} catch [System.Net.WebException] {
  if ($_.Exception -and $_.Exception.Response) {
    $hookProbeStatus = [int]$_.Exception.Response.StatusCode
    $_.Exception.Response.Close()
  }
}
Write-Host "   Webhook probe status: $hookProbeStatus"
if ($hookProbeStatus -ne 401) {
  throw "Expected Webhook probe status 401 Unauthorized, got $hookProbeStatus"
}

Write-Host ''
Write-Host 'ALL LIVE ENDPOINTS AND SERVICES VERIFIED SUCCESSFULLY!' -ForegroundColor Green
