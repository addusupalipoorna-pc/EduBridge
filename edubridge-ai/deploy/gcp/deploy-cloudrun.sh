#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${GOOGLE_CLOUD_PROJECT:?Set GOOGLE_CLOUD_PROJECT first}"
REGION="${GOOGLE_CLOUD_LOCATION:-us-central1}"
SA_NAME="edubridge-runtime"
SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
BUCKET_NAME="${GCS_BUCKET_NAME:-${PROJECT_ID}-edubridge-artifacts}"
SHORT_SHA="${SHORT_SHA:-$(git rev-parse --short HEAD 2>/dev/null || echo v1)}"

echo "Deploying EduBridge AI to GCP Project=${PROJECT_ID}, Region=${REGION}..."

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
  --project="${PROJECT_ID}"

gcloud iam service-accounts create "${SA_NAME}" --display-name="EduBridge AI Runtime (Least Privilege)" --project="${PROJECT_ID}" || true

for ROLE in \
  roles/aiplatform.user \
  roles/secretmanager.secretAccessor \
  roles/storage.objectAdmin \
  roles/logging.logWriter \
  roles/monitoring.metricWriter \
  roles/cloudsql.client \
  roles/run.invoker; do
  gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="${ROLE}"
done

gcloud storage buckets create "gs://${BUCKET_NAME}" --location="${REGION}" --uniform-bucket-level-access --public-access-prevention --project="${PROJECT_ID}" || true
gcloud artifacts repositories create edubridge-ai --repository-format=docker --location="${REGION}" --project="${PROJECT_ID}" || true

gcloud builds submit \
  --config=deploy/gcp/cloudbuild.yaml \
  --substitutions="_REGION=${REGION},SHORT_SHA=${SHORT_SHA}" \
  --project="${PROJECT_ID}" .
