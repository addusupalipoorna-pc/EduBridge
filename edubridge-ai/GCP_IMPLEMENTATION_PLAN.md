# GCP IMPLEMENTATION PLAN — Task T4
**Project:** AI-Powered Knowledge Retention and Personalized Learning Predictor (EduBridge AI)  
**Target Stack:** Google Cloud Run, Vertex AI, Cloud SQL (PostgreSQL), Cloud Storage (GCS), Secret Manager, Cloud Monitoring, Cloud Logging, Cloud Build

---

## Phase 1: Environment & Source Code Audit Findings

### 1. Existing GCP Integrations (Audited)
- `backend/edubridge_api/services/gcp_service.py`:
  - `get_gcp_config()` checks `GOOGLE_CLOUD_PROJECT`, `VERTEX_AI_LOCATION`, `GCS_BUCKET_NAME`, `USE_VERTEX_AI`, `USE_GCP_SECRET_MANAGER`, `USE_GCP_CLOUD_LOGGING`, `CLOUD_SQL_CONNECTION_NAME`, and runs `google.auth.default()`.
  - `fetch_secret_from_gcp()`, `upload_artifact_to_gcs()`, and `emit_cloud_log()` exist, but lack caching, signed-URL retrieval/deletion, Cloud Monitoring metrics, correlation IDs, and PostgreSQL integration.
- `backend/edubridge_api/services/gemini_service.py`:
  - Supports both `google-genai` API key mode and `genai.Client(vertexai=True, project=..., location=...)`.
  - Missing explicit `AI_PROVIDER` (`GOOGLE_AI_STUDIO` | `VERTEX_AI`) selector, `VERTEX_AI_MODEL` / `GOOGLE_CLOUD_LOCATION` support, live Vertex AI health check probe, and jittered exponential backoff.
- `deploy/gcp/`:
  - Contains `cloudbuild.yaml`, `deploy-cloudrun.sh`, and `deploy-cloudrun.ps1`. Missing Artifact Registry health probes, `ml-service` IAM invoker token/service-to-service wiring, Cloud SQL flags (`--add-cloudsql-instances`), cost caps (`--min-instances=0`, `--max-instances`, CPU/memory), and Cloud Monitoring / Secret Manager env toggles.

### 2. Missing GCP Integrations & Gaps
1. **Cloud SQL PostgreSQL Adapter (`db.py`):** Currently hardcodes `sqlite3` (`PRAGMA`, `datetime('now')`, `sqlite3.Row`, `?` placeholders). Must preserve SQLite locally while adding SQLAlchemy + PostgreSQL (`DATABASE_URL` / Cloud SQL Unix socket), connection pooling, SQL dialect translation for `?` and `datetime('now')`, and a safe SQLite -> PostgreSQL migration tool (`backend/scripts/migrate_sqlite_to_postgres.py`).
2. **GCS PDF Lifecycle (`pdf.py`, `gcp_service.py`):** PDF uploads are processed only in memory/chunks without storing encrypted/private source artifacts in GCS (`gs://bucket/users/{uid}/documents/{doc_id}_{name}`), signed URLs, or GCS deletion on `DELETE /api/pdf/<doc_id>`.
3. **Secret Manager Lifecycle (`gcp_service.py`, `auth.py`, `gemini_service.py`):** Needs TTL secret caching, versioning, and clean resolution of `JWT_SECRET`, `GEMINI_API_KEY`, `DATABASE_URL`, `GOOGLE_CLIENT_SECRET`, and `ML_INTERNAL_TOKEN`.
4. **Cloud Monitoring (`cloud_observability.py`):** `google-cloud-monitoring` client is installed on host (`google.cloud.monitoring_v3`), not yet wired for custom time-series metrics or documented alerts (latency, errors, AI calls, ML predictions, real vs synthetic samples).
5. **Cloud Logging & Correlation IDs (`__init__.py`, `cloud_observability.py`):** Needs structured JSON logs with `trace_id` / `correlation_id`, service metadata, and strict PII/secret scrubbing.
6. **Service-to-Service Auth & Non-Root Hardened Dockerfiles (`ml_client.py`, `ml-service/app/main.py`, `Dockerfiles`):** Need internal service authentication (`X-Internal-Token` + Google Cloud Run OIDC ID token for private `--no-allow-unauthenticated` ML service), non-root container users, `HEALTHCHECK`, and gunicorn/uvicorn production tuning.
7. **Live Host Constraints:** `gcloud` and `docker` CLIs are not installed on this Windows host, and no GCP project / ADC credentials or billing are configured (`GCP STATUS: NOT CONNECTED`). Live cloud deployment must wait for credentials and explicit user approval before provisioning billable resources.

---

## Incremental Implementation Plan (Phases 2–15)

1. **Phase 2 (Config & Startup Validation):** Support all required env vars (`GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `USE_VERTEX_AI`, `VERTEX_AI_MODEL`, `AI_PROVIDER`, `DATABASE_URL`, `CLOUD_SQL_CONNECTION_NAME`, `GCS_BUCKET_NAME`, `GOOGLE_SECRET_MANAGER_ENABLED`, `GOOGLE_CLOUD_LOGGING_ENABLED`, `GOOGLE_CLOUD_MONITORING_ENABLED`), preserve `.env`, update `backend/.env.example` & `ml-service/.env.example`.
2. **Phase 3 (Vertex AI Provider Selection & Jittered Retries):** Explicit `GOOGLE_AI_STUDIO` vs `VERTEX_AI` routing, request timeouts, exponential backoff + jitter, model availability/connection probe (`probe_ai_connection()`), never silently misreporting which provider served a response.
3. **Phase 4 (Cloud SQL PostgreSQL + Safe Migrator):** Add dialect-aware `db.py` preserving `sqlite3` locally and supporting SQLAlchemy PostgreSQL (`psycopg`) with QueuePool when `DATABASE_URL` / `CLOUD_SQL_CONNECTION_NAME` is configured, plus `backend/scripts/migrate_sqlite_to_postgres.py`.
4. **Phase 5 (Private GCS Document Lifecycle):** Implement GCS upload, signed URL generation (`generate_signed_url` v4, 15m TTL), authenticated download, ownership check, consent check, and object deletion on `DELETE /api/pdf/<doc_id>` (`pdf_documents.gcs_object_name` column).
5. **Phase 6 (Secret Manager Caching & Wiring):** Implement thread-safe TTL cache + version support (`fetch_secret_from_gcp`), wire `JWT_SECRET`, `GEMINI_API_KEY`, `DATABASE_URL`, `GOOGLE_CLIENT_SECRET`, and `ML_INTERNAL_TOKEN`.
6. **Phase 7–8 (Hardened Non-Root Dockerfiles, Service-to-Service Auth, Cloud Build & Scripts):** Harden Dockerfiles (non-root user, healthchecks, gunicorn/uvicorn), add Cloud Run OIDC ID token + `X-Internal-Token` verification between Flask and private ML FastAPI service, update `cloudbuild.yaml`, `deploy-cloudrun.sh`, `deploy-cloudrun.ps1`, and `docker-compose.yml` with cost-conscious scale-to-zero defaults.
7. **Phase 9–10 (Cloud Monitoring & Structured Cloud Logging):** Create `backend/edubridge_api/services/cloud_observability.py` writing safe custom metrics (`google-cloud-monitoring`) & structured logs (`google-cloud-logging`) with request correlation IDs and zero PII/secrets.
8. **Phase 11–12 (IAM Docs & Honest Cloud Status Panel):** Extend `/api/health`, `/api/system/status`, `/api/privacy/status`, and `PrivacyTransparencyPage.jsx` with accurate statuses (`CONNECTED`, `NOT CONNECTED`, `CONFIGURATION MISSING`, `PERMISSION DENIED`, `SERVICE UNAVAILABLE`, `NOT TESTED`).
9. **Phase 13–15 (Mocked Cloud Test Suite & Documentation):** Add `backend/tests/test_gcp_integration.py`, run full regression tests, and generate `GCP_IMPLEMENTATION_REPORT.md`, `GCP_DEPLOYMENT_GUIDE.md`, `GCP_IAM_SETUP.md`, `GCP_ENVIRONMENT_VARIABLES.md`, `CLOUD_ARCHITECTURE.md`, and `CLOUD_TEST_REPORT.md`.
