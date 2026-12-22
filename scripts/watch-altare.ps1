[CmdletBinding()]
param([switch]$Install,[switch]$SelfTest)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'CoVie\Monitor'
$name = 'CoVie Demo HTTPS'
function Get-CoVieTransition([int]$Failures,[bool]$Healthy) {
    if ($Healthy) {
        if ($Failures -ge 2) { return 'Recovered' }
        return 'Healthy'
    }
    if ($Failures -eq 1) { return 'Down' }
    return 'Retry'
}
if ($SelfTest) {
    if ((Get-CoVieTransition 0 $false) -ne 'Retry' -or (Get-CoVieTransition 1 $false) -ne 'Down' -or
        (Get-CoVieTransition 2 $false) -ne 'Retry' -or (Get-CoVieTransition 2 $true) -ne 'Recovered' -or
        (Get-CoVieTransition 1 $true) -ne 'Healthy') { throw 'Unexpected transition' }
    Write-Output 'Monitor transitions OK'
    return
}
New-Item -Path $root -ItemType Directory -Force | Out-Null
if ($Install) {
    $target = Join-Path $root 'watch-altare.ps1'
    Copy-Item -LiteralPath $PSCommandPath -Destination $target
    $action = New-ScheduledTaskAction -Execute "$PSHOME\powershell.exe" -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File "' + $target + '"')
    $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
    $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 2) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    $user = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $user -Force | Out-Null
    Start-ScheduledTask -TaskName $name
    return
}
$file = Join-Path $root 'status.json'
$count = 0
if (Test-Path -LiteralPath $file) { $count = [int](Get-Content -Raw -LiteralPath $file | ConvertFrom-Json).failures }
$healthy = $false
$path = '/'
try {
    foreach ($path in @('/','/api/v1/health','/api/v1/auth/google/status')) {
        $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 15 -MaximumRedirection 0 -Uri ('https://covie.tanbui.io.vn' + $path)
        if ($r.StatusCode -ne 200) { throw 'HTTP' }
        if ($path -eq '/' -and $r.Content -notmatch 'CoVie') { throw 'Storefront' }
        if ($path -like '/api/*' -and $r.Headers['Content-Type'] -notmatch 'application/json') { throw 'API' }
        if ($path -like '*/google/status' -and (ConvertFrom-Json $r.Content).configured -ne $true) { throw 'Google' }
    }
    $healthy = $true
    $path = ''
} catch { $healthy = $false }
$event = Get-CoVieTransition $count $healthy
if ($healthy) { $count = 0 } else { $count++ }
@{checked=(Get-Date).ToUniversalTime().ToString('o'); failures=$count; event=$event; path=$path} | ConvertTo-Json | Set-Content -LiteralPath "$file.tmp"
Move-Item -LiteralPath "$file.tmp" -Destination $file -Force
if ($event -in 'Down','Recovered') {
    Add-Content -LiteralPath (Join-Path $root 'events.log') -Value "$(Get-Date -Format o) $event $path"
    Add-Type -AssemblyName System.Windows.Forms
    $icon = New-Object System.Windows.Forms.NotifyIcon
    try {
        $icon.Icon = [System.Drawing.SystemIcons]::Information
        $icon.Visible = $true
        $icon.ShowBalloonTip(10000,'CoVie demo',"covie.tanbui.io.vn - $event $path",[System.Windows.Forms.ToolTipIcon]::Info)
        Start-Sleep -Seconds 12
    } finally { $icon.Dispose() }
}
Write-Output $event
if (!$healthy) { exit 1 }
