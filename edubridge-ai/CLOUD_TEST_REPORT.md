# CLOUD TEST REPORT — Task T4 (Mocked vs Live Verification)

**Execution Host:** Windows (`Python 3.14.3`, `Node v25.4.0`, Chrome headless)  
**Critical Distinction:** Automated GCP SDK tests below mock `google.auth`, `google.cloud.*`, and `google.oauth2`. They verify **code correctness, provider routing, error handling, PII redaction, and dialect translation**, **NOT** live Google Cloud Run runtime or billing connectivity. Live GCP infrastructure remains **BLOCKED / NOT TESTED** locally (`gcloud` & `docker` CLIs and GCP credentials/billing are unavailable).

---

## 1. Executed Test Suites (All Passed After Final Edits)

| Suite / Check | Scope | Result | Timing | Environment / Notes |
| :--- | :--- | :---: | :---: | :--- |
| **`pytest -v tests/test_gcp_integration.py tests/test_backend_api.py`** | 8 Cloud/GCP mocked tests + 8 Flask end-to-end API tests | **16 passed, 0 failed** | 67.89s | Mocked GCP SDKs; isolated temp SQLite `DB_PATH` |
| **`pytest -v tests/test_ml_pipeline.py`** | 7 ML/DL + FastAPI endpoint tests | **7 passed, 0 failed** | 36.19s | Real Scikit-learn + NumPy LSTM evaluation |
| **`cd frontend && npm test`** | 11 Vitest + React Testing Library tests | **11 passed, 0 failed** | 8.96s | Mocked API & auth context |
| **`cd frontend && npm run e2e`** | Live Chrome E2E workflow + Tablet/Mobile layout checks | **2 passed, 0 failed** | 40.6s | Real local stack (`5174`, `4000`, `8001`) + Live Gemini `gemini-2.5-flash` |
| **`cd frontend && node tests/verify_frontend.mjs && npm run build`** | Route/secret static check (5 checks) + Vite production bundle | **Passed (`2738 modules`)** | 9.91s | Confirmed zero frontend secret exposure |
| **Live `/api/health?probe=1` & `/api/system/status`** | Live AI Studio connection probe, SQLite ping, and GCP config audit | **`200 OK` (`aiProbe.status=CONNECTED`)** | `644ms` AI / `3.02ms` DB | Reported `gcp.gcpStatus="NOT CONNECTED"` accurately |
| **Live Firebase Hosting (`https://edubridge-ai-learning-4a5bc.web.app`)** | Frontend static SPA + React Router fallback (`/` & `/dashboard`) | **`200 OK`** (`9` assets released) | — | Project `edubridge-ai-learning` (Free Spark plan; backend API requires Cloud Run or `VITE_API_BASE_URL`) |

---

## 2. Cloud Capabilities Verified via Mocks (`test_gcp_integration.py` — 8/8 PASSED)
1. **ADC Failure & Cloud Config Validation (`test_gcp_adc_failure_and_config_validation`)** — PASSED
2. **Explicit Vertex AI Selection & Live Connection Probe (`test_vertex_ai_provider_selection_and_probe`)** — PASSED (proves Vertex AI does not silently switch to AI Studio unless `AI_ALLOW_STUDIO_FALLBACK=true`)
3. **PostgreSQL SQL/DDL Translation & Migrator Dry-Run (`test_postgres_sql_and_ddl_translation_plus_dry_run_migrator`)** — PASSED (`?` -> `:p_0`, `datetime('now')` -> `CURRENT_TIMESTAMP`, quoted literals preserved)
4. **Secret Manager Retrieval, 300s TTL Cache & Permission Denied Handling (`test_secret_manager_cache_and_permission_denied`)** — PASSED
5. **GCS Private Upload, Signed v4 URL, Download, Bucket Probe & Delete (`test_gcs_upload_signed_url_and_delete`)** — PASSED
6. **Cloud Logging Redaction & Cloud Monitoring Custom Metrics (`test_cloud_logging_redaction_and_monitoring_metrics`)** — PASSED (`api_key`, `student_notes`, `quiz_answers` redacted to `[REDACTED]`)
7. **Service-to-Service Auth (`test_service_to_service_internal_token_and_oidc_headers`)** — PASSED (`401` without `X-Internal-Token`, `200` with token; OIDC header attached for `https://` Cloud Run ML URLs)
8. **Extended Cloud Status & Health Endpoint (`test_health_and_cloud_status_endpoint_accuracy`)** — PASSED

---

## 3. Live Cloud Integration Tests — NOT EXECUTED / BLOCKED
- **Vertex AI Live Auth on GCP:** BLOCKED (`GOOGLE_CLOUD_PROJECT` & ADC not configured locally)
- **Cloud SQL PostgreSQL Live Instance & Data Migration:** NOT TESTED (no live PostgreSQL / Cloud SQL instance on local host)
- **GCS Live Bucket Upload/Signed URL:** BLOCKED (no GCS bucket / service account locally)
- **Secret Manager Live Access:** BLOCKED (no GCP Secret Manager access locally)
- **Cloud Run Deployment, Cloud Build (`cloudbuild.yaml`), Docker Image Build & Live Cloud Monitoring Write:** BLOCKED (`gcloud` and `docker` CLIs are not installed on this Windows machine)
