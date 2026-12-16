function Invoke-WithDevSessionLock {
  param([scriptblock]$Action)

  $mutex = New-Object Threading.Mutex($false, 'Local\CoVieDevCleanup')
  $locked = $false
  try {
    try { $locked = $mutex.WaitOne(60000) } catch [Threading.AbandonedMutexException] { $locked = $true }
    if (-not $locked) { throw 'Another CoVie session operation is still running.' }
    & $Action
  } finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
  }
}

function Read-DevSession {
  param([string]$Path)

  try {
    # Allow atomic replacement while the launcher or watchdog reads this snapshot.
    $stream = [IO.File]::Open($Path, 'Open', 'Read', 'ReadWrite, Delete')
  } catch [IO.FileNotFoundException], [IO.DirectoryNotFoundException] {
    return
  }
  $reader = New-Object IO.StreamReader($stream)
  try { $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
}

function Write-DevSession {
  param([string]$Path, $State)

  # Writers hold the session mutex. Publish the complete snapshot in one operation.
  $temporaryPath = "$Path.$($State.id).tmp"
  try {
    [IO.File]::WriteAllText($temporaryPath, ($State | ConvertTo-Json -Depth 5))
    if ([IO.File]::Exists($Path)) {
      [IO.File]::Replace($temporaryPath, $Path, [NullString]::Value)
    } else {
      [IO.File]::Move($temporaryPath, $Path)
    }
  } finally {
    [IO.File]::Delete($temporaryPath)
  }
}
