param(
  [Parameter(Mandatory=$true)][string]$ProjectId,
  [string]$Region = "us-central1",
  [switch]$ExecuteDeploy
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")

Write-Host "EduBridge AI - Firebase Hosting Setup"
Write-Host "Project: $ProjectId | Region: $Region"

# Build static React bundle into frontend/dist
Push-Location (Join-Path $RepoRoot "frontend")
try {
  npm run build
} finally {
  Pop-Location
}

if (-not $ExecuteDeploy) {
  Write-Host "DRY-RUN COMPLETE: frontend/dist built cleanly for firebase.json."
  Write-Host "Ensure edubridge-flask-backend is deployed in $Region, then run with -ExecuteDeploy (or run: firebase deploy --only hosting --project $ProjectId)."
  exit 0
}

$FirebaseCmd = (Get-Command firebase -ErrorAction SilentlyContinue).Source
if (-not $FirebaseCmd) {
  $NpmFirebase = Join-Path $env:APPDATA "npm\firebase.cmd"
  if (Test-Path $NpmFirebase) { $FirebaseCmd = $NpmFirebase }
}
if (-not $FirebaseCmd) {
  throw "Firebase CLI is not installed. Run: npm install -g firebase-tools; firebase login"
}

Push-Location $RepoRoot
try {
  & $FirebaseCmd deploy --only hosting --project $ProjectId
} finally {
  Pop-Location
}
