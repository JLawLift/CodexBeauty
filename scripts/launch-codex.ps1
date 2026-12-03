param(
  [int]$Port = 9229,
  [switch]$Relaunch
)

$Root = Split-Path -Parent $PSScriptRoot
Push-Location $Root
try {
  $argsList = @("bin/codex-beauty.mjs", "launch", "--port=$Port")
  if ($Relaunch) { $argsList += "--relaunch" }
  & node @argsList
} finally {
  Pop-Location
}
