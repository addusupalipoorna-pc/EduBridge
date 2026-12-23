# EduBridge AI — AI-Powered Knowledge Retention & Personalized Learning Predictor

EduBridge AI is an adaptive learning support system combining **Ebbinghaus forgetting curves**, a **5-model Machine Learning + experimental LSTM Deep Learning pipeline**, **Delayed-Recall memory validation**, **Gemini / Vertex AI**, **SM-2 + A/B strategy revision planning**, **Learning-Gap detection**, **multi-format RAG document analysis**, and **Ethical AI governance**.

## Architecture
- **Frontend (`frontend/`):** React 18, Vite 5 (`http://localhost:5174/`), Tailwind CSS, Framer Motion
- **Backend (`backend/`):** Python Flask (`http://localhost:4000`), SQLite WAL (`edubridge.sqlite`), PyJWT, `bcrypt`, `google-genai`, GCP SDK integrations
- **ML & RAG Microservice (`ml-service/`):** Python FastAPI (`http://127.0.0.1:8001`), Scikit-learn (`LinearRegression`, `RandomForestRegressor`, `GradientBoostingRegressor`, `HistGradientBoostingRegressor`), NumPy `LSTMRetentionRegressor`, TF-IDF + TruncatedSVD RAG, `pypdf` + Gemini OCR

## Quick Local Setup & Run

### 1. Environment Setup
Copy `.env.example` to `.env` inside `backend/` and `frontend/` and fill in placeholder values (`GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `JWT_SECRET` >= 32 bytes, `CORS_ORIGINS`, `SANDBOX_MODE=disabled`). Never commit `.env` files.

### 2. Install Dependencies
```bash
# Backend
cd backend && pip install -r requirements.txt

# ML Microservice
cd ../ml-service && pip install -r requirements.txt

# Frontend
cd ../frontend && npm install
```

### 3. Run All 3 Services
- **ML Service (`127.0.0.1:8001`):** `cd ml-service && python -m uvicorn app.main:app --host 127.0.0.1 --port 8001`
- **Flask Backend (`localhost:4000`):** `cd backend && python app.py`
- **Frontend (`http://localhost:5174/`):** `cd frontend && npm run dev`

### 4. Run Automated Tests
```bash
# ML Pipeline & FastAPI Tests
cd ml-service && pytest -v

# Backend End-to-End Integration Tests
cd backend && pytest -v

# Frontend Component Tests (Vitest + React Testing Library)
cd frontend && npm test

# Frontend Live Browser E2E Tests (Playwright + Chrome against running 5174/4000/8001 services)
cd frontend && npm run e2e

# Frontend Route & Bundle Verification + Production Build
cd frontend && node tests/verify_frontend.mjs && npm run build
```

## Documentation Index
- [Project Structure Overview](PROJECT_STRUCTURE.md)
- [Implementation Report (Local Tasks T1–T3, T5–T6)](IMPLEMENTATION_REPORT.md)
- [Automated Test Report](TEST_REPORT.md)
- [GCP Implementation Plan](GCP_IMPLEMENTATION_PLAN.md)
- [GCP Implementation Report (Task T4)](GCP_IMPLEMENTATION_REPORT.md)
- [GCP Deployment Guide](GCP_DEPLOYMENT_GUIDE.md)
- [Firebase Hosting Setup Guide](FIREBASE_HOSTING_GUIDE.md)
- [GCP IAM Setup](GCP_IAM_SETUP.md)
- [GCP Environment Variables](GCP_ENVIRONMENT_VARIABLES.md)
- [Cloud Architecture Overview](CLOUD_ARCHITECTURE.md)
- [Cloud Test Report (Mocked vs Live)](CLOUD_TEST_REPORT.md)
- [Architecture Overview](docs/ARCHITECTURE.md)
- [REST API Documentation](docs/API.md)
- [Skills Implementation Matrix](docs/SKILLS_MATRIX.md)
- [GCP & Vertex AI Deployment Guide](docs/GCP_DEPLOYMENT.md)
- [Testing & Evaluation Report](docs/TESTING_REPORT.md)
