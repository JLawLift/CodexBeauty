param(
  [int]$Port = 9229
)

$Root = Split-Path -Parent $PSScriptRoot
Push-Location $Root
try {
  & node "bin/codex-beauty.mjs" "daemon" "--port=$Port"
} finally {
  Pop-Location
}
