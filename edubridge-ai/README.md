# EduBridge AI — Phase 1: AI Tutor + Learning Gap Detection

A real, working full-stack slice of EduBridge AI: authentication, a persistent SQLite database,
adaptive practice, a **Learning Gap Detection engine**, and a **grounded, multilingual AI Tutor**
with real (non-fabricated) source citations. This is the first phase of the larger platform spec —
built to be extended, not thrown away.

## What's real vs. what's next

**Fully functional right now:**
- Signup/login with JWT + bcrypt, persisted in SQLite
- Curated open-educational knowledge base (Python docs, an OER textbook, and a Telugu source) with
  real metadata (author, license, section, URL)
- Lexical retrieval engine (`backend/src/services/retrieval.js`) that only ever surfaces chunks that
  actually exist in the DB — nothing is invented
- Grounded AI Tutor (`backend/src/services/tutor.js`) that builds a system prompt from retrieved
  context and calls Claude live if `ANTHROPIC_API_KEY` is set; otherwise falls back to a
  deterministic answer built from the same retrieved chunks, so the feature is demoable either way
- Learning Gap Detection engine (`backend/src/services/gapDetection.js`) that analyzes real practice
  attempts (not "mark complete" clicks) to flag/resolve gaps with evidence, and derives mastery from
  actual accuracy + coverage
- Adaptive practice ladder that drops a struggling student back to easier remediation questions
- Teacher-facing class insight endpoint with evidence-based risk flags (no black-box scores)
- Interactive roadmap, three-panel learning workspace, and AI Tutor panel UI matching the reference
  screenshots (deep navy / electric violet / cyan)

**Scaffolded but intentionally minimal (next phases):**
- Only the "Functions" topic has full concept/practice/knowledge-base depth (this was the strongest
  demo showcase, per your request) — other topics exist as roadmap nodes but need their own concepts,
  sources, and questions
- No admin/content-management UI yet (content is seeded via `seed.js`)
- No projects module, global search, or offline mode yet
- Google auth, password reset, and teacher self-service class rostering are not implemented — the
  demo teacher account is pre-linked to the demo student in the seed script

## Project structure

```
edubridge-ai/
  backend/     Express + SQLite + JWT auth + Learning Gap Engine + Grounded AI Tutor
  frontend/    React + Vite + Tailwind (dark navy/violet/cyan design system)
```

## Running it locally

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env   # if not already present, or edit the existing .env
npm run seed            # creates edubridge.sqlite and seeds demo data
npm run dev              # http://localhost:4000
```

To enable **live** Claude-powered AI Tutor responses, put a real key in `backend/.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-sonnet-5
```

Without a key, the AI Tutor still works — it returns a real grounded answer assembled from the
retrieved knowledge-base chunks, just without live model generation.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev              # http://localhost:5173 (proxies /api to :4000)
```

### 3. Log in

| Role    | Email                  | Password    |
|---------|-------------------------|-------------|
| Student | student@edubridge.ai   | password123 |
| Teacher | teacher@edubridge.ai   | password123 |

The demo student is pre-loaded with an **active learning gap** on "Return Statement" (repeated
`print()`/`return` confusion) so you can see gap detection, the AI Tutor, and adaptive practice
without doing anything first. If you clear it by answering correctly, re-run `npm run seed` in
`backend/` to restore the demo state.

## The core demo flow this phase proves

1. Log in as the student → Dashboard shows the active learning gap and current roadmap node
   ("Functions").
2. Open **Functions → Return Statement**, go to the **Practice** tab, answer a question.
3. Because there's an active gap, `/api/practice/next` automatically serves an easier remediation
   question (`adaptiveReason` explains why).
4. Switch to the **AI Tutor** panel, select **తెలుగు**, and ask "Explain return in Telugu" — the
   tutor retrieves the Telugu-language source chunk and cites it.
5. Answer a few practice questions correctly → `analyzeConcept()` re-evaluates, the gap resolves,
   mastery score climbs, and (once mastered) the roadmap unlocks the next node automatically.
6. Log in as the teacher (`teacher@edubridge.ai`) → the class dashboard shows the same student
   flagged with the exact evidence behind the flag, not a black-box score.

## Database

SQLite file lives at `backend/edubridge.sqlite` (gitignored). Schema is defined and auto-created in
`backend/src/db.js`. To swap to Postgres for production, replace `better-sqlite3` calls in `db.js`
and the route/service files with your ORM of choice (Prisma/Drizzle recommended) — the schema is
already normalized and maps cleanly.
