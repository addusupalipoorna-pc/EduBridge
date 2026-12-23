# CLOUD ARCHITECTURE — EduBridge AI on Google Cloud Platform

```mermaid
flowchart LR
  User["Learner / Teacher Browser"] -->|HTTPS| FE["Cloud Run: edubridge-frontend (Nginx Non-Root :8080)"]
  User -->|HTTPS + CORS| BE["Cloud Run: edubridge-flask-backend (Gunicorn Non-Root :4000)"]
  BE -->|"OIDC ID Token + X-Internal-Token (--no-allow-unauthenticated)"| ML["Cloud Run: edubridge-ml-service (FastAPI Uvicorn Non-Root :8001)"]
  BE -->|"google-genai ADC (Explicit VERTEX_AI / GOOGLE_AI_STUDIO)"| VAI["Vertex AI (Gemini 2.5 Flash)"]
  BE -->|"SQLAlchemy QueuePool + Unix Socket (Local SQLite fallback)"| SQL["Cloud SQL PostgreSQL"]
  BE -->|"Private v4 Signed URLs & Uploads"| GCS["Cloud Storage (Private Bucket)"]
  BE -->|"Runtime Secret Resolution + TTL Cache"| SM["Secret Manager"]
  BE -->|"Redacted JSON Logs & Custom Metrics"| OBS["Cloud Logging & Cloud Monitoring"]
```

## Security & Privacy Controls
- **Private ML Service:** `edubridge-ml-service` is deployed with `--no-allow-unauthenticated` and validates `X-Internal-Token` + Cloud Run OIDC `Authorization` tokens.
- **Database Isolation:** Local SQLite (`edubridge.sqlite`) remains default for zero-friction local runs; PostgreSQL activates only when `DATABASE_URL` or `CLOUD_SQL_CONNECTION_NAME` is configured.
- **No PII in Telemetry:** `cloud_observability.py` strips keys, tokens, passwords, quiz answers, prompts, and learner notes before emitting structured logs or metric labels.
