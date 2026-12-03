param(
  [int]$Port = 4177
)

$Root = Split-Path -Parent $PSScriptRoot
Push-Location $Root
try {
  & node "bin/codex-beauty.mjs" "preview" "--port=$Port"
} finally {
  Pop-Location
}
