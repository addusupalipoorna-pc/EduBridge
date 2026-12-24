import re
from datetime import datetime, timedelta, timezone

from flask import Blueprint, g, jsonify, request

from ..db import execute_sql, new_id, query_all, query_one
from ..middleware.auth import require_auth
from ..middleware.consent import has_consent, require_consent_flag
from ..middleware.security import clamp_int, sanitize_text
from .recall import schedule_recall_checkpoints_for_topic

tracker_bp = Blueprint("tracker", __name__)


@tracker_bp.get("/")
@require_auth
def get_tracker():
    subjects = query_all("SELECT * FROM subjects WHERE user_id = ? ORDER BY created_at ASC", (g.user["id"],))
    chapters = query_all(
        "SELECT * FROM chapters WHERE user_id = ? ORDER BY order_index ASC, created_at ASC",
        (g.user["id"],),
    )
    topics = query_all("SELECT * FROM study_topics WHERE user_id = ? ORDER BY updated_at DESC", (g.user["id"],))
    sessions = query_all(
        """SELECT ss.*, st.title as topic_title, s.name as subject_name
           FROM study_sessions ss
           JOIN study_topics st ON st.id = ss.study_topic_id
           JOIN subjects s ON s.id = ss.subject_id
           WHERE ss.user_id = ?
           ORDER BY ss.studied_at DESC LIMIT 40""",
        (g.user["id"],),
    )
    return jsonify({"subjects": subjects, "chapters": chapters, "topics": topics, "sessions": sessions})


@tracker_bp.post("/subjects")
@require_auth
def create_subject():
    body = request.get_json(silent=True) or {}
    name = sanitize_text(body.get("name"), 100)
    if not name:
        return jsonify({"error": "Subject name is required."}), 400
    description = sanitize_text(body.get("description") or "", 300)
    raw_color = body.get("color") or ""
    color = raw_color if re.match(r"^#[0-9A-Fa-f]{6}$", raw_color) else "#8B6BFF"
    icon = sanitize_text(body.get("icon") or "📘", 8) or "📘"

    sid = new_id()
    execute_sql(
        "INSERT INTO subjects (id, user_id, name, description, color, icon) VALUES (?, ?, ?, ?, ?, ?)",
        (sid, g.user["id"], name, description, color, icon),
    )
    subject = query_one("SELECT * FROM subjects WHERE id = ?", (sid,))
    return jsonify({"subject": subject}), 201


@tracker_bp.delete("/subjects/<subject_id>")
@require_auth
def delete_subject(subject_id: str):
    changed = execute_sql("DELETE FROM subjects WHERE id = ? AND user_id = ?", (subject_id, g.user["id"]))
    if changed == 0:
        return jsonify({"error": "Subject not found."}), 404
    return jsonify({"ok": True})


@tracker_bp.post("/chapters")
@require_auth
def create_chapter():
    body = request.get_json(silent=True) or {}
    subject_id = body.get("subjectId")
    title = sanitize_text(body.get("title"), 140)
    if not subject_id or not title:
        return jsonify({"error": "subjectId and title are required."}), 400

    subject = query_one("SELECT id FROM subjects WHERE id = ? AND user_id = ?", (subject_id, g.user["id"]))
    if not subject:
        return jsonify({"error": "Subject not found."}), 404

    row = query_one("SELECT COALESCE(MAX(order_index), -1) as m FROM chapters WHERE subject_id = ?", (subject_id,))
    max_order = row["m"] if row else -1
    cid = new_id()
    execute_sql(
        "INSERT INTO chapters (id, user_id, subject_id, title, order_index, description) VALUES (?, ?, ?, ?, ?, ?)",
        (cid, g.user["id"], subject_id, title, max_order + 1, sanitize_text(body.get("description") or "", 300)),
    )
    chapter = query_one("SELECT * FROM chapters WHERE id = ?", (cid,))
    return jsonify({"chapter": chapter}), 201


@tracker_bp.post("/topics")
@require_auth
def create_topic():
    body = request.get_json(silent=True) or {}
    subject_id = body.get("subjectId")
    chapter_id = body.get("chapterId") or None
    title = sanitize_text(body.get("title"), 160)
    if not subject_id or not title:
        return jsonify({"error": "subjectId and title are required."}), 400

    subject = query_one("SELECT id, name FROM subjects WHERE id = ? AND user_id = ?", (subject_id, g.user["id"]))
    if not subject:
        return jsonify({"error": "Subject not found."}), 404

    difficulty = body.get("difficulty") if body.get("difficulty") in ("easy", "medium", "hard") else "medium"
    mark_weak = bool(body.get("markWeak"))
    confidence = clamp_int(body.get("confidenceLevel"), 1, 5, 1 if mark_weak else 3)
    if mark_weak and confidence > 2:
        confidence = 2
    status = body.get("status") if body.get("status") in ("not_started", "learning", "completed", "mastered") else "learning"
    minutes = clamp_int(body.get("studyMinutes"), 0, 600, 30)
    notes = sanitize_text(body.get("notes") or "", 1500)

    # Assign A/B strategy only when ab_testing_consent is enabled
    ab_allowed = has_consent(g.user["id"], "ab_testing_consent")
    existing_cnt_row = query_one("SELECT COUNT(*) as n FROM study_topics WHERE user_id = ?", (g.user["id"],))
    existing_cnt = existing_cnt_row["n"] if existing_cnt_row else 0
    requested_strat = body.get("revisionStrategy")
    if ab_allowed:
        strategy = (
            requested_strat
            if requested_strat in ("adaptive_spaced", "fixed_interval")
            else ("adaptive_spaced" if existing_cnt % 2 == 0 else "fixed_interval")
        )
    else:
        strategy = "adaptive_spaced"

    tid = new_id()
    now_dt = datetime.now(timezone.utc)
    now_str = now_dt.strftime("%Y-%m-%d %H:%M:%S")
    is_weak = mark_weak or confidence <= 2
    next_rev = (
        now_dt.date().isoformat()
        if is_weak
        else (now_dt + timedelta(days=1 if strategy == "adaptive_spaced" else 3)).date().isoformat()
    )

    execute_sql(
        """INSERT INTO study_topics (id, user_id, subject_id, chapter_id, title, difficulty, confidence_level, status, total_study_minutes, revision_count, initial_learned_at, last_studied_at, next_revision_at, revision_strategy, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)""",
        (tid, g.user["id"], subject_id, chapter_id, title, difficulty, confidence, status, minutes, now_str, now_str, next_rev, strategy, notes),
    )

    if is_weak:
        execute_sql(
            """INSERT INTO revision_tasks (id, user_id, study_topic_id, title, subject_name, scheduled_date, estimated_minutes, priority, status, interval_days, reason)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'high', 'pending', 1, ?)""",
            (
                new_id(),
                g.user["id"],
                tid,
                f"Recall weak topic: {title}",
                subject.get("name") or "General",
                next_rev,
                max(15, min(60, minutes or 25)),
                "Marked weak in Study Tracker — queued for pending recall.",
            ),
        )

    if ab_allowed:
        execute_sql(
            "INSERT OR IGNORE INTO ab_experiments (id, user_id, study_topic_id, strategy) VALUES (?, ?, ?, ?)",
            (new_id(), g.user["id"], tid, strategy),
        )

    # Auto-schedule Day 1, 3, 7, 14, 30 delayed recall assessments (Phase 4)
    schedule_recall_checkpoints_for_topic(user_id=g.user["id"], study_topic_id=tid, strategy_type=strategy)

    if minutes > 0 and has_consent(g.user["id"], "data_collection_consent"):
        execute_sql(
            """INSERT INTO study_sessions (id, user_id, study_topic_id, subject_id, duration_minutes, confidence_level, difficulty, session_type, notes)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'study', ?)""",
            (new_id(), g.user["id"], tid, subject_id, minutes, confidence, difficulty, notes or f"Started {title}"),
        )
        execute_sql("UPDATE users SET xp = xp + 15 WHERE id = ?", (g.user["id"],))

    topic = query_one("SELECT * FROM study_topics WHERE id = ?", (tid,))
    return jsonify({"topic": topic}), 201


@tracker_bp.patch("/topics/<topic_id>")
@require_auth
def update_topic(topic_id: str):
    existing = query_one("SELECT * FROM study_topics WHERE id = ? AND user_id = ?", (topic_id, g.user["id"]))
    if not existing:
        return jsonify({"error": "Topic not found."}), 404

    body = request.get_json(silent=True) or {}
    title = sanitize_text(body["title"], 160) if body.get("title") else existing["title"]
    difficulty = body.get("difficulty") if body.get("difficulty") in ("easy", "medium", "hard") else existing["difficulty"]
    confidence = clamp_int(body["confidenceLevel"], 1, 5, existing["confidence_level"]) if "confidenceLevel" in body else existing["confidence_level"]
    status = body.get("status") if body.get("status") in ("not_started", "learning", "completed", "mastered") else existing["status"]
    notes = sanitize_text(body["notes"], 1500) if "notes" in body else existing["notes"]

    execute_sql(
        """UPDATE study_topics SET title=?, difficulty=?, confidence_level=?, status=?, notes=?, updated_at=datetime('now')
           WHERE id=? AND user_id=?""",
        (title, difficulty, confidence, status, notes, topic_id, g.user["id"]),
    )
    topic = query_one("SELECT * FROM study_topics WHERE id = ?", (topic_id,))
    return jsonify({"topic": topic})


@tracker_bp.delete("/topics/<topic_id>")
@require_auth
def delete_topic(topic_id: str):
    changed = execute_sql("DELETE FROM study_topics WHERE id = ? AND user_id = ?", (topic_id, g.user["id"]))
    if changed == 0:
        return jsonify({"error": "Topic not found."}), 404
    return jsonify({"ok": True})


@tracker_bp.post("/sessions")
@require_auth
def log_session():
    consent_err = require_consent_flag(g.user["id"], "data_collection_consent", "Study session activity logging")
    if consent_err:
        return consent_err

    body = request.get_json(silent=True) or {}
    study_topic_id = body.get("studyTopicId")
    topic = query_one("SELECT * FROM study_topics WHERE id = ? AND user_id = ?", (study_topic_id, g.user["id"]))
    if not topic:
        return jsonify({"error": "Study topic not found."}), 404

    duration = clamp_int(body.get("durationMinutes"), 1, 480, 25)
    confidence = clamp_int(body.get("confidenceLevel"), 1, 5, topic["confidence_level"])
    difficulty = body.get("difficulty") if body.get("difficulty") in ("easy", "medium", "hard") else topic["difficulty"]
    session_type = body.get("sessionType") if body.get("sessionType") in ("study", "revision", "practice") else "study"
    notes = sanitize_text(body.get("notes") or "", 1000)
    studied_at = (
        sanitize_text(body["studiedAt"], 32)
        if body.get("studiedAt")
        else datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    )

    session_id = new_id()
    execute_sql(
        """INSERT INTO study_sessions (id, user_id, study_topic_id, subject_id, duration_minutes, confidence_level, difficulty, session_type, notes, studied_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (session_id, g.user["id"], topic["id"], topic["subject_id"], duration, confidence, difficulty, session_type, notes, studied_at),
    )

    add_rev = 1 if session_type == "revision" else 0
    next_rev_expr = (
        (datetime.now(timezone.utc) + timedelta(days=max(1, min(30, 1 + ((topic.get("revision_count") or 0) + 1) * 2))))
        .date()
        .isoformat()
        if session_type == "revision"
        else topic.get("next_revision_at")
    )
    execute_sql(
        """UPDATE study_topics
           SET total_study_minutes = total_study_minutes + ?,
               revision_count = revision_count + ?,
               confidence_level = ?,
               difficulty = ?,
               last_studied_at = ?,
               next_revision_at = COALESCE(?, next_revision_at),
               notes = CASE WHEN ? != '' THEN ? ELSE notes END,
               updated_at = datetime('now')
           WHERE id = ?""",
        (duration, add_rev, confidence, difficulty, studied_at, next_rev_expr, notes, notes, topic["id"]),
    )
    if session_type == "revision":
        execute_sql(
            """UPDATE revision_tasks
               SET status = 'completed', completed_at = ?
               WHERE study_topic_id = ? AND user_id = ? AND status = 'pending'""",
            (studied_at, topic["id"], g.user["id"]),
        )
    execute_sql("UPDATE users SET xp = xp + ? WHERE id = ?", (20 if session_type == "revision" else 15, g.user["id"]))

    updated_topic = query_one("SELECT * FROM study_topics WHERE id = ?", (topic["id"],))
    session = query_one("SELECT * FROM study_sessions WHERE id = ?", (session_id,))
    return jsonify({"session": session, "topic": updated_topic}), 201
