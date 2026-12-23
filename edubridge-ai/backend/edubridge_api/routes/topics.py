from flask import Blueprint, g, jsonify

from ..db import execute_sql, new_id, query_all, query_one
from ..middleware.auth import require_auth
from .badges import award_badge

topics_bp = Blueprint("topics", __name__)

TOPIC_ALIASES = {
    "python-basics": "Python Basics",
    "python-variables": "Variables",
    "python-conditions": "Conditions",
    "python-lists-loops": "Loops",
    "python-functions": "Functions",
    "python-dicts-oop": "OOP",
    "python-apis": "APIs",
    "python-projects": "Projects",
    "python-programming": "Functions",
    "c-programming": "Python Basics",
    "c": "Python Basics",
    "cpp-programming": "Python Basics",
    "cpp": "Python Basics",
    "java-programming": "OOP",
    "java": "OOP",
    "javascript": "Variables",
    "html-css": "Python Basics",
    "dsa": "Loops",
    "sql": "APIs",
    "dbms": "OOP",
    "operating-systems": "Python Basics",
    "os": "Python Basics",
    "react": "APIs",
    "nodejs": "APIs",
    "machine-learning": "Projects",
}


def ensure_roadmap(user_id: str) -> None:
    topics = query_all("SELECT * FROM topics ORDER BY order_index ASC")
    row = query_one("SELECT COUNT(*) as n FROM roadmap_nodes WHERE user_id=?", (user_id,))
    if row and row["n"] >= len(topics):
        return
    for i, t in enumerate(topics):
        exists = query_one("SELECT id FROM roadmap_nodes WHERE user_id=? AND topic_id=?", (user_id, t["id"]))
        if exists:
            continue
        status = "current" if i == 0 else "locked"
        execute_sql(
            "INSERT INTO roadmap_nodes (id, user_id, topic_id, status, order_index) VALUES (?, ?, ?, ?, ?)",
            (new_id(), user_id, t["id"], status, i),
        )


@topics_bp.get("/")
@require_auth
def list_topics():
    topics = query_all("SELECT * FROM topics ORDER BY order_index ASC")
    return jsonify({"topics": topics})


@topics_bp.get("/roadmap/mine")
@require_auth
def my_roadmap():
    ensure_roadmap(g.user["id"])
    nodes = query_all(
        """SELECT rn.*, t.title, t.subject, t.module
           FROM roadmap_nodes rn JOIN topics t ON t.id = rn.topic_id
           WHERE rn.user_id = ? ORDER BY rn.order_index ASC""",
        (g.user["id"],),
    )
    return jsonify({"nodes": nodes})


@topics_bp.get("/<topic_id>")
@require_auth
def get_topic(topic_id: str):
    topic = query_one(
        "SELECT * FROM topics WHERE id = ? OR title = ?",
        (topic_id, TOPIC_ALIASES.get(topic_id, "")),
    )
    if not topic:
        topic = query_one("SELECT * FROM topics ORDER BY order_index ASC LIMIT 1")
    if not topic:
        return jsonify({"error": "Topic not found."}), 404

    concepts = query_all("SELECT * FROM concepts WHERE topic_id = ?", (topic["id"],))
    mastery = query_one("SELECT * FROM mastery WHERE user_id = ? AND topic_id = ?", (g.user["id"], topic["id"]))
    gaps = query_all(
        "SELECT * FROM learning_gaps WHERE user_id = ? AND topic_id = ? AND status='active'",
        (g.user["id"], topic["id"]),
    )
    return jsonify({"topic": topic, "concepts": concepts, "mastery": mastery, "gaps": gaps})


@topics_bp.post("/<topic_id>/complete-content")
@require_auth
def complete_content(topic_id: str):
    topic = query_one("SELECT id FROM topics WHERE id=?", (topic_id,))
    if topic:
        existing = query_one("SELECT * FROM mastery WHERE user_id=? AND topic_id=?", (g.user["id"], topic_id))
        if existing:
            execute_sql(
                "UPDATE mastery SET content_completed=1, video_progress_pct=100, updated_at=datetime('now') WHERE id=?",
                (existing["id"],),
            )
        else:
            execute_sql(
                """INSERT INTO mastery (id, user_id, topic_id, content_completed, video_progress_pct, mastery_status)
                   VALUES (?, ?, ?, 1, 100, 'developing')""",
                (new_id(), g.user["id"], topic_id),
            )

    award_badge(g.user["id"], "first_step")
    if "function" in topic_id:
        award_badge(g.user["id"], "python_functions")
    if "c-" in topic_id or topic_id == "c-programming":
        award_badge(g.user["id"], "c_architect")
    if "cpp" in topic_id:
        award_badge(g.user["id"], "cpp_templar")
    if "java" in topic_id:
        award_badge(g.user["id"], "java_titan")
    if "dsa" in topic_id:
        award_badge(g.user["id"], "dsa_champion")
    if "sql" in topic_id or "dbms" in topic_id:
        award_badge(g.user["id"], "sql_maestro")
    if "project" in topic_id or "oop" in topic_id:
        award_badge(g.user["id"], "python_master")

    return jsonify({"ok": True})
