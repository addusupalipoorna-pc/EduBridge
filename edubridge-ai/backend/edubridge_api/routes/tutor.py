import json

from flask import Blueprint, g, jsonify, request

from ..db import execute_sql, new_id, query_all, query_one
from ..middleware.auth import require_auth, require_role
from ..middleware.security import ai_limiter, rate_limit, sanitize_text
from ..services.gemini_service import get_ai_config_status
from ..services.tutor_service import ask_tutor

tutor_bp = Blueprint("tutor", __name__)


@tutor_bp.get("/sessions")
@require_auth
def list_sessions():
    sessions = query_all(
        "SELECT * FROM ai_chat_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 30",
        (g.user["id"],),
    )
    return jsonify({"sessions": sessions, "aiConfig": get_ai_config_status()})


@tutor_bp.post("/sessions")
@require_auth
def create_session():
    body = request.get_json(silent=True) or {}
    sid = new_id()
    title = sanitize_text(body.get("title") or "New Study Chat", 120)
    topic_id = sanitize_text(body.get("topicId") or "python-functions", 80)
    language = sanitize_text(body.get("language") or "en", 12)

    execute_sql(
        "INSERT INTO ai_chat_sessions (id, user_id, title, topic_id, language) VALUES (?, ?, ?, ?, ?)",
        (sid, g.user["id"], title, topic_id, language),
    )
    session = query_one("SELECT * FROM ai_chat_sessions WHERE id = ?", (sid,))
    return jsonify({"session": session}), 201


@tutor_bp.post("/ask")
@require_auth
@rate_limit(ai_limiter)
def ask():
    body = request.get_json(silent=True) or {}
    question = body.get("question")
    if not question:
        return jsonify({"error": "question is required."}), 400

    user = query_one("SELECT * FROM users WHERE id = ?", (g.user["id"],))
    if not user:
        return jsonify({"error": "User not found."}), 404

    try:
        active_session_id = body.get("sessionId")
        if active_session_id:
            owns = query_one(
                "SELECT id FROM ai_chat_sessions WHERE id = ? AND user_id = ?",
                (active_session_id, g.user["id"]),
            )
            if not owns:
                active_session_id = None

        answer = ask_tutor(
            user=user,
            topic_id=body.get("topicId") or "python-functions",
            concept_id=body.get("conceptId"),
            session_id=active_session_id,
            question=str(question),
            action=body.get("action") or "default",
            language=body.get("language"),
        )
        if active_session_id:
            execute_sql(
                "UPDATE ai_chat_sessions SET title = CASE WHEN title = 'New Study Chat' THEN ? ELSE title END WHERE id = ?",
                (sanitize_text(str(question), 60), active_session_id),
            )
        return jsonify({**answer, "sessionId": active_session_id})
    except Exception as exc:
        print(f"Tutor ask error: {exc}")
        return jsonify({"error": "The AI Tutor couldn't respond right now. Please try again."}), 500


@tutor_bp.get("/history")
@require_auth
def history():
    session_id = request.args.get("sessionId")
    topic_id = request.args.get("topicId")
    if session_id:
        rows = query_all(
            "SELECT * FROM ai_conversations WHERE user_id = ? AND session_id = ? ORDER BY created_at ASC",
            (g.user["id"], session_id),
        )
    else:
        rows = query_all(
            "SELECT * FROM ai_conversations WHERE user_id = ? AND topic_id = ? ORDER BY created_at ASC",
            (g.user["id"], topic_id),
        )
    return jsonify({"messages": [{**r, "sources": json.loads(r.get("sources_json") or "[]")} for r in rows]})


@tutor_bp.get("/teacher/conversations")
@require_auth
@require_role("teacher")
def teacher_conversations():
    try:
        logs = query_all(
            """SELECT c.id, c.user_id, u.name as student_name, u.email as student_email,
                      c.topic_id, t.title as topic_title, c.role, c.message, c.language,
                      c.action, c.created_at
               FROM ai_conversations c
               JOIN users u ON u.id = c.user_id
               LEFT JOIN topics t ON t.id = c.topic_id
               WHERE u.role = 'student'
               ORDER BY c.created_at DESC
               LIMIT 50"""
        )
        return jsonify({"logs": logs})
    except Exception as exc:
        print(f"Failed to retrieve student conversations for teacher: {exc}")
        return jsonify({"error": "Failed to retrieve student AI conversation logs."}), 500
