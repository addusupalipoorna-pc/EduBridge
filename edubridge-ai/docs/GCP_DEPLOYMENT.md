# Google Cloud Platform (GCP) & Vertex AI Deployment Guide

## Current Runtime Honesty Check
When running locally without GCP credentials or a configured `GOOGLE_CLOUD_PROJECT`, `/api/health`, `/api/system/status`, and the **Privacy & AI Transparency** page (`/privacy`) explicitly display:
- **`GCP STATUS: NOT CONNECTED`**
- **`mode: "local"`**

The backend uses **Google AI Studio (`GEMINI_API_KEY`)** locally and automatically falls back to deterministic/TF-IDF engines if Gemini is unavailable.

## Switching to Cloud Deployment Mode (Cloud Run + Vertex AI)

### 1. Required Environment Variables
Set these in your Cloud Run service or `.env` (never commit real secrets):
```env
USE_VERTEX_AI=true
GOOGLE_CLOUD_PROJECT=your-gcp-project-id
VERTEX_AI_LOCATION=us-central1
GCS_BUCKET_NAME=your-gcp-project-id-edubridge-artifacts
USE_GCP_SECRET_MANAGER=true
USE_GCP_CLOUD_LOGGING=true
```
For local testing with a service-account key file, also set:
```env
GOOGLE_APPLICATION_CREDENTIALS=C:\path\to\service-account.json
```

### 2. Least-Privilege IAM Roles
The deployment scripts (`deploy/gcp/deploy-cloudrun.sh` and `deploy/gcp/deploy-cloudrun.ps1`) create a dedicated runtime service account (`edubridge-runtime@<PROJECT_ID>.iam.gserviceaccount.com`) with only the required roles:
- `roles/aiplatform.user` (Vertex AI Gemini inference)
- `roles/secretmanager.secretAccessor` (reading `edubridge-gemini-key` and `edubridge-jwt-secret`)
- `roles/storage.objectAdmin` (model artifacts & permitted learning files in `GCS_BUCKET_NAME`)
- `roles/logging.logWriter` (structured application & ML logs via Cloud Logging)

### 3. Deploy via Cloud Build & Cloud Run
**Windows PowerShell:**
```powershell
cd "e:\ossc hask 2\edubridge-ai"
.\deploy\gcp\deploy-cloudrun.ps1 -ProjectId "your-gcp-project-id" -Region "us-central1"
```
**Linux / macOS:**
```bash
export GOOGLE_CLOUD_PROJECT="your-gcp-project-id"
bash deploy/gcp/deploy-cloudrun.sh
```

### 4. Secret Manager Setup
Before running Cloud Build, store your runtime secrets in Secret Manager:
```bash
printf "your-jwt-secret" | gcloud secrets create edubridge-jwt-secret --data-file=-
printf "your-gemini-key" | gcloud secrets create edubridge-gemini-key --data-file=-
```
