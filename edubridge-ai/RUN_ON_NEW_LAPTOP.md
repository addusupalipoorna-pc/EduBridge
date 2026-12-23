# EduBridge AI — Setup & Run Guide (New Laptop / Deployment)

## Prerequisites
- **Python 3.11+** (tested on Python 3.14)
- **Node.js 18+** & npm
- Optional: **Firebase CLI** (`npm i -g firebase-tools`) for deploying Firestore rules/indexes or Hosting

---

## 1. Environment Configuration (Required First Step)

Copy the `.env.example` files and fill in your credentials:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

### Key values to set:
- **`backend/.env`**:
  - `JWT_SECRET` (generate a strong 32+ byte secret: `python -c "import secrets; print(secrets.token_urlsafe(48))"`)
  - `GEMINI_API_KEY` (Google AI Studio Gemini API key)
  - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (optional Google OAuth)
  - `FIREBASE_PROJECT_ID=edu-bridge-ai-180e3`
  - `CORS_ORIGINS=http://localhost:5174,http://127.0.0.1:5174,https://edu-bridge-1bhj.vercel.app`
- **`frontend/.env`**:
  - `VITE_API_BASE_URL=/api` (uses Vite proxy on `5174 -> 4000` locally; set to your deployed backend `https://<backend>/api` on Vercel)
  - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`

> Never commit real `.env` files or Firebase service account JSON keys to GitHub.

---

## 2. Install & Run Locally (3 Terminals)

### Terminal 1 — FastAPI ML & RAG Service (`http://127.0.0.1:8001`)
```powershell
cd ml-service
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

### Terminal 2 — Python Flask Backend (`http://localhost:4000`)
*(Automatically initializes `backend/edubridge.sqlite` tables & curriculum seed data on startup.)*
```powershell
cd backend
pip install -r requirements.txt
python app.py
```

### Terminal 3 — React + Vite Frontend (`http://localhost:5174`)
```powershell
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5174`** in your browser.

---

## 3. Run Automated Tests
```powershell
# Backend tests (Flask API, Firebase RS256 auth, GitHub/Google linking, FCM, GCP mocks)
cd backend; pytest -v

# ML service tests (Ebbinghaus, 5-model benchmark, LSTM, RAG)
cd ml-service; pytest -v

# Frontend component unit tests & production build
cd frontend; npm test; npm run build
```

---

## 4. Deploy Checklists
- **Firebase Security Rules & Indexes (Spark ₹0):**
  ```powershell
  firebase deploy --only firestore --project edu-bridge-ai-180e3
  ```
- **Vercel Frontend (`frontend/` root directory):**
  - Build command: `npm run build` | Output directory: `dist`
  - Add all `VITE_FIREBASE_*` variables and `VITE_API_BASE_URL` (pointing to your deployed Flask API URL).
- **Backend & ML Docker / Cloud:** See `docker-compose.yml` and `GCP_DEPLOYMENT_GUIDE.md`.
