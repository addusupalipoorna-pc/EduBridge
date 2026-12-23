# EduBridge AI — REST API Reference

Base URL (via Vite proxy): `http://localhost:5174/api` (or direct Flask backend `http://localhost:4000/api`)
Live machine-readable endpoint catalog: `GET /api/docs`

All protected routes require `Authorization: Bearer <JWT>`.

## System & Documentation
- `GET /api/health` — Backend liveness, AI provider config, and honest GCP connectivity status.
- `GET /api/system/status` — Checks backend, ML FastAPI service, active ML model registry, Gemini, and GCP status.
- `GET /api/docs` — Lists all mounted Flask API routes and HTTP methods.

## Authentication (`/api/auth`)
- `POST /api/auth/signup` — Register student/teacher account (`name`, `email`, `password`, `role`).
- `POST /api/auth/login` — Authenticate with email/password (`bcrypt` + JWT).
- `GET /api/auth/google` & `GET /api/auth/google/callback` — Real Google OAuth 2.0 Authorization Code flow.
- `POST /api/auth/google/token` — Verify Google Identity Services ID token.
- `GET /api/auth/me` — Fetch sanitized user profile.
- `POST /api/auth/onboarding` — Update `skill_level`, `preferred_language`, `career_goal`, `daily_time_minutes`.

## Smart Learning Tracker (`/api/tracker`)
- `GET /api/tracker` — List user `subjects`, `chapters`, `topics`, and `sessions`.
- `POST /api/tracker/subjects` / `DELETE /api/tracker/subjects/<id>`
- `POST /api/tracker/chapters`
- `POST /api/tracker/topics` — Creates topic, assigns A/B strategy (`adaptive_spaced` vs `fixed_interval`), and auto-schedules Day 1/3/7/14/30 delayed recall checkpoints.
- `PATCH /api/tracker/topics/<id>` / `DELETE /api/tracker/topics/<id>`
- `POST /api/tracker/sessions` — Logs `study` / `revision` / `practice` minutes & confidence.

## Knowledge Retention & ML (`/api/retention`)
- `GET /api/retention/predict` — Runs 5-model ML comparison + Ebbinghaus prediction + XAI factor attributions; logs `model_versions` and returns `MODEL STATUS: EXPERIMENTAL` when real recall samples `< 25`.
- `PUT /api/retention/thresholds` — Configure `low_min`, `medium_min`, `high_min` risk cutoffs.
- `GET /api/retention/curve/<topicId>?days=14` — 14–30 day forgetting curve comparison.

## Delayed Recall, A/B Testing & Learning Effectiveness (`/api/recall`)
- `GET /api/recall` — Lists pending/completed delayed recall assessments, Learning Effectiveness metrics (`baseline_recall_pct` vs `latest_recall_pct`), and A/B strategy comparison.
- `POST /api/recall/schedule/<topicId>` — Schedule custom `[1, 3, 7, 14, 30]` recall checkpoints.
- `POST /api/recall/<id>/start` — Generate or fetch topic-specific delayed recall questions.
- `POST /api/recall/<id>/submit` — Score recall answers, record `time_taken_seconds`, update topic recall delta and A/B experiment outcome.
- `GET /api/recall/ab-testing` — Comparative `adaptive_spaced` vs `fixed_interval` summary with sample-size disclaimer.

## Personalized Revision Planner (`/api/planner`)
- `GET /api/planner` — Daily due/overdue queue, 7-day `weeklyCalendar`, 30-day `monthlyCalendar`, completed history, and Gemini recommendations.
- `POST /api/planner/generate` — Auto-plans revisions within `dailyTimeMinutes` and attaches Gemini study tactics.
- `POST /api/planner/tasks` — Add custom revision task.
- `POST /api/planner/tasks/<id>/complete` — Records completion + recall score and schedules next SM-2 or fixed cycle.
- `POST /api/planner/tasks/<id>/reschedule` / `POST /api/planner/smart-reschedule`

## AI Quiz Studio (`/api/quizzes`)
- `GET /api/quizzes` — List quizzes, attempts, and AI status.
- `POST /api/quizzes/generate` — Supports `mcq`, `true_false`, `short_answer`, `conceptual`, `application`, `scenario`, `delayed_recall`, `assessmentPurpose`, `studyTopicId`, and `pdfDocumentId`.
- `POST /api/quizzes/<id>/submit` — Grades answers, links `studyTopicId`, flags weak concepts.
- `POST /api/quizzes/human-review` — Submit human review/override for short-answer or AI question evaluation.
- `DELETE /api/quizzes/attempts/<attemptId>`

## Learning Gap Detection (`/api/gaps`)
- `GET /api/gaps/study` / `POST /api/gaps/study/analyze` — Classifies tracked topics into `strong`, `average`, `weak`, `critical` tiers with prerequisite checks and Gemini roadmap.
- `GET /api/gaps/mine` / `GET /api/gaps/class` (teacher role-guarded).

## Ethical AI, Privacy & Transparency (`/api/privacy`)
- `GET /api/privacy/status` — Consent preferences, audit logs, token usage summary, GCP & AI status, and ethical disclaimers.
- `PUT /api/privacy/consent` — Update data collection, AI analytics, A/B testing consent, and `retention_policy_days`.
- `POST /api/privacy/review` — Flag AI predictions, questions, or recommendations for human review.
- `GET /api/privacy/export` — Export complete JSON archive of user learning data.
- `DELETE /api/privacy/account` — Permanently delete user account and cascading records (`{"confirm": "DELETE"}`).

## Multi-Format Document Lab & RAG (`/api/pdf`), Analytics (`/api/analytics`), AI Tutor (`/api/tutor`), Badges & Notifications
- `GET /api/pdf`, `POST /api/pdf/upload`, `POST /api/pdf/from-text`, `POST /api/pdf/<id>/analyze`, `POST /api/pdf/<id>/ask`, `POST /api/pdf/flashcards/<id>/review`, `DELETE /api/pdf/<id>`
- `GET /api/analytics/overview`, `GET /api/analytics/export?format=csv|json`
- `GET /api/tutor/sessions`, `POST /api/tutor/sessions`, `POST /api/tutor/ask`, `GET /api/tutor/history`
- `GET /api/badges/my-badges`, `GET /api/notifications`
