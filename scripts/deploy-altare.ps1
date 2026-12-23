[CmdletBinding()]
param([ValidatePattern('^[0-9]+$')][string]$RunId)
$ErrorActionPreference = 'Stop'
$knownHosts = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../.local/dev/altare-known-hosts') -ErrorAction Stop).Path.Replace('\', '/')
$pinOption = 'UserKnownHostsFile="' + $knownHosts + '"'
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
$target = 'root@us-dal03.altare.global'
$opts = @('-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o',$pinOption,'-o','UpdateHostKeys=no','-i',"$HOME\.ssh\covie_altare")
$remote = "/opt/covie/releases/$rev"
$files = @('api.jar','web.tgz','SHA256SUMS') | ForEach-Object { Join-Path $temp $_ }
foreach ($file in $files[0..1]) {
    $digest = (Get-FileHash -LiteralPath $file).Hash
    if ((Get-Content -LiteralPath $files[2]) -notcontains "$digest  $(Split-Path $file -Leaf)") { throw 'Artifact digest mismatch.' }
}
# The operator-driven SCP path must check space BEFORE uploading as well.
[long]$packedBytes = ($files | ForEach-Object { (Get-Item -LiteralPath $_).Length } | Measure-Object -Sum).Sum
& ssh.exe @opts -p 26892 $target "cd /opt/covie && python3 ./altare_space.py --before-upload $packedBytes && umask 077 && mkdir $remote"
if ($LASTEXITCODE -ne 0) { throw 'Pre-upload storage guard held or release directory could not be reserved. Nothing uploaded.' }
& scp.exe @opts -P 26892 @files "$target`:$remote/"
if ($LASTEXITCODE -ne 0) { throw 'Upload failed.' }
& ssh.exe @opts -p 26892 $target "cd /opt/covie && bash release.sh $rev"
if ($LASTEXITCODE -ne 0) { throw 'Release failed. Check Supervisor and recovery status.' }
& "$PSScriptRoot\altare-demo.ps1"
