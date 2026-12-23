# EduBridge AI — Complete Project Structure

This document shows the organized directory and file structure of **EduBridge AI** (`e:\ossc hask 2\edubridge-ai`), excluding generated dependencies and caches (`node_modules/`, `dist/`, `__pycache__/`, `.pytest_cache/`, `.firebase/`).

```text
edubridge-ai/
├── .firebaserc                              # Active Firebase project alias (edubridge-ai-learning)
├── .firebaserc.example                      # Firebase project alias template
├── firebase.json                            # Firebase Hosting SPA config (public: frontend/dist)
├── docker-compose.yml                       # Multi-service local Docker orchestration
├── README.md                                # Project setup, run commands & docs index
├── PROJECT_STRUCTURE.md                     # This complete project tree reference
├── IMPLEMENTATION_REPORT.md                 # Local Tasks T1-T3, T5-T6 engineering report
├── TEST_REPORT.md                           # Executed local automated test report
├── FIREBASE_HOSTING_GUIDE.md                # Firebase Hosting deployment & rewrite guide
├── GCP_IMPLEMENTATION_PLAN.md               # Phase 1 GCP audit & T4 plan
├── GCP_IMPLEMENTATION_REPORT.md             # Task T4 cloud readiness & status report
├── GCP_DEPLOYMENT_GUIDE.md                  # Cloud Run, Cloud SQL & Secret Manager deploy guide
├── GCP_IAM_SETUP.md                         # Least-privilege IAM roles & secret rotation guide
├── GCP_ENVIRONMENT_VARIABLES.md             # Full cloud & local environment variables reference
├── CLOUD_ARCHITECTURE.md                    # Mermaid diagram & cloud security architecture
├── CLOUD_TEST_REPORT.md                     # Mocked cloud vs live cloud test results
│
├── backend/                                 # Python Flask API & SQLite/PostgreSQL Layer (:4000)
│   ├── .env                                 # Local secrets & runtime configuration (gitignored)
│   ├── .env.example                         # Safe placeholder env template
│   ├── .gitignore
│   ├── app.py                               # Flask dev entrypoint
│   ├── Dockerfile                           # Non-root Gunicorn Cloud Run container
│   ├── edubridge.sqlite                     # Local WAL SQLite database (preserved user data)
│   ├── requirements.txt                     # Flask, Google GenAI, GCP SDKs, SQLAlchemy, psycopg
│   ├── scripts/
│   │   └── migrate_sqlite_to_postgres.py    # Non-destructive SQLite -> Cloud SQL migrator (--dry-run)
│   ├── tests/
│   │   ├── test_backend_api.py              # 8 end-to-end API, security, consent & grading tests
│   │   └── test_gcp_integration.py          # 8 mocked GCP/Vertex/GCS/SQL/Logging/Monitoring tests
│   └── edubridge_api/
│       ├── __init__.py                      # App factory, restricted CORS, health & observability hooks
│       ├── db.py                            # Dual SQLite WAL / Cloud SQL PostgreSQL adapter & schema migrations
│       ├── middleware/
│       │   ├── __init__.py
│       │   ├── auth.py                      # JWT signing/validation, RBAC decorators, Secret Manager resolution
│       │   ├── consent.py                   # Consent flag enforcement & transactional data retention cleanup
│       │   └── security.py                  # Rate limiters, prompt-injection sanitization & file validators
│       ├── routes/
│       │   ├── __init__.py
│       │   ├── analytics.py                 # Weekly insights, charts & CSV/JSON analytics exports
│       │   ├── auth.py                      # Email/password, signed single-use OAuth state & onboarding
│       │   ├── badges.py                    # Achievement badges & XP rewards
│       │   ├── dashboard.py                 # Tracked topics Continue Learning, KPI summary & recommendations
│       │   ├── execute.py                   # Containerized Docker sandbox runner (fails closed 503 if absent)
│       │   ├── gaps.py                      # Concept & study-topic learning-gap detection & roadmaps
│       │   ├── notifications.py             # Study reminders & alert notifications
│       │   ├── pdf.py                       # Document upload, GCS storage/signed URLs, RAG Q&A & flashcards
│       │   ├── planner.py                   # SM-2 + priority revision calendar & smart rescheduling
│       │   ├── practice.py                  # Interactive topic concept practice
│       │   ├── privacy.py                   # Governance status, consent updates, cleanup, teacher review queue, export/delete
│       │   ├── projects.py                  # Real project milestone tracking & GitHub URL submission API
│       │   ├── quizzes.py                   # AI multi-format quiz studio, semantic short-answer grading & human review
│       │   ├── recall.py                    # Delayed recall (Day 1/3/7/14/30), Welch t-test A/B stats & timeline
│       │   ├── retention.py                 # ML retention predictor bridge, thresholds, sequences & NLP note signals
│       │   ├── topics.py                    # Subject roadmaps & lesson content
│       │   ├── tracker.py                   # Subjects, chapters, study topics & study session logger
│       │   └── tutor.py                     # Multilingual Gemini AI Tutor & teacher conversation feed
│       └── services/
│           ├── __init__.py
│           ├── cloud_observability.py       # Redacted JSON Cloud Logging & Cloud Monitoring custom metrics
│           ├── gap_detection.py             # Practice & concept gap detection engine
│           ├── gcp_service.py               # ADC check, Secret Manager TTL cache, GCS upload/sign/delete, OIDC tokens
│           ├── gemini_service.py            # Explicit VERTEX_AI / GOOGLE_AI_STUDIO router, probes & semantic grading
│           ├── ml_client.py                 # HTTP + Cloud Run OIDC / X-Internal-Token client for FastAPI ML service
│           ├── retrieval.py                 # Local concept retrieval helpers
│           └── tutor_service.py             # Gemini/fallback tutor orchestration
│
├── ml-service/                              # Python FastAPI ML & RAG Microservice (:8001)
│   ├── .env.example                         # ML microservice env placeholders
│   ├── Dockerfile                           # Non-root Uvicorn Cloud Run container
│   ├── requirements.txt                     # FastAPI, Scikit-learn, NumPy, Pandas, SciPy, pypdf, google-genai
│   ├── models/
│   │   ├── model_registry.json              # Active model metadata, benchmark comparison & provenance
│   │   └── retention_bundle.pkl             # SHA-256 cached serialized ML/LSTM retention bundle
│   ├── tests/
│   │   └── test_ml_pipeline.py              # 7 tests: stability, tuning, unified split, sequence LSTM, NLP & RAG
│   └── app/
│       ├── __init__.py
│       ├── lstm_model.py                    # Pure NumPy LSTM regressor supporting genuine padded sequences + BPTT
│       ├── main.py                          # FastAPI endpoints (/health, /retention/*, /rag/*) & X-Internal-Token check
│       ├── rag_engine.py                    # PDF/DOCX/TXT/PPTX extraction, chunking, TF-IDF+SVD & concept extraction
│       └── retention_model.py               # 5-model pipeline, GridSearchCV tuning, unified holdout split & NLP signals
│
├── frontend/                                # React 18 + Vite 5 + Tailwind CSS Application (:5174 / Firebase)
│   ├── .env                                 # Local frontend config (gitignored)
│   ├── .env.example                         # Public env template
│   ├── .gitignore
│   ├── Dockerfile                           # Multi-stage Vite build -> non-root Nginx (:8080)
│   ├── nginx.conf                           # Nginx SPA & /healthz routing config
│   ├── index.html                           # App root HTML entrypoint
│   ├── package.json                         # Scripts (dev, build, preview, test, e2e) & dependencies
│   ├── package-lock.json
│   ├── playwright.config.js                 # Chrome headless E2E config (http://localhost:5174)
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vercel.json
│   ├── vite.config.js                       # Vite dev server (:5174 strictPort) + /api -> :4000 proxy
│   ├── vitest.config.js                     # Vitest + jsdom unit test config
│   ├── public/                              # Static icons, PWA manifest, service worker & media
│   │   ├── hero-video.mp4
│   │   ├── icon.svg
│   │   ├── manifest.webmanifest
│   │   └── sw.js
│   ├── tests/
│   │   ├── setup.js                         # Node 25 localStorage polyfill & jsdom shims
│   │   ├── components.test.jsx              # 11 Vitest + React Testing Library UI component tests
│   │   ├── e2e.spec.js                      # Playwright Chrome E2E workflow + Tablet/Mobile layout tests
│   │   └── verify_frontend.mjs              # Static route, API client & zero-secret audit script
│   └── src/
│       ├── App.jsx                          # Protected routes & router layout
│       ├── index.css                        # Global Tailwind & design system styles
│       ├── main.jsx                         # React root with GoogleOAuthProvider, Theme, Auth & Toast providers
│       ├── api/
│       │   └── client.js                    # Centralized REST client (/api proxy compatible)
│       ├── auth/
│       │   ├── AuthContext.jsx              # JWT session state, login, signup & profile refresh
│       │   └── ThemeContext.jsx             # Light/dark theme state
│       ├── data/
│       │   ├── codingQuestions.js           # Code Lab exercise catalog
│       │   └── topicCatalog.js              # Topic metadata catalog
│       ├── utils/
│       │   └── youtube.js                   # Video embed helper
│       ├── components/
│       │   ├── AiCopilotPanel.jsx
│       │   ├── AITutorPanel.jsx
│       │   ├── BadgesShowcase.jsx
│       │   ├── BranchingRoadmap.jsx
│       │   ├── CodeLab.jsx
│       │   ├── HeroVisual.jsx
│       │   ├── IdeSandboxMini.jsx
│       │   ├── LearningActivityChart.jsx
│       │   ├── LearningGapCard.jsx
│       │   ├── PracticeQuiz.jsx
│       │   ├── ProfileModal.jsx
│       │   ├── ProgressRing.jsx
│       │   ├── RoadmapMini.jsx
│       │   ├── Sidebar.jsx
│       │   ├── SkeletonLoader.jsx
│       │   ├── ToastContext.jsx
│       │   └── TopBar.jsx                   # Global search across 11 routes, notifications, status pills
│       └── pages/
│           ├── AiTutorPage.jsx
│           ├── AnalyticsPage.jsx
│           ├── AuthCallback.jsx
│           ├── CodeLabPage.jsx
│           ├── Courses.jsx
│           ├── Dashboard.jsx
│           ├── DelayedRecallPage.jsx
│           ├── Landing.jsx
│           ├── LearningGapsPage.jsx
│           ├── LearningWorkspace.jsx
│           ├── Login.jsx
│           ├── Onboarding.jsx
│           ├── PdfLab.jsx
│           ├── Practice.jsx
│           ├── PrivacyTransparencyPage.jsx
│           ├── Projects.jsx
│           ├── QuizStudio.jsx
│           ├── RetentionPredictor.jsx
│           ├── RevisionPlanner.jsx
│           ├── Roadmaps.jsx
│           ├── Signup.jsx
│           ├── StudyTracker.jsx
│           └── TeacherDashboard.jsx
│
├── deploy/
│   └── gcp/
│       ├── cloudbuild.yaml                  # Cloud Build multi-service CI/CD pipeline
│       ├── deploy-cloudrun.ps1              # Windows Cloud Run + IAM provisioning script
│       ├── deploy-cloudrun.sh               # Linux/macOS Cloud Run + IAM provisioning script
│       ├── deploy-firebase.ps1              # Windows Firebase Hosting build & deploy script
│       ├── deploy-firebase.sh               # Linux/macOS Firebase Hosting build & deploy script
│       ├── firebase.cloudrun.json           # Hybrid Firebase Hosting + Cloud Run /api/** rewrite template
│       └── monitoring-alerts.json           # Cloud Monitoring error, latency & health alert specs
│
└── docs/
    ├── API.md                               # Backend REST API endpoint reference
    ├── ARCHITECTURE.md                      # Core adaptive platform architecture
    ├── GCP_DEPLOYMENT.md                    # Core GCP quickstart reference
    ├── SKILLS_MATRIX.md                     # Problem-statement objectives & targeted skills mapping
    └── TESTING_REPORT.md                    # Baseline evaluation report
```
