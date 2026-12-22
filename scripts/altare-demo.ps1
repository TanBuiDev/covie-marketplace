[CmdletBinding()]
param([switch]$Start)
$ErrorActionPreference = 'Stop'
$key = Join-Path $HOME '.ssh/covie_altare'
if (-not (Test-Path -LiteralPath $key -PathType Leaf)) { throw 'Missing Altare SSH identity.' }
$remote = 'cd /opt/covie && ./ctl status'
if ($Start) {
    $remote = 'cd /opt/covie && flock -w 15 -o .startup.lock ./start || exit 1; for i in $(seq 1 75); do if ./ctl status >/dev/null && curl -fsS -o /dev/null --max-time 3 http://127.0.0.1:8081/api/v1/health 2>/dev/null; then ./ctl status; exit $?; fi; sleep 2; done; ./ctl status; exit 1'
}
& ssh.exe -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=12 -i $key -p 25819 root@us-pdx04.altare.global $remote
if ($LASTEXITCODE -ne 0) { throw 'Check Altare power state, SSH and Supervisor.' }
$origin = 'https://covie.tanbui.io.vn'
foreach ($path in @('/', '/api/v1/health', '/api/v1/catalog/items?limit=2&lat=10.841&lng=106.83', '/sw.js')) {
    $result = Invoke-WebRequest -UseBasicParsing -Uri ($origin + $path) -TimeoutSec 20
    if ($result.StatusCode -ne 200) { throw "Unexpected response for $path" }
    if ($path -like '/api/*' -and $result.Headers['Content-Type'] -notmatch 'application/json') {
        throw "Unexpected API content for $path"
    }
    if ($path.StartsWith('/api/v1/catalog/') -and -not ($result.Content | ConvertFrom-Json).page.items) {
        throw 'No demo catalog results.'
    }
    Write-Output "HTTP 200 $path"
}
& node (Join-Path $PSScriptRoot 'ops-check.mjs') $origin
if ($LASTEXITCODE -ne 0) { throw 'Demo PWA or Google authorization check failed.' }
