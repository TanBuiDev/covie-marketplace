[CmdletBinding()]
param([ValidatePattern('^[0-9]+$')][string]$RunId)
$ErrorActionPreference = 'Stop'
$repo = 'TanBuiDev/covie-marketplace'
$rev = gh api "repos/$repo/commits/main" --jq '.sha'
if ($LASTEXITCODE -ne 0 -or $rev -cnotmatch '^[a-f0-9]{40}$') { throw 'Cannot verify GitHub main.' }
$head = git rev-parse HEAD
if ($LASTEXITCODE -ne 0 -or $head -ne $rev) { throw 'Review and sync the GitHub main revision first.' }
$migration = git ls-tree --name-only $rev -- apps/api/src/main/resources/db/migration/future/V050__merchant_deals.sql
if (!$migration) { throw 'GitHub main is behind the V050 demo. Deployment blocked.' }
if (!$RunId) { Write-Output "Preflight only. Use the reviewed Altare demo bundle run for $rev."; return }
$run = gh api "repos/$repo/actions/runs/$RunId" | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $run.head_sha -ne $rev -or $run.head_branch -ne 'main' -or
    $run.head_repository.full_name -ne $repo -or $run.event -ne 'workflow_dispatch' -or
    $run.path -ne '.github/workflows/altare-demo.yml' -or $run.conclusion -ne 'success') { throw 'Unexpected build provenance.' }
$temp = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
gh run download $RunId --repo $repo --name "demo-$rev" --dir $temp
if ($LASTEXITCODE -ne 0) { throw 'Download failed' }
$target = 'root@us-pdx04.altare.global'
$opts = @('-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-i',"$HOME\.ssh\covie_altare")
$remote = "/opt/covie/releases/$rev"
$files = @('api.jar','web.tgz','SHA256SUMS') | ForEach-Object { Join-Path $temp $_ }
foreach ($file in $files[0..1]) {
    $digest = (Get-FileHash -LiteralPath $file).Hash
    if ((Get-Content -LiteralPath $files[2]) -notcontains "$digest  $(Split-Path $file -Leaf)") { throw 'Artifact digest mismatch.' }
}
& ssh.exe @opts -p 25819 $target "umask 077 && mkdir $remote"
if ($LASTEXITCODE -ne 0) { throw 'Cannot reserve release directory.' }
& scp.exe @opts -P 25819 @files "$target`:$remote/"
if ($LASTEXITCODE -ne 0) { throw 'Upload failed.' }
& ssh.exe @opts -p 25819 $target "cd /opt/covie && bash release.sh $rev"
if ($LASTEXITCODE -ne 0) { throw 'Release failed. Check Supervisor and recovery status.' }
& "$PSScriptRoot\altare-demo.ps1"
