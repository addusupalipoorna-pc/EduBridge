# Testing & Evaluation Report

All automated suites below were executed directly against the upgraded codebase in `e:\ossc hask 2\edubridge-ai`.

## 1. Automated Test Results

### A. ML & RAG Microservice (`ml-service/tests/test_ml_pipeline.py`)
- **Command:** `pytest -v tests/test_ml_pipeline.py`
- **Result:** **4 passed, 0 failed** (`30.30s`)
- **Verified Cases:**
  1. `test_ebbinghaus_stability_and_risk_thresholds` — Verified memory stability progression, exponential decay monotonicity, and configurable Low/Medium/High/Critical thresholds.
  2. `test_lstm_regressor_fit_predict_and_serialize` — Verified NumPy `LSTMRetentionRegressor` training, bounded predictions (`2.0–99.5%`), and weight serialization.
  3. `test_five_model_pipeline_and_experimental_honesty` — Verified 5-model comparison (`LinearRegression`, `RandomForestRegressor`, `GradientBoostingRegressor`, `HistGradientBoostingRegressor`, `LSTMRetentionRegressor`), XAI factor attribution, `MODEL STATUS: EXPERIMENTAL` when real samples `< 25`, and `TRAINED_ON_STUDENT_DATA` when `>= 25`.
  4. `test_forgetting_curve_and_fastapi_endpoints` — Verified 14-day forgetting curve and live FastAPI `/health`, `/retention/models`, `/rag/process-text`, and `/rag/query`.

### B. Python Flask Backend Integration Suite (`backend/tests/test_backend_api.py`)
- **Command:** `pytest -v tests/test_backend_api.py`
- **Result:** **1 passed (full end-to-end workflow), 0 failed** (`18.23s`)
- **Verified Workflow:**
  - `/api/health` (`gcpStatus: "NOT CONNECTED"` honestly reported), `/api/docs`
  - Signup, duplicate email `409`, JWT `/me`, RBAC `403` on teacher routes
  - Study Tracker CRUD (`subjects`, `chapters`, `topics`) + auto-scheduled Day 1/3/7/14/30 delayed recall + A/B strategy allocation
  - Configurable retention thresholds + `/api/retention/predict` (`MODEL STATUS: EXPERIMENTAL`, XAI outputs)
  - Delayed recall assessment start/submit + A/B comparison + statistical non-significance notice
  - Personalized Revision Planner (7-day & 30-day monthly calendars, completion recall score)
  - AI Quiz Studio (strict format validation, `studyTopicId` linking, 100% grading, human-review flag)
  - Study Learning Gap Detection + roadmap
  - Privacy consent updates, JSON data export, permanent account deletion, and deleted-token rejection (`401`)

### C. Frontend Build & Verification (`frontend/tests/verify_frontend.mjs`)
- **Commands:** `npm run build` followed by `node tests/verify_frontend.mjs`
- **Result:** **Build succeeded (`6.40s`, 2738 modules) · 5/5 frontend assertions passed**
- **Verified Checks:** All 11 core routes in `App.jsx`, Sidebar links, API client methods, zero secret leakage (`GEMINI_API_KEY` / `GOOGLE_CLIENT_SECRET`), and production bundle (`dist/index.html`).

## 2. Live 5-Model ML Evaluation Snapshot (Development Priors + 2 Observed Samples)
Observed from `GET /api/system/status` (`mlModels.active_version: "ret-v2-20261222054240"`, `model_status: "EXPERIMENTAL"`):

| Algorithm | Type | MAE | MSE | RMSE | R² | Risk Acc | Risk F1 |
|---|---|---|---|---|---|---|---|
| `LSTMRetentionRegressor` | Experimental DL | `5.36` | `68.57` | `8.28` | `0.897` | `75.8%` | `0.757` |
| `GradientBoostingRegressor` | Classical ML | `6.99` | `89.14` | `9.44` | `0.875` | `79.6%` | `0.792` |
| `HistGradientBoostingRegressor` | Classical ML | `7.22` | `97.37` | `9.87` | `0.863` | `77.2%` | `0.775` |
| `LinearRegression` | Classical ML | `8.12` | `127.33` | `11.28` | `0.821` | `77.2%` | `0.778` |
| `RandomForestRegressor` | Classical ML | `8.33` | `111.43` | `10.56` | `0.844` | `77.8%` | `0.781` |

> **Limitations:** Because `real_student_samples < 25`, these metrics primarily measure fit against synthetic Ebbinghaus priors + limited development data (`MODEL STATUS: EXPERIMENTAL`). Real-world retention validation grows as learners complete scheduled Day 1/3/7/14/30 delayed-recall assessments.
