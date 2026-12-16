$ErrorActionPreference = 'Stop'

$repositoryRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$scriptPath = Join-Path $repositoryRoot 'scripts/dev.ps1'

$tokens = $null
$parseErrors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($scriptPath, [ref]$tokens, [ref]$parseErrors)
if ($parseErrors.Count -gt 0) {
  throw "Expected scripts/dev.ps1 to parse successfully: $($parseErrors[0].Message)"
}

# 1. Extract Find-DockerDesktop
$findDockerDesktopAst = $ast.Find({
  param($node)
  $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Find-DockerDesktop'
}, $true)
if ($null -eq $findDockerDesktopAst) {
  throw 'Expected scripts/dev.ps1 to define Find-DockerDesktop.'
}
. ([scriptblock]::Create($findDockerDesktopAst.Extent.Text))

$fixture = Join-Path $repositoryRoot ('.local/dev-docker-tests/' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $fixture -Force | Out-Null
$desktop = Join-Path $fixture 'Docker Desktop.exe'
New-Item -ItemType File -Path $desktop | Out-Null
function Get-Command {
  param($Name, $ErrorAction)
  if ($Name -eq 'docker') { [pscustomobject]@{ Source = Join-Path $fixture 'docker.exe' } }
}
function Test-Path {
  param($LiteralPath)
  return $LiteralPath -eq $desktop -and (Microsoft.PowerShell.Management\Test-Path -LiteralPath $LiteralPath)
}

$path = Find-DockerDesktop
if ($path -ne $desktop) {
  throw 'Expected Find-DockerDesktop to locate Docker Desktop executable on Windows.'
}

# 2. Extract Ensure-DockerDesktopReady
$ensureDockerReadyAst = $ast.Find({
  param($node)
  $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Ensure-DockerDesktopReady'
}, $true)
if ($null -eq $ensureDockerReadyAst) {
  throw 'Expected scripts/dev.ps1 to define Ensure-DockerDesktopReady.'
}
. ([scriptblock]::Create($ensureDockerReadyAst.Extent.Text))

# Exercise the ready and cold-start paths without starting Docker Desktop.
$script:engineExitCodes = @(0)
$script:desktopStarts = @()
function docker {
  if (($args -join ' ') -ne 'info') { throw 'Unexpected fixture Docker command.' }
  $global:LASTEXITCODE = $script:engineExitCodes[0]
  $script:engineExitCodes = @($script:engineExitCodes | Select-Object -Skip 1)
}
function Get-Process { param($Name, $ErrorAction) }
function Start-Process { param($FilePath, $WindowStyle) $script:desktopStarts += $FilePath }
function Start-Sleep { param($Seconds) }

$state = Ensure-DockerDesktopReady
if ($state.Desktop -ne 'READY' -or $state.Engine -ne 'READY' -or $script:desktopStarts.Count) {
  throw 'Expected a ready Docker Engine to be reused.'
}
$script:engineExitCodes = @(1, 1, 0)
$state = Ensure-DockerDesktopReady
if ($state.Desktop -ne 'READY' -or $state.Engine -ne 'READY' -or $script:desktopStarts.Count -ne 1 -or $script:desktopStarts[0] -ne $desktop) {
  throw 'Expected one Docker Desktop start and polling until the Engine is ready.'
}

Write-Host 'PASS: dev-docker.test.ps1 - Docker Desktop discovery, executable validation, and engine readiness verified.'
