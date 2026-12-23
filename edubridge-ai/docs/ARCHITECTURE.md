# EduBridge AI — System Architecture

## Overview
EduBridge AI is a three-tier adaptive learning and knowledge-retention platform combining:

1. **Frontend (`edubridge-ai/frontend`)** — React 18 + Vite 5 + Tailwind CSS + Framer Motion running strictly on `http://localhost:5174/`.
2. **Backend API (`edubridge-ai/backend`)** — Python 3.14 + Flask (`http://localhost:4000`) backed by SQLite (`edubridge.sqlite`, WAL mode) with safe migrations, JWT auth, Google/GitHub OAuth 2.0, rate limiting, prompt-injection sanitization, Gemini/Vertex AI abstraction, delayed-recall scheduling, A/B strategy tracking, learning-gap detection, and ethical AI governance.
3. **ML & RAG Microservice (`edubridge-ai/ml-service`)** — Python FastAPI (`http://127.0.0.1:8001`) running Ebbinghaus forgetting curves, a 5-model ML comparison pipeline (`LinearRegression`, `RandomForestRegressor`, `GradientBoostingRegressor`, `HistGradientBoostingRegressor`, and experimental NumPy `LSTMRetentionRegressor`), risk-classification metrics, Explainable AI (XAI) factor attributions, and multi-format document/PDF RAG (`pypdf`, Gemini OCR fallback, TF-IDF + TruncatedSVD + Gemini embeddings).

## End-to-End Closed Loop
```
Study Tracker (Subject -> Chapter -> Topic -> Study/Revision Session)
   │
   ├──▶ Auto-schedules Day 1 / 3 / 7 / 14 / 30 Delayed Recall Assessments
   ├──▶ Assigns A/B Revision Strategy (adaptive_spaced vs fixed_interval)
   ▼
Retention AI (FastAPI ML + Ebbinghaus)
   ├──▶ Blends domain stability S with best CV ML regressor + LSTM experimental score
   ├──▶ Outputs Low/Medium/High/Critical risk, forgetting window & XAI factor impacts
   ▼
Revision Planner + Gemini Coach
   ├──▶ Respects daily study-time limit, SM-2 intervals, and A/B strategy arm
   ├──▶ Generates Gemini personalized revision tactics & weekly/monthly calendars
   ▼
Quiz Studio & Delayed Recall & Learning Gap Detection
   ├──▶ Linked topic scores & recall outcomes calibrate future retention predictions
   └──▶ Categorizes topics into Strong / Average / Weak / Critical Gaps + Roadmap
```

## Cloud Architecture (Google Cloud Platform — Deployment Ready)
- **Cloud Run:** Containers for `frontend`, `edubridge-flask-backend`, and `edubridge-ml-service` (`deploy/gcp/cloudbuild.yaml`).
- **Vertex AI:** Supported via `USE_VERTEX_AI=true` in `edubridge_api/services/gemini_service.py` (`genai.Client(vertexai=True, ...)`).
- **Secret Manager, Cloud Storage, Cloud Logging:** Implemented in `edubridge_api/services/gcp_service.py` with honest runtime check (`GCP STATUS: NOT CONNECTED` when credentials/project are absent).
