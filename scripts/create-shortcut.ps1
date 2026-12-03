param(
  [switch]$NoDesktop
)

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$VbsPath = Join-Path $PSScriptRoot "launch-silent.vbs"
$AssetsDir = Join-Path $Root "assets"
$IconOut = Join-Path $AssetsDir "codex-beauty.ico"

if (-not (Test-Path $VbsPath)) {
  throw "Missing silent launcher: $VbsPath"
}

New-Item -ItemType Directory -Force -Path $AssetsDir | Out-Null

# Copy Codex icon from installed MSIX package if available
$pkg = Get-AppxPackage OpenAI.Codex -ErrorAction SilentlyContinue | Select-Object -First 1
if ($pkg -and $pkg.InstallLocation) {
  $candidates = @(
    (Join-Path $pkg.InstallLocation "app\resources\chatgpt-app-dark.ico"),
    (Join-Path $pkg.InstallLocation "app\resources\icon-chatgpt.ico"),
    (Join-Path $pkg.InstallLocation "app\resources\chatgpt-app-light.ico")
  )
  foreach ($c in $candidates) {
    if (Test-Path $c) {
      Copy-Item -Path $c -Destination $IconOut -Force
      break
    }
  }
}

$wscriptExe = Join-Path $env:SystemRoot "System32\wscript.exe"
$shell = New-Object -ComObject WScript.Shell

function New-CodexBeautyShortcut([string]$LnkPath) {
  $sc = $shell.CreateShortcut($LnkPath)
  $sc.TargetPath = $wscriptExe
  $sc.Arguments = "//B `"$VbsPath`""
  $sc.WorkingDirectory = $Root
  $sc.Description = "Start OpenAI Codex Desktop with Codex Beauty visual enhancements"
  if (Test-Path $IconOut) {
    $sc.IconLocation = "$IconOut,0"
  }
  $sc.Save()
  Write-Output "Created shortcut: $LnkPath"
}

$projectShortcut = Join-Path $Root "Codex Beauty.lnk"
New-CodexBeautyShortcut $projectShortcut

if (-not $NoDesktop) {
  $desktop = [Environment]::GetFolderPath("Desktop")
  if ($desktop -and (Test-Path $desktop)) {
    $desktopShortcut = Join-Path $desktop "Codex Beauty.lnk"
    New-CodexBeautyShortcut $desktopShortcut
  }
}
