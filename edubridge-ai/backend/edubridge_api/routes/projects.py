import json
import re

from flask import Blueprint, g, jsonify, request

from ..db import execute_sql, new_id, query_all, query_one
from ..middleware.auth import require_auth
from ..middleware.security import sanitize_text

projects_bp = Blueprint("projects", __name__)

PROJECT_TEMPLATES = [
    {
        "id": "proj-ml-retention-risk",
        "field": "AI & Machine Learning",
        "title": "Adaptive Student Knowledge Retention & Forgetting-Risk Predictor",
        "difficulty": "Advanced",
        "technologies": ["Python", "Scikit-Learn", "FastAPI", "Time-Series", "SQLite"],
        "topicId": "python-functions",
        "description": "Predict topic-level forgetting risk and schedule optimal spaced-repetition reviews from longitudinal study logs.",
        "problemStatement": (
            "Background & Real-World Context:\n"
            "Online learning platforms track what students finish, not what they actually remember weeks later. "
            "Without timely spaced revision, learners forget up to 70% of newly acquired technical concepts within 7–14 days, "
            "leading to sudden exam or interview failures despite high course completion percentages.\n\n"
            "Core Engineering Challenge:\n"
            "Design and build an adaptive retention prediction engine that ingests study durations, topic difficulty, "
            "learner confidence ratings, revision counts, and quiz/recall scores. Combine an Ebbinghaus memory-decay baseline "
            "with trained regression/classification models (e.g., Random Forest and Gradient Boosting) to estimate current "
            "retention percentage, classify forgetting risk (Low, Medium, High, Critical), and recommend the next optimal revision date.\n\n"
            "Constraints & Edge Cases:\n"
            "Your system must handle cold-start topics with zero prior revisions, prevent data leakage between training and evaluation splits, "
            "clearly label experimental synthetic baselines vs. real delayed-recall observations, and explain which features drove each risk prediction."
        ),
        "deliverables": [
            "Feature engineering pipeline handling missing quiz scores and cold-start topics",
            "Model comparison report (MAE, RMSE, R², F1-score) without fabricated metrics",
            "REST API returning retention %, risk tier, next review date, and XAI feature factors",
        ],
        "milestones": [
            {"id": "m1", "name": "1. Build feature extraction & Ebbinghaus decay baseline"},
            {"id": "m2", "name": "2. Train & evaluate regression + risk classification models"},
            {"id": "m3", "name": "3. Expose prediction API with explainable factor breakdown"},
            {"id": "m4", "name": "4. Validate with delayed-recall observations & unit tests"},
        ],
    },
    {
        "id": "proj-ai-cli-assistant",
        "field": "AI & Machine Learning",
        "title": "Grounded RAG Study Assistant & Document Analyzer",
        "difficulty": "Advanced",
        "technologies": ["Python", "RAG", "Embeddings", "TF-IDF", "LLM"],
        "topicId": "python-functions",
        "description": "Build a grounded document Q&A assistant that cites exact source sections and avoids hallucinations.",
        "problemStatement": (
            "Background & Real-World Context:\n"
            "Students revising from 100+ page lecture PDFs, textbooks, and lab manuals waste hours searching for definitions "
            "and edge cases. Generic chatbots often hallucinate formulas or cite non-existent pages when asked domain-specific questions.\n\n"
            "Core Engineering Challenge:\n"
            "Build a Retrieval-Augmented Generation (RAG) assistant that extracts text from multi-format study documents "
            "(PDF, DOCX, TXT, Markdown), chunks and indexes paragraphs with page/section metadata, retrieves the highest-relevance "
            "passages for any user prompt, and generates grounded answers with explicit source citations and flashcards.\n\n"
            "Constraints & Edge Cases:\n"
            "Must gracefully fall back to local TF-IDF/BM25 retrieval if external LLM APIs are unavailable or rate-limited, "
            "sanitize untrusted document text against prompt injection, and clearly indicate when a document does not contain the answer."
        ),
        "deliverables": [
            "Multi-format document parser preserving page/section citations",
            "Hybrid chunk retriever with cosine similarity scoring",
            "Grounded Q&A + flashcard generator with prompt-injection guards",
        ],
        "milestones": [
            {"id": "m1", "name": "1. Implement document parser & overlapping chunker"},
            {"id": "m2", "name": "2. Build vector/TF-IDF retriever with citation metadata"},
            {"id": "m3", "name": "3. Format grounded responses & automated fallback mode"},
        ],
    },
    {
        "id": "proj-data-analyzer",
        "field": "Python & Data Engineering",
        "title": "Real-Time Telemetry Data Analyzer & Exporter",
        "difficulty": "Intermediate",
        "technologies": ["Python", "JSON", "OOP", "CSV"],
        "topicId": "python-functions",
        "description": "Architect a fault-tolerant Python pipeline that parses noisy telemetry streams, filters outliers, and exports structured reports.",
        "problemStatement": (
            "Background & Real-World Context:\n"
            "IoT sensors, microservices, and lab instruments emit thousands of JSON/CSV telemetry events per minute. "
            "In real deployments, logs frequently contain malformed timestamps, null sensor readings, duplicate packets, and sudden spikes.\n\n"
            "Core Engineering Challenge:\n"
            "Architect a modular Python data processing utility that streams raw telemetry files without exhausting memory, "
            "validates schemas, imputes or quarantines corrupted records, detects statistical outliers (IQR or Z-score), "
            "and exports clean aggregated summaries in both JSON and CSV formats.\n\n"
            "Constraints & Edge Cases:\n"
            "Must process 100,000+ rows in under 3 seconds using Python generators, never crash on malformed lines (log them to a dead-letter file), "
            "and cleanly separate pure transformation functions from CLI I/O."
        ),
        "deliverables": [
            "Streaming parser using Python generators with dead-letter error logging",
            "Configurable outlier detector (IQR / Z-score) and summary aggregator",
            "CLI entrypoint with automated pytest coverage on edge cases",
        ],
        "milestones": [
            {"id": "m1", "name": "1. Ingest telemetry log files & handle missing fields"},
            {"id": "m2", "name": "2. Implement outlier detection algorithm"},
            {"id": "m3", "name": "3. Format summary statistics & return JSON payload"},
            {"id": "m4", "name": "4. Add CLI arguments & unit test suite"},
        ],
    },
    {
        "id": "proj-web-expense-tracker",
        "field": "Full-Stack Web Development",
        "title": "Full-Stack Financial Expense & Budget Analytics Platform",
        "difficulty": "Intermediate",
        "technologies": ["React", "Flask", "SQLite", "TailwindCSS"],
        "topicId": "python-functions",
        "description": "Build a secure, responsive web app for tracking budgets, recurring bills, and real-time spending insights.",
        "problemStatement": (
            "Background & Real-World Context:\n"
            "Students and young professionals often lose track of recurring subscriptions, shared expenses, and category budgets "
            "across multiple payment methods, discovering overspending only at the end of the month.\n\n"
            "Core Engineering Challenge:\n"
            "Build a full-stack web application with authenticated user isolation (JWT), RESTful CRUD endpoints for transactions "
            "and monthly category budgets, interactive charts for weekly/monthly trends, and one-click CSV/JSON export.\n\n"
            "Constraints & Edge Cases:\n"
            "Every database query must scope strictly to the authenticated user_id, validate currency amounts and dates server-side, "
            "protect against XSS and CSRF, and remain fully responsive across mobile and desktop viewports."
        ),
        "deliverables": [
            "Authenticated Flask API with parameterized SQLite/SQL queries",
            "Responsive React dashboard with category charts & budget alerts",
            "CSV/JSON export endpoint and API integration tests",
        ],
        "milestones": [
            {"id": "m1", "name": "1. Build CRUD endpoints & auth middleware"},
            {"id": "m2", "name": "2. Create dynamic charts & category breakdown"},
            {"id": "m3", "name": "3. Add CSV export & end-to-end validation"},
        ],
    },
    {
        "id": "proj-os-scheduler",
        "field": "Systems & Operating Systems",
        "title": "Deadlock-Safe Multi-Threaded Task Scheduler & Monitor",
        "difficulty": "Advanced",
        "technologies": ["Python", "C++", "Threads", "Mutex", "Banker's Algorithm"],
        "topicId": "python-functions",
        "description": "Simulate preemptive CPU scheduling and deadlock avoidance across concurrent worker threads.",
        "problemStatement": (
            "Background & Real-World Context:\n"
            "In high-concurrency backend servers and operating system kernels, naive lock acquisition across multiple shared resources "
            "causes circular-wait deadlocks, thread starvation, and unpredictable tail latencies.\n\n"
            "Core Engineering Challenge:\n"
            "Implement a multi-threaded task scheduler that supports priority queues, Round-Robin time slicing, and a Banker's Algorithm "
            "resource-allocation safety check before granting resource locks to worker tasks.\n\n"
            "Constraints & Edge Cases:\n"
            "Detect unsafe allocation states before deadlock occurs, prevent low-priority task starvation via aging, "
            "and emit deterministic execution traces showing turnaround time, waiting time, and CPU utilization."
        ),
        "deliverables": [
            "Round-Robin & Priority-with-Aging scheduler simulation",
            "Banker's Algorithm safety checker rejecting unsafe lock requests",
            "Latency & CPU utilization benchmark report",
        ],
        "milestones": [
            {"id": "m1", "name": "1. Model processes, burst times, and resource matrices"},
            {"id": "m2", "name": "2. Implement Banker's Algorithm safety verification"},
            {"id": "m3", "name": "3. Add priority aging & benchmark metrics output"},
        ],
    },
    {
        "id": "proj-sec-gateway",
        "field": "Cloud & Cybersecurity",
        "title": "Zero-Trust API Rate Limiter & Security Audit Pipeline",
        "difficulty": "Intermediate",
        "technologies": ["Python", "JWT", "CORS", "Sliding Window", "Docker"],
        "topicId": "python-functions",
        "description": "Protect multi-tenant APIs using sliding-window rate limiting, strict CORS, and redacted structured audit logs.",
        "problemStatement": (
            "Background & Real-World Context:\n"
            "Public APIs face credential-stuffing bursts, token replay attacks, overly permissive wildcard CORS configs, "
            "and accidental leakage of bearer tokens or PII into plain-text server logs.\n\n"
            "Core Engineering Challenge:\n"
            "Build a security middleware layer implementing per-IP and per-user sliding-window rate limiting with Retry-After headers, "
            "HMAC-signed short-lived state nonces for OAuth flows, strict origin allowlists, and an automated log-redaction filter.\n\n"
            "Constraints & Edge Cases:\n"
            "Must never log JWTs, passwords, or API keys even during unhandled 500 stack traces, reject expired/replayed nonces, "
            "and include automated security tests covering 401/403/429 enforcement."
        ),
        "deliverables": [
            "Sliding-window rate limiter with Retry-After headers",
            "Signed OAuth state nonce generator & replay-protection store",
            "PII/secret log redactor + automated security test suite",
        ],
        "milestones": [
            {"id": "m1", "name": "1. Implement sliding-window rate limiter middleware"},
            {"id": "m2", "name": "2. Add signed OAuth state & strict CORS validation"},
            {"id": "m3", "name": "3. Build secret-redacting logger & security tests"},
        ],
    },
]


@projects_bp.get("/")
@require_auth
def list_projects():
    saved = query_all("SELECT * FROM project_submissions WHERE user_id = ?", (g.user["id"],))
    saved_map = {s["project_id"]: s for s in saved}

    projects = []
    for tpl in PROJECT_TEMPLATES:
        rec = saved_map.get(tpl["id"])
        done_ids = set(json.loads(rec["milestones_json"]) if (rec and rec.get("milestones_json")) else [])
        milestones = [{**m, "done": m["id"] in done_ids} for m in tpl["milestones"]]
        progress_pct = round((len(done_ids) / len(tpl["milestones"])) * 100) if tpl["milestones"] else 0
        status = rec["status"] if rec else "not_started"
        projects.append(
            {
                **tpl,
                "milestones": milestones,
                "progress": progress_pct,
                "status": status,
                "githubUrl": rec.get("github_url") if rec else "",
                "updatedAt": rec.get("updated_at") if rec else None,
            }
        )

    return jsonify({"projects": projects, "submissionsCount": len(saved)})


@projects_bp.post("/<project_id>/milestone")
@require_auth
def toggle_milestone(project_id: str):
    tpl = next((p for p in PROJECT_TEMPLATES if p["id"] == project_id), None)
    if not tpl:
        return jsonify({"error": "Project template not found."}), 404

    body = request.get_json(silent=True) or {}
    milestone_id = body.get("milestoneId")
    if not any(m["id"] == milestone_id for m in tpl["milestones"]):
        return jsonify({"error": "Invalid milestoneId."}), 400

    existing = query_one(
        "SELECT * FROM project_submissions WHERE user_id = ? AND project_id = ?",
        (g.user["id"], project_id),
    )
    done_ids = set(json.loads(existing["milestones_json"]) if (existing and existing.get("milestones_json")) else [])
    if milestone_id in done_ids:
        done_ids.remove(milestone_id)
    else:
        done_ids.add(milestone_id)

    pct = round((len(done_ids) / len(tpl["milestones"])) * 100)
    status = "submitted" if (existing and existing.get("github_url")) else ("completed" if pct == 100 else ("in_progress" if pct > 0 else "not_started"))

    if existing:
        execute_sql(
            "UPDATE project_submissions SET milestones_json = ?, progress_pct = ?, status = ?, updated_at = datetime('now') WHERE id = ?",
            (json.dumps(sorted(done_ids)), pct, status, existing["id"]),
        )
    else:
        execute_sql(
            """INSERT INTO project_submissions (id, user_id, project_id, title, status, progress_pct, milestones_json)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (new_id(), g.user["id"], project_id, tpl["title"], status, pct, json.dumps(sorted(done_ids))),
        )
    return jsonify({"ok": True, "progress": pct, "status": status})


@projects_bp.post("/<project_id>/submit")
@require_auth
def submit_project(project_id: str):
    tpl = next((p for p in PROJECT_TEMPLATES if p["id"] == project_id), None)
    if not tpl:
        return jsonify({"error": "Project template not found."}), 404

    body = request.get_json(silent=True) or {}
    github_url = sanitize_text(body.get("githubUrl") or "", 300)
    if not github_url or not re.match(r"^https?://", github_url, re.I):
        return jsonify({"error": "Please enter a valid http:// or https:// repository URL."}), 400

    existing = query_one(
        "SELECT * FROM project_submissions WHERE user_id = ? AND project_id = ?",
        (g.user["id"], project_id),
    )
    if existing and existing.get("github_url") == github_url:
        return jsonify({"error": "This exact repository URL has already been submitted for this project."}), 409

    if existing:
        execute_sql(
            "UPDATE project_submissions SET github_url = ?, status = 'submitted', updated_at = datetime('now') WHERE id = ?",
            (github_url, existing["id"]),
        )
    else:
        execute_sql(
            """INSERT INTO project_submissions (id, user_id, project_id, title, status, progress_pct, milestones_json, github_url)
               VALUES (?, ?, ?, ?, 'submitted', 0, '[]', ?)""",
            (new_id(), g.user["id"], project_id, tpl["title"], github_url),
        )
    execute_sql("UPDATE users SET xp = xp + 30 WHERE id = ?", (g.user["id"],))
    return jsonify({"ok": True, "githubUrl": github_url, "status": "submitted", "xpEarned": 30}), 201
