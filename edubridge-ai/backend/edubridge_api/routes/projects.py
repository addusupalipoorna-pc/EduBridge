import json
import re

from flask import Blueprint, g, jsonify, request

from ..db import execute_sql, new_id, query_all, query_one
from ..middleware.auth import require_auth
from ..middleware.security import sanitize_text

projects_bp = Blueprint("projects", __name__)

PROJECT_TEMPLATES = [
    {
        "id": "proj-data-analyzer",
        "title": "Real-Time Telemetry Data Analyzer & Exporter",
        "difficulty": "Intermediate",
        "technologies": ["Python", "JSON", "OOP", "CSV"],
        "topicId": "python-functions",
        "description": "Architect a robust command-line utility in Python that parses raw telemetry streams, performs outlier filtering, and exports structured reports.",
        "milestones": [
            {"id": "m1", "name": "1. Ingest telemetry log files & handle missing fields"},
            {"id": "m2", "name": "2. Implement outlier detection algorithm"},
            {"id": "m3", "name": "3. Format summary statistics & return JSON payload"},
            {"id": "m4", "name": "4. Add CLI arguments & unit test suite"},
        ],
    },
    {
        "id": "proj-ai-cli-assistant",
        "title": "Grounded CLI Diagnostic Copilot",
        "difficulty": "Advanced",
        "technologies": ["Python", "APIs", "RAG", "CLI"],
        "topicId": "python-functions",
        "description": "Develop a terminal assistant that inspects local tracebacks and generates step-by-step diagnostic guidance.",
        "milestones": [
            {"id": "m1", "name": "1. Setup argument parser & environment configuration"},
            {"id": "m2", "name": "2. Integrate grounded knowledge base retriever"},
            {"id": "m3", "name": "3. Format structured diagnostic responses"},
        ],
    },
    {
        "id": "proj-web-expense-tracker",
        "title": "Full-Stack Financial Expense Tracker",
        "difficulty": "Intermediate",
        "technologies": ["React", "Flask", "SQLite", "TailwindCSS"],
        "topicId": "python-functions",
        "description": "Build an interactive web application allowing users to track budgets, categorize expenses, and generate downloadable analytics.",
        "milestones": [
            {"id": "m1", "name": "1. Build CRUD endpoints & auth middleware"},
            {"id": "m2", "name": "2. Create dynamic charts & category breakdown"},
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
