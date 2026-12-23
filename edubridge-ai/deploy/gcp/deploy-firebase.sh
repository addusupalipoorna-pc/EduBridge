#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${GOOGLE_CLOUD_PROJECT:?Set GOOGLE_CLOUD_PROJECT / Firebase Project ID first}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

echo "Building frontend production bundle into frontend/dist..."
cd "${REPO_ROOT}/frontend"
npm run build

if ! command -v firebase >/dev/null 2>&1; then
  echo "ERROR: firebase CLI is not installed. Run: npm install -g firebase-tools && firebase login"
  exit 1
fi

cd "${REPO_ROOT}"
echo "Deploying frontend static assets with /api/** -> Cloud Run rewrite to Firebase Hosting (${PROJECT_ID})..."
firebase deploy --only hosting --project "${PROJECT_ID}"
