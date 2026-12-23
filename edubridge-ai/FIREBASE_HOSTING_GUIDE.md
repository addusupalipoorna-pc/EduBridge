# FIREBASE HOSTING SETUP GUIDE — EduBridge AI

EduBridge AI currently hosts its React 18 SPA (`frontend/dist`) on **Firebase Hosting** (`https://edubridge-ai-learning-4a5bc.web.app`) using Project `edubridge-ai-learning`.

---

## Configured Files
- [firebase.json](firebase.json) — Active Spark-compatible SPA config serving `frontend/dist` with cache headers and `** -> /index.html` fallback for React Router.
- [deploy/gcp/firebase.cloudrun.json](deploy/gcp/firebase.cloudrun.json) — Hybrid Cloud Run config adding `/api/** -> edubridge-flask-backend` rewrite once Cloud Run services are deployed (`Blaze` plan).
- [.firebaserc](.firebaserc) — Linked to default project `edubridge-ai-learning`.
- [deploy/gcp/deploy-firebase.ps1](deploy/gcp/deploy-firebase.ps1) & [deploy/gcp/deploy-firebase.sh](deploy/gcp/deploy-firebase.sh) — Build `frontend/dist` and deploy via Firebase CLI.

---

## Connecting Backend & ML Live on `.web.app`
Because Firebase Hosting serves static frontend assets only, live `/api/*` requests from `https://edubridge-ai-learning-4a5bc.web.app` require one of:
1. **Cloud Run Backend Rewrite (Recommended):** Deploy `edubridge-ml-service` and `edubridge-flask-backend` to Cloud Run (see [GCP_DEPLOYMENT_GUIDE.md](GCP_DEPLOYMENT_GUIDE.md)), copy [deploy/gcp/firebase.cloudrun.json](deploy/gcp/firebase.cloudrun.json) over [firebase.json](firebase.json), and re-deploy hosting.
2. **External Backend URL:** Host `backend/` + `ml-service/` elsewhere over HTTPS, set `VITE_API_BASE_URL=https://your-backend-domain/api` in `frontend/.env`, allow `https://edubridge-ai-learning-4a5bc.web.app` in backend `CORS_ORIGINS`, rebuild `frontend/dist`, and re-deploy hosting.

## Deploy Command
```powershell
Set-Location "e:\ossc hask 2\edubridge-ai"
.\deploy\gcp\deploy-firebase.ps1 -ProjectId "edubridge-ai-learning" -ExecuteDeploy
```
