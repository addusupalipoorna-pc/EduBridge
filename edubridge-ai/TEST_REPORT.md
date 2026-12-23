# TEST & VERIFICATION REPORT — EduBridge AI

**Execution Host:** Windows (`Python 3.14.3`, `Node v25.4.0`, `Vite 5.4.21`, `Vitest 2.1.9`, `@playwright/test` + local Chrome)  
**Database Isolation:** All automated backend tests ran against an isolated `tempfile` SQLite database (`DB_PATH`) with `GEMINI_API_KEY=""`; the Playwright browser E2E test created and deleted an ephemeral `e2e_*@test.local` account cleanly, preserving existing production records in `backend/edubridge.sqlite` (`users: 2`, `subjects: 2`, `oauth_tokens_nonnull: 0`).

---

## 1. Executed Test Suites Summary

| Suite | Command | Passed | Failed | Skipped | Duration | Exit Code |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **ML & DL Pipeline (`pytest`)** | `cd ml-service && python -m pytest -v tests/test_ml_pipeline.py` | **7** | 0 | 0 | 53.29s | `0` |
| **Backend Flask API (`pytest`)** | `cd backend && python -m pytest -v tests/test_backend_api.py` | **8** | 0 | 0 | 30.22s | `0` |
| **Frontend Component Suite (`Vitest + RTL`)** | `cd frontend && npm test` | **11** | 0 | 0 | 5.90s | `0` |
| **Playwright Live Browser E2E (`Chrome`)** | `cd frontend && npm run e2e` | **2** | 0 | 0 | 46.7s | `0` |
| **Frontend Route & Secret Audit** | `cd frontend && node tests/verify_frontend.mjs` | **5 checks** | 0 | 0 | < 1s | `0` |
| **Frontend Production Build** | `cd frontend && npm run build` | **2738 modules** | 0 | 0 | 5.90s | `0` |
| **Live Gemini Semantic Probe** | Python `grade_short_answer_semantic(..., allow_ai=True)` | Pass (`gemini_semantic`, `10/10`) | 0 | 0 | 12s | `0` |
| **Python Bytecode Compile Check** | `python -m compileall -q backend/edubridge_api ml-service/app` | Pass | 0 | 0 | < 1s | `0` |

---

## 2. Detailed Case Coverage Observed

### A. ML & Deep Learning (`ml-service/tests/test_ml_pipeline.py` — 7/7 PASSED)
1. `test_ebbinghaus_stability_and_risk_thresholds` — PASSED
2. `test_lstm_regressor_fit_predict_and_serialize` — PASSED
3. `test_five_model_pipeline_and_experimental_honesty` — PASSED (`EXPERIMENTAL` when `< 25` real samples, `TRAINED_ON_STUDENT_DATA` when `>= 25` real samples)
4. `test_forgetting_curve_and_fastapi_endpoints` — PASSED (`/health`, `/retention/models`, `/rag/process-text`, `/rag/query`)
5. `test_notes_nlp_signals_extraction` — PASSED
6. `test_lstm_genuine_multi_session_sequences_and_padding` — PASSED
7. `test_hyperparameter_tuning_unified_split_and_bundle_cache` — PASSED (`GridSearchCV`, identical outer test split `32` samples, cache reuse, corrupt bundle recovery)

### B. Backend Integration & Security (`backend/tests/test_backend_api.py` — 8/8 PASSED)
1. `test_end_to_end_adaptive_retention_workflow` — PASSED
2. `test_profile_persistence_and_cors_headers` — PASSED
3. `test_oauth_state_validation_and_token_minimization` — PASSED
4. `test_consent_enforcement_toggles` — PASSED
5. `test_retention_policy_cleanup_and_admin_rbac` — PASSED
6. `test_sandbox_disabled_and_projects_real_api` — PASSED (`503 SANDBOX_UNAVAILABLE`, `/api/projects/`)
7. `test_semantic_short_answer_grading_and_human_override` — PASSED
8. `test_teacher_review_queue_and_recall_cohort_stats` — PASSED (Welch t-test fields, `cohortProgress`, teacher RBAC `/api/privacy/admin/reviews`)

### C. Frontend Component & Live Browser E2E Suites
- **Vitest + RTL (`frontend/tests/components.test.jsx` — 11/11 PASSED):** Covers Dashboard, StudyTracker, RetentionPredictor, RevisionPlanner, DelayedRecallPage, QuizStudio, LearningGapsPage, ProfileModal, PrivacyTransparencyPage, TopBar, and Projects.
- **Playwright Live Chrome E2E (`frontend/tests/e2e.spec.js` — 2/2 PASSED against live `5174`/`4000`/`8001`):**
  1. Complete Desktop (`1280x800`) workflow: Signup -> Onboarding -> Profile reload persistence -> Tracker Subject & Topic -> ML Retention Predictor (`EXPERIMENTAL`, `Notes NLP Cues`) -> Live Quiz Studio Short-Answer submission -> Delayed Recall cohort view -> Code Lab (`Sandbox Disabled (Host Mode)`) -> TopBar Search to Privacy -> `DELETE` account cleanup.
  2. Responsive Tablet (`768x1024`) & Mobile (`390x844`) layout overflow checks.

---

## 3. Blocked / External-Credential Items (Reported Honestly)
- **Docker Container Code Execution Sandbox Test:** **BLOCKED** (`docker` CLI is not installed on this Windows host; verified fail-closed `503 SANDBOX_UNAVAILABLE` response in backend tests, unit tests, and live UI).
- **Live GCP / Vertex AI Deployment & Cloud Run Tests:** **BLOCKED / NOT CONNECTED** (`GCP STATUS: NOT CONNECTED`; local host has no GCP project ID, Application Default Credentials, or Cloud SQL instance).
