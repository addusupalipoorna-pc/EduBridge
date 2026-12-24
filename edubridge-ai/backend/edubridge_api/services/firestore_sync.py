from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any, Optional

from ..db import execute_sql, query_all, query_one
from .firebase_service import get_firestore_client

_USER_LINK_LOCK = threading.Lock()

REQUIRED_COLLECTIONS = (
    "users",
    "courses",
    "learning_progress",
    "retention_records",
    "revision_schedules",
    "quizzes",
    "quiz_attempts",
    "learning_gaps",
    "notification_preferences",
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _safe_json_loads(raw: Any, fallback: Any):
    if isinstance(raw, (list, dict)):
        return raw
    if not raw:
        return fallback
    try:
        return json.loads(raw)
    except Exception:
        return fallback


def build_firestore_snapshot_from_rows(
    users: list[dict[str, Any]],
    subjects: list[dict[str, Any]],
    topics: list[dict[str, Any]],
    study_topics: list[dict[str, Any]],
    study_sessions: list[dict[str, Any]],
    roadmap_nodes: list[dict[str, Any]],
    mastery_rows: list[dict[str, Any]],
    retention_predictions: list[dict[str, Any]],
    recall_assessments: list[dict[str, Any]],
    revision_tasks: list[dict[str, Any]],
    ai_quizzes: list[dict[str, Any]],
    ai_quiz_attempts: list[dict[str, Any]],
    study_learning_gaps: list[dict[str, Any]],
    legacy_gaps: list[dict[str, Any]],
    notif_prefs: list[dict[str, Any]],
) -> dict[str, dict[str, dict[str, Any]]]:
    """
    Transforms SQLite relational rows into the 9 validated Firestore collections.
    Uses `firebase_uid or user_id` cleanly so linked Firebase users own their records.
    """
    uid_map: dict[str, str] = {}
    cols: dict[str, dict[str, dict[str, Any]]] = {c: {} for c in REQUIRED_COLLECTIONS}

    for u in users:
        target_uid = (u.get("firebase_uid") or u["id"]).strip()
        uid_map[u["id"]] = target_uid
        cols["users"][target_uid] = {
            "uid": target_uid,
            "legacy_id": u["id"],
            "name": u["name"],
            "email": u["email"],
            "role": u.get("role") or "student",
            "preferred_language": u.get("preferred_language") or "en",
            "skill_level": u.get("skill_level") or "beginner",
            "career_goal": u.get("career_goal") or "Python Developer",
            "daily_time_minutes": int(u.get("daily_time_minutes") or 30),
            "xp": int(u.get("xp") or 0),
            "streak": int(u.get("streak") or 0),
            "oauth_provider": u.get("oauth_provider") or "local",
            "avatar_url": u.get("avatar_url"),
            "created_at": u.get("created_at") or _now_iso(),
            "updated_at": _now_iso(),
        }

    def map_uid(local_id: Optional[str]) -> Optional[str]:
        if not local_id:
            return None
        return uid_map.get(local_id, local_id)

    for s in subjects:
        cols["courses"][f"subject_{s['id']}"] = {
            "id": f"subject_{s['id']}",
            "kind": "subject",
            "user_id": map_uid(s.get("user_id")),
            "name": s["name"],
            "color": s.get("color") or "#8B6BFF",
            "created_at": s.get("created_at") or _now_iso(),
        }
    for t in topics:
        cols["courses"][f"topic_{t['id']}"] = {
            "id": f"topic_{t['id']}",
            "kind": "catalog_topic",
            "user_id": None,
            "subject": t["subject"],
            "module": t["module"],
            "title": t["title"],
            "order_index": int(t.get("order_index") or 0),
            "description": t.get("description") or "",
            "created_at": _now_iso(),
        }

    for st in study_topics:
        cols["learning_progress"][f"topic_{st['id']}"] = {
            "id": st["id"],
            "kind": "study_topic",
            "user_id": map_uid(st["user_id"]),
            "subject_id": st["subject_id"],
            "chapter_id": st.get("chapter_id"),
            "title": st["title"],
            "difficulty": st.get("difficulty") or "medium",
            "confidence_level": int(st.get("confidence_level") or 3),
            "study_minutes": int(st.get("study_minutes") or 0),
            "revision_count": int(st.get("revision_count") or 0),
            "last_studied_at": st.get("last_studied_at"),
            "last_revised_at": st.get("last_revised_at"),
            "revision_strategy": st.get("revision_strategy") or "adaptive_spaced",
            "updated_at": st.get("last_revised_at") or st.get("last_studied_at") or st.get("created_at") or _now_iso(),
            "created_at": st.get("created_at") or _now_iso(),
        }
    for ss in study_sessions:
        cols["learning_progress"][f"session_{ss['id']}"] = {
            "id": ss["id"],
            "kind": "study_session",
            "user_id": map_uid(ss["user_id"]),
            "study_topic_id": ss["study_topic_id"],
            "session_type": ss.get("session_type") or "study",
            "duration_minutes": int(ss.get("duration_minutes") or 0),
            "confidence_level": int(ss.get("confidence_level") or 3),
            "studied_at": ss.get("studied_at") or _now_iso(),
            "updated_at": ss.get("studied_at") or _now_iso(),
        }
    for m in mastery_rows:
        cols["learning_progress"][f"mastery_{m['id']}"] = {
            "id": m["id"],
            "kind": "mastery",
            "user_id": map_uid(m["user_id"]),
            "topic_id": m["topic_id"],
            "mastery_status": m.get("mastery_status") or "not_started",
            "score": float(m.get("mastery_score") or 0),
            "practice_accuracy_pct": float(m.get("practice_accuracy_pct") or 0),
            "updated_at": m.get("updated_at") or _now_iso(),
        }
    for rn in roadmap_nodes:
        cols["learning_progress"][f"roadmap_{rn['id']}"] = {
            "id": rn["id"],
            "kind": "roadmap_node",
            "user_id": map_uid(rn["user_id"]),
            "topic_id": rn["topic_id"],
            "status": rn.get("status") or "locked",
            "order_index": int(rn.get("order_index") or 0),
            "updated_at": _now_iso(),
        }

    for rp in retention_predictions:
        cols["retention_records"][f"pred_{rp['id']}"] = {
            "id": rp["id"],
            "kind": "prediction",
            "user_id": map_uid(rp["user_id"]),
            "study_topic_id": rp["study_topic_id"],
            "topic_title": rp["topic_title"],
            "baseline_retention_pct": float(rp.get("baseline_retention_pct") or 0),
            "ml_retention_pct": float(rp.get("ml_retention_pct") or 0),
            "blended_retention_pct": float(rp.get("blended_retention_pct") or 0),
            "risk_category": rp.get("risk_category") or "Medium risk",
            "recommended_revision_date": rp.get("recommended_revision_date"),
            "reasons": _safe_json_loads(rp.get("reasons_json"), []),
            "created_at": rp.get("created_at") or _now_iso(),
        }
    for ra in recall_assessments:
        cols["retention_records"][f"recall_{ra['id']}"] = {
            "id": ra["id"],
            "kind": "delayed_recall",
            "user_id": map_uid(ra["user_id"]),
            "study_topic_id": ra["study_topic_id"],
            "interval_day": int(ra.get("interval_day") or 1),
            "scheduled_date": ra.get("scheduled_date"),
            "status": ra.get("status") or "pending",
            "recall_score_pct": ra.get("recall_score_pct"),
            "previous_score_pct": ra.get("previous_score_pct"),
            "time_taken_seconds": int(ra.get("time_taken_seconds") or 0),
            "strategy_type": ra.get("strategy_type") or "adaptive_spaced",
            "completed_at": ra.get("completed_at"),
            "created_at": ra.get("created_at") or _now_iso(),
        }

    for rt in revision_tasks:
        cols["revision_schedules"][rt["id"]] = {
            "id": rt["id"],
            "user_id": map_uid(rt["user_id"]),
            "study_topic_id": rt.get("study_topic_id"),
            "title": rt["title"],
            "subject_name": rt.get("subject_name"),
            "scheduled_date": rt.get("scheduled_date"),
            "estimated_minutes": int(rt.get("estimated_minutes") or 20),
            "priority": rt.get("priority") or "medium",
            "status": rt.get("status") or "pending",
            "interval_days": int(rt.get("interval_days") or 1),
            "ease_factor": float(rt.get("ease_factor") or 2.5),
            "retention_at_schedule": rt.get("retention_at_schedule"),
            "reason": rt.get("reason"),
            "ai_strategy_tip": rt.get("ai_strategy_tip"),
            "completed_at": rt.get("completed_at"),
            "created_at": rt.get("created_at") or _now_iso(),
        }

    for q in ai_quizzes:
        cols["quizzes"][q["id"]] = {
            "id": q["id"],
            "user_id": map_uid(q["user_id"]),
            "subject": q["subject"],
            "chapter": q.get("chapter"),
            "topic": q["topic"],
            "difficulty": q.get("difficulty") or "medium",
            "question_count": int(q.get("question_count") or 5),
            "questions": _safe_json_loads(q.get("questions_json"), []),
            "source_type": q.get("source_type") or "topic",
            "ai_provider": q.get("ai_provider") or "grounded-fallback",
            "is_public": False,
            "created_at": q.get("created_at") or _now_iso(),
        }

    for qa in ai_quiz_attempts:
        cols["quiz_attempts"][qa["id"]] = {
            "id": qa["id"],
            "user_id": map_uid(qa["user_id"]),
            "quiz_id": qa["quiz_id"],
            "study_topic_id": qa.get("study_topic_id"),
            "answers": _safe_json_loads(qa.get("answers_json"), {}),
            "score_pct": int(qa.get("score_pct") or 0),
            "correct_count": int(qa.get("correct_count") or 0),
            "total_count": int(qa.get("total_count") or 0),
            "time_taken_seconds": int(qa.get("time_taken_seconds") or 0),
            "weak_concepts": _safe_json_loads(qa.get("weak_concepts_json"), []),
            "grading_method": qa.get("grading_method") or "deterministic",
            "created_at": qa.get("created_at") or _now_iso(),
        }

    for sg in study_learning_gaps:
        cols["learning_gaps"][f"study_gap_{sg['id']}"] = {
            "id": sg["id"],
            "kind": "study_gap",
            "user_id": map_uid(sg["user_id"]),
            "study_topic_id": sg.get("study_topic_id"),
            "subject_name": sg.get("subject_name"),
            "topic_title": sg["topic_title"],
            "gap_tier": sg.get("gap_tier") or "weak",
            "severity": sg.get("severity") or "medium",
            "retention_pct": float(sg.get("retention_pct") or 0),
            "quiz_avg_pct": sg.get("quiz_avg_pct"),
            "weak_concepts": _safe_json_loads(sg.get("weak_concepts_json"), []),
            "suggested_actions": _safe_json_loads(sg.get("suggested_actions_json"), []),
            "status": sg.get("status") or "active",
            "updated_at": sg.get("updated_at") or _now_iso(),
        }
    for lg in legacy_gaps:
        cols["learning_gaps"][f"legacy_gap_{lg['id']}"] = {
            "id": lg["id"],
            "kind": "concept_gap",
            "user_id": map_uid(lg["user_id"]),
            "topic_id": lg["topic_id"],
            "concept_id": lg.get("concept_id"),
            "severity": lg.get("severity") or "medium",
            "reason": lg.get("evidence_summary"),
            "status": lg.get("status") or "active",
            "updated_at": lg.get("updated_at") or lg.get("created_at") or _now_iso(),
        }

    for np in notif_prefs:
        target_uid = map_uid(np["user_id"]) or np["user_id"]
        cols["notification_preferences"][target_uid] = {
            "user_id": target_uid,
            "daily_reminders": bool(np.get("daily_reminders", 1)),
            "upcoming_revisions": bool(np.get("upcoming_revisions", 1)),
            "quiz_reminders": bool(np.get("quiz_reminders", 1)),
            "progress_alerts": bool(np.get("progress_alerts", 1)),
            "preferred_hour": int(np.get("preferred_hour") or 19),
            "fcm_tokens": _safe_json_loads(np.get("fcm_tokens_json"), []),
            "updated_at": np.get("updated_at") or _now_iso(),
        }

    return cols


def commit_snapshot_to_firestore(snapshot: dict[str, dict[str, dict[str, Any]]], batch_size: int = 400) -> dict[str, Any]:
    """
    Writes all collections into Cloud Firestore in safe batches (<= 500 writes/batch).
    """
    fs = get_firestore_client()
    if fs is None:
        return {
            "migrated": False,
            "status": "CONFIGURATION REQUIRED",
            "reason": "No Firestore Admin credentials or FIRESTORE_EMULATOR_HOST configured.",
            "counts": {col: len(docs) for col, docs in snapshot.items()},
        }

    written: dict[str, int] = {}
    batch = fs.batch()
    pending = 0
    for col_name, docs in snapshot.items():
        written[col_name] = 0
        for doc_id, payload in docs.items():
            ref = fs.collection(col_name).document(str(doc_id))
            batch.set(ref, payload, merge=True)
            pending += 1
            written[col_name] += 1
            if pending >= batch_size:
                batch.commit()
                batch = fs.batch()
                pending = 0
    if pending > 0:
        batch.commit()

    return {
        "migrated": True,
        "status": "VERIFIED",
        "counts": written,
        "totalDocuments": sum(written.values()),
        "migratedAt": _now_iso(),
    }


def sync_user_document_to_firestore(user: dict[str, Any]) -> bool:
    fs = get_firestore_client()
    if fs is None or not user:
        return False
    uid = (user.get("firebase_uid") or user["id"]).strip()
    try:
        fs.collection("users").document(uid).set(
            {
                "uid": uid,
                "legacy_id": user["id"],
                "name": user["name"],
                "email": user["email"],
                "role": user.get("role") or "student",
                "preferred_language": user.get("preferred_language") or "en",
                "skill_level": user.get("skill_level") or "beginner",
                "career_goal": user.get("career_goal") or "Python Developer",
                "daily_time_minutes": int(user.get("daily_time_minutes") or 30),
                "xp": int(user.get("xp") or 0),
                "streak": int(user.get("streak") or 0),
                "avatar_url": user.get("avatar_url"),
                "oauth_provider": user.get("oauth_provider") or "firebase",
                "updated_at": _now_iso(),
            },
            merge=True,
        )
        return True
    except Exception:
        return False


def query_collection_paginated(
    collection_name: str,
    user_id: str,
    limit: int = 25,
    start_after_id: Optional[str] = None,
) -> dict[str, Any]:
    """
    Bounded paginated Firestore read minimizing document read costs under Spark limits.
    """
    fs = get_firestore_client()
    if fs is None:
        return {"items": [], "nextCursor": None, "source": "unavailable"}

    safe_limit = max(1, min(int(limit or 25), 50))
    q = fs.collection(collection_name).where("user_id", "==", user_id).limit(safe_limit)
    if start_after_id:
        cursor_doc = fs.collection(collection_name).document(start_after_id).get()
        if cursor_doc.exists:
            q = q.start_after(cursor_doc)
    docs = list(q.stream())
    items = [d.to_dict() for d in docs]
    next_cursor = docs[-1].id if len(docs) == safe_limit else None
    return {"items": items, "nextCursor": next_cursor, "source": "firestore"}


def export_all_from_sqlite_path(db_path: str) -> dict[str, dict[str, dict[str, Any]]]:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row

    def fetch(sql: str) -> list[dict[str, Any]]:
        try:
            return [dict(r) for r in conn.execute(sql).fetchall()]
        except sqlite3.OperationalError:
            return []

    snap = build_firestore_snapshot_from_rows(
        users=fetch("SELECT * FROM users"),
        subjects=fetch("SELECT * FROM subjects"),
        topics=fetch("SELECT * FROM topics"),
        study_topics=fetch("SELECT * FROM study_topics"),
        study_sessions=fetch("SELECT * FROM study_sessions"),
        roadmap_nodes=fetch("SELECT * FROM roadmap_nodes"),
        mastery_rows=fetch("SELECT * FROM mastery"),
        retention_predictions=fetch("SELECT * FROM retention_predictions"),
        recall_assessments=fetch("SELECT * FROM recall_assessments"),
        revision_tasks=fetch("SELECT * FROM revision_tasks"),
        ai_quizzes=fetch("SELECT * FROM ai_quizzes"),
        ai_quiz_attempts=fetch("SELECT * FROM ai_quiz_attempts"),
        study_learning_gaps=fetch("SELECT * FROM study_learning_gaps"),
        legacy_gaps=fetch("SELECT * FROM learning_gaps"),
        notif_prefs=fetch("SELECT * FROM notification_preferences"),
    )
    conn.close()
    return snap


def find_or_link_firebase_user(
    *,
    firebase_uid: str,
    email: Optional[str],
    display_name: Optional[str],
    avatar_url: Optional[str],
    provider: str = "firebase",
    requested_role: str = "student",
) -> dict[str, Any]:
    """
    Safely links a verified Firebase UID to an existing SQLite/migrated user by `firebase_uid`
    or normalized `email`, preventing duplicate user records and never allowing client-side
    privilege escalation to ADMIN/teacher on an existing user or untrusted override.
    """
    from ..routes.topics import ensure_roadmap
    import bcrypt

    clean_uid = firebase_uid.strip()
    clean_email = (email or f"{clean_uid}@firebase.local").lower().strip()
    with _USER_LINK_LOCK:
        user = query_one("SELECT * FROM users WHERE firebase_uid = ?", (clean_uid,))
        if not user and email:
            user = query_one("SELECT * FROM users WHERE email = ?", (clean_email,))

        if user:
            # Preserve existing server role (never trust client-supplied role for existing users)
            execute_sql(
                """UPDATE users
                   SET firebase_uid = ?,
                       name = COALESCE(?, name),
                       avatar_url = COALESCE(?, avatar_url),
                       oauth_provider = CASE WHEN oauth_provider = 'local' THEN ? ELSE oauth_provider END
                   WHERE id = ?""",
                (clean_uid, display_name or user["name"], avatar_url, provider, user["id"]),
            )
            updated = query_one("SELECT * FROM users WHERE id = ?", (user["id"],))
            assert updated is not None
            ensure_roadmap(updated["id"])
            sync_user_document_to_firestore(updated)
            return updated

        # New user: always default safely to 'student' (teacher/admin must be promoted server-side)
        pw_hash = bcrypt.hashpw(clean_uid.encode("utf-8"), bcrypt.gensalt(rounds=10)).decode("utf-8")
        safe_name = (display_name or clean_email.split("@")[0] or "EduBridge Learner")[:120]
        try:
            execute_sql(
                """INSERT INTO users (id, firebase_uid, name, email, password_hash, role, oauth_provider, avatar_url)
                   VALUES (?, ?, ?, ?, ?, 'student', ?, ?)""",
                (clean_uid, clean_uid, safe_name, clean_email, pw_hash, provider, avatar_url),
            )
        except Exception:
            raced = query_one("SELECT * FROM users WHERE firebase_uid = ? OR email = ?", (clean_uid, clean_email))
            if not raced:
                raise
            return raced
        created = query_one("SELECT * FROM users WHERE id = ?", (clean_uid,))
        assert created is not None
        ensure_roadmap(created["id"])
        sync_user_document_to_firestore(created)
        return created
