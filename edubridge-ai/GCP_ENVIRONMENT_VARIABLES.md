# GCP ENVIRONMENT VARIABLES REFERENCE

Use `backend/.env.example` and `ml-service/.env.example` as templates. Never store real secrets in repository files or frontend `VITE_*` variables.

| Variable | Service | Required For | Default / Example |
| :--- | :--- | :--- | :--- |
| `CLOUD_MODE` | Backend | Strict cloud startup validation (`>= 32B` JWT) | `false` (local) / `true` (Cloud Run) |
| `AI_PROVIDER` | Backend | Explicit AI provider routing | `GOOGLE_AI_STUDIO` or `VERTEX_AI` |
| `AI_ALLOW_STUDIO_FALLBACK` | Backend | Optional explicit fallback from Vertex AI to AI Studio | `false` |
| `USE_VERTEX_AI` | Backend | Enable Vertex AI GenAI client when GCP ADC is connected | `false` |
| `VERTEX_AI_MODEL` | Backend | Model ID for Vertex AI inference | `gemini-2.5-flash` |
| `GOOGLE_CLOUD_PROJECT` | Both | Target GCP Project ID | `your-gcp-project-id` |
| `GOOGLE_CLOUD_LOCATION` | Both | Regional Vertex AI & Cloud Run location | `us-central1` |
| `GOOGLE_APPLICATION_CREDENTIALS` | Backend | Local dev service-account key file path *(not used on Cloud Run)* | Empty locally |
| `DATABASE_URL` | Backend | Full PostgreSQL SQLAlchemy URL (overrides local SQLite) | Empty (`sqlite` used locally) |
| `CLOUD_SQL_CONNECTION_NAME` | Backend | Cloud Run Unix socket `project:region:instance` | Empty locally |
| `GCS_BUCKET_NAME` | Backend | Private GCS bucket for uploaded study documents | `your-project-edubridge-artifacts` |
| `GOOGLE_SECRET_MANAGER_ENABLED` | Backend | Fetch missing runtime secrets from Secret Manager | `false` |
| `GOOGLE_CLOUD_LOGGING_ENABLED` | Backend | Stream redacted JSON logs to Cloud Logging | `false` |
| `GOOGLE_CLOUD_MONITORING_ENABLED` | Backend | Push `custom.googleapis.com/edubridge/*` metrics | `false` |
| `ML_SERVICE_URL` | Backend | Private/local FastAPI ML microservice URL | `http://127.0.0.1:8001` |
| `ML_INTERNAL_TOKEN` | Both | Shared secret `X-Internal-Token` authenticating backend -> ML calls | Placeholder / Secret Manager |
| `FRONTEND_URL` / `CORS_ORIGINS` | Backend | Explicit allowed browser origins | `http://localhost:5174` |
| `SANDBOX_MODE` | Backend | Controls Code Lab execution (`disabled` unless isolated `docker` runtime exists) | `disabled` |
