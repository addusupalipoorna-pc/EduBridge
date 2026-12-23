# GCP DEPLOYMENT GUIDE — EduBridge AI

## Prerequisites
1. Google Cloud Project with billing enabled and `gcloud` CLI authenticated (`gcloud auth login && gcloud auth application-default login`).
2. Never commit `.env` or service-account JSON key files.
3. Confirm budget / cost controls before running provisioning (`deploy/gcp/deploy-cloudrun.ps1` defaults to **dry-run** unless `-ExecuteDeploy` is explicitly passed).

## Step 1: Enable Required APIs
```bash
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  aiplatform.googleapis.com \
  secretmanager.googleapis.com \
  storage.googleapis.com \
  logging.googleapis.com \
  monitoring.googleapis.com \
  sqladmin.googleapis.com \
  --project="YOUR_PROJECT_ID"
```

## Step 2: Create Secret Manager Secrets (Do Not Hardcode in `cloudbuild.yaml`)
```bash
openssl rand -hex 32 | gcloud secrets create edubridge-jwt-secret --data-file=- --project="YOUR_PROJECT_ID"
openssl rand -hex 24 | gcloud secrets create edubridge-ml-internal-token --data-file=- --project="YOUR_PROJECT_ID"
```

## Step 3: Provision Private Bucket & Artifact Registry & Deploy
```powershell
# Windows dry-run check first
.\deploy\gcp\deploy-cloudrun.ps1 -ProjectId "YOUR_PROJECT_ID" -Region "us-central1"

# Explicit deployment (only after confirming billable resources & secrets)
.\deploy\gcp\deploy-cloudrun.ps1 -ProjectId "YOUR_PROJECT_ID" -Region "us-central1" -ExecuteDeploy
```

## Step 4: Optional Cloud SQL PostgreSQL Setup & Migration
1. Create a small Cloud SQL PostgreSQL instance (`db-f1-micro` / Enterprise tier) with **private IP** or Cloud SQL Auth Proxy connector (`--add-cloudsql-instances`).
2. Store `DATABASE_URL` in Secret Manager or pass `CLOUD_SQL_CONNECTION_NAME` + DB credentials securely.
3. Run non-destructive dry-run then migrate local records only if explicitly authorized:
   ```bash
   python backend/scripts/migrate_sqlite_to_postgres.py --source backend/edubridge.sqlite --target "$DATABASE_URL" --dry-run
   python backend/scripts/migrate_sqlite_to_postgres.py --source backend/edubridge.sqlite --target "$DATABASE_URL"
   ```

## Step 5: Verify Deployed Health & Rollback
1. Verify `https://<BACKEND_CLOUD_RUN_URL>/api/health?probe=1` reports `db.status == "CONNECTED"` and `gcp.gcpStatus == "CONNECTED"`.
2. **Rollback:** Revert traffic to a prior Cloud Run revision cleanly:
   ```bash
   gcloud run services update-traffic edubridge-flask-backend --to-revisions=REVISION_NAME=100 --region=us-central1
   ```

## Cost Control Settings Applied
- Cloud Run scale-to-zero (`--min-instances=0`) across frontend (`max=2`), backend (`max=3`), and private ML service (`max=2`).
- Request timeouts capped (`120s`), AI retries capped (`max_retries=2`), and GCS uniform private bucket access enabled with zero public URLs.
