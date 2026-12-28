param(
  [Parameter(Mandatory=$true)][string]$Ref,
  [string]$Inventory = "$PSScriptRoot/instances.txt"
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path $Inventory)) {
  throw "Missing inventory file: $Inventory. Copy deploy/instances.example.txt to deploy/instances.txt"
}

$failed = @()
Get-Content $Inventory | ForEach-Object {
  $line = $_.Trim()
  if (-not $line -or $line.StartsWith('#')) { return }
  $parts = $line -split '\s+'
  $target = $parts[0]
  $remoteDir = $parts[1]
  $mode = if ($parts.Length -ge 3) { $parts[2] } else { '' }
  $remoteCmd = "cd '$remoteDir' && ./deploy/update-instance.sh"
  if ($mode) { $remoteCmd += " $mode" }
  $remoteCmd += " '$Ref'"
  Write-Host "==> Updating $target ($remoteDir) -> $Ref"
  & ssh $target $remoteCmd
  if ($LASTEXITCODE -ne 0) { $failed += $target; Write-Warning "FAILED: $target" } else { Write-Host "OK: $target" }
}

if ($failed.Count -gt 0) {
  throw "Failed instances: $($failed -join ', ')"
}
Write-Host "All instances updated."
