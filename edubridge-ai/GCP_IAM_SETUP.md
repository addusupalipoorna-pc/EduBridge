# GCP IAM SETUP — Least-Privilege Access Architecture

**Dedicated Runtime Service Account:** `edubridge-runtime@<PROJECT_ID>.iam.gserviceaccount.com`  
Never attach `roles/owner` or `roles/editor` to Cloud Run workloads.

| Resource / API | Least-Privilege IAM Role | Purpose |
| :--- | :--- | :--- |
| **Vertex AI (`aiplatform.googleapis.com`)** | `roles/aiplatform.user` | Invoke `gemini-2.5-flash` via `google-genai` ADC without model training admin rights |
| **Secret Manager** | `roles/secretmanager.secretAccessor` | Read specific runtime secrets (`edubridge-jwt-secret`, `edubridge-ml-internal-token`, optional DB URL) |
| **Cloud Storage (`GCS_BUCKET_NAME`)** | `roles/storage.objectAdmin` *(scoped to bucket `gs://<PROJECT_ID>-edubridge-artifacts`)* | Upload, sign v4 URLs, and delete user-owned PDF resources privately (`--public-access-prevention`) |
| **Cloud Logging** | `roles/logging.logWriter` | Emit redacted JSON structured telemetry |
| **Cloud Monitoring** | `roles/monitoring.metricWriter` | Write `custom.googleapis.com/edubridge/*` time-series counters |
| **Cloud SQL PostgreSQL** | `roles/cloudsql.client` | Connect to Cloud SQL instance over Cloud Run Unix socket connector |
| **Private ML Cloud Run (`edubridge-ml-service`)** | `roles/run.invoker` *(bound on `edubridge-ml-service` only)* | Allow `edubridge-flask-backend` SA to call private `--no-allow-unauthenticated` ML service with OIDC ID token |

## Secret Rotation Procedure
1. Add a new secret version: `echo -n "NEW_SECRET" | gcloud secrets versions add edubridge-jwt-secret --data-file=-`.
2. Deploy or restart revisions (`latest` resolves on cold start; `clear_secret_cache()` resets 300s TTL cache).
3. Disable previous secret versions only after active JWT sessions expire cleanly.
