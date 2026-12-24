from __future__ import annotations

import json
import os
import threading
from datetime import datetime, timezone
from typing import Optional

from flask import Blueprint, g, jsonify, request

from ..db import execute_sql, new_id, query_all, query_one
from ..middleware.auth import require_auth
from ..middleware.security import clamp_int, sanitize_text
from ..services.firebase_service import get_firebase_status, get_firestore_client, send_fcm_push

notifications_bp = Blueprint("notifications", __name__)
_SCHEDULER_STARTED = False
_SCHEDULER_LOCK = threading.Lock()


def _today_str() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def _get_or_init_prefs(user_id: str) -> dict:
    row = query_one("SELECT * FROM notification_preferences WHERE user_id = ?", (user_id,))
    if not row:
        execute_sql("INSERT OR IGNORE INTO notification_preferences (user_id) VALUES (?)", (user_id,))
        row = query_one("SELECT * FROM notification_preferences WHERE user_id = ?", (user_id,))
    assert row is not None
    try:
        tokens = json.loads(row.get("fcm_tokens_json") or "[]")
    except Exception:
        tokens = []
    return {
        "user_id": row["user_id"],
        "daily_reminders": bool(row.get("daily_reminders", 1)),
        "upcoming_revisions": bool(row.get("upcoming_revisions", 1)),
        "quiz_reminders": bool(row.get("quiz_reminders", 1)),
        "progress_alerts": bool(row.get("progress_alerts", 1)),
        "preferred_hour": int(row.get("preferred_hour") or 19),
        "device_count": len(tokens),
        "updated_at": row.get("updated_at"),
        "_tokens": tokens,
    }


def _mirror_prefs_to_firestore(user_id: str, prefs: dict) -> None:
    fs = get_firestore_client()
    if fs is None:
        return
    u = query_one("SELECT firebase_uid FROM users WHERE id = ?", (user_id,))
    target_uid = (u.get("firebase_uid") if u else None) or user_id
    try:
        fs.collection("notification_preferences").document(target_uid).set(
            {
                "user_id": target_uid,
                "daily_reminders": prefs["daily_reminders"],
                "upcoming_revisions": prefs["upcoming_revisions"],
                "quiz_reminders": prefs["quiz_reminders"],
                "progress_alerts": prefs["progress_alerts"],
                "preferred_hour": prefs["preferred_hour"],
                "fcm_tokens": prefs.get("_tokens", []),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            merge=True,
        )
    except Exception:
        pass


def run_due_reminders_check(user_id: Optional[str] = None) -> dict:
    """
    Spark-plan (₹0) local reminder checker: finds overdue/due-today revision tasks and
    delayed-recall assessments, generates deduplicated in-app notifications, and dispatches
    FCM multicast messages if device tokens + Admin SDK credentials are configured.
    """
    today = _today_str()
    users = (
        query_all("SELECT id, name FROM users WHERE id = ?", (user_id,))
        if user_id
        else query_all("SELECT id, name FROM users LIMIT 100")
    )
    created_count = 0
    fcm_results = []

    for u in users:
        uid = u["id"]
        prefs = _get_or_init_prefs(uid)
        if not (prefs["daily_reminders"] or prefs["upcoming_revisions"] or prefs["quiz_reminders"]):
            continue

        due_revs = query_all(
            "SELECT id, title, scheduled_date FROM revision_tasks WHERE user_id = ? AND status = 'pending' AND scheduled_date <= ?",
            (uid, today),
        )
        due_recalls = query_all(
            "SELECT id, interval_day, scheduled_date FROM recall_assessments WHERE user_id = ? AND status = 'pending' AND scheduled_date <= ?",
            (uid, today),
        )

        if due_revs and prefs["upcoming_revisions"]:
            msg_key = f"Revision Reminder ({today})"
            exists = query_one(
                "SELECT id FROM notifications WHERE user_id = ? AND title = ?",
                (uid, msg_key),
            )
            if not exists:
                titles = ", ".join(r["title"] for r in due_revs[:2])
                body = f"{len(due_revs)} revision task(s) due today ({titles}). Complete to keep retention >75%."
                execute_sql(
                    "INSERT INTO notifications (id, user_id, type, title, message, action_url) VALUES (?, ?, 'revision_reminder', ?, ?, '/planner')",
                    (new_id(), uid, msg_key, body),
                )
                created_count += 1
                if prefs["_tokens"]:
                    fcm_results.append(send_fcm_push(prefs["_tokens"], msg_key, body, {"action_url": "/planner"}))

        if due_recalls and prefs["quiz_reminders"]:
            msg_key = f"Delayed Recall Due ({today})"
            exists = query_one(
                "SELECT id FROM notifications WHERE user_id = ? AND title = ?",
                (uid, msg_key),
            )
            if not exists:
                body = f"{len(due_recalls)} delayed-recall assessment(s) ready (Day {due_recalls[0]['interval_day']}). Test memory recall now."
                execute_sql(
                    "INSERT INTO notifications (id, user_id, type, title, message, action_url) VALUES (?, ?, 'recall_reminder', ?, ?, '/retention')",
                    (new_id(), uid, msg_key, body),
                )
                created_count += 1
                if prefs["_tokens"]:
                    fcm_results.append(send_fcm_push(prefs["_tokens"], msg_key, body, {"action_url": "/retention"}))

    return {"checkedUsers": len(users), "notificationsCreated": created_count, "fcmDispatches": fcm_results}


def start_local_reminder_scheduler(app) -> None:
    """Starts a zero-cost background timer inside Flask for periodic revision reminders."""
    global _SCHEDULER_STARTED
    if app.config.get("TESTING") or os.getenv("PYTEST_CURRENT_TEST"):
        return
    with _SCHEDULER_LOCK:
        if _SCHEDULER_STARTED:
            return
        _SCHEDULER_STARTED = True

    def _tick():
        try:
            with app.app_context():
                run_due_reminders_check()
        except Exception:
            pass
        t = threading.Timer(1800.0, _tick)  # Every 30 minutes locally
        t.daemon = True
        t.start()

    initial = threading.Timer(15.0, _tick)
    initial.daemon = True
    initial.start()


@notifications_bp.get("/")
@require_auth
def list_notifications():
    items = query_all(
        "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 25",
        (g.user["id"],),
    )
    unread_count = sum(1 for n in items if not n["is_read"])
    prefs = _get_or_init_prefs(g.user["id"])
    prefs_public = {k: v for k, v in prefs.items() if k != "_tokens"}
    return jsonify({"notifications": items, "unreadCount": unread_count, "preferences": prefs_public})


@notifications_bp.get("/preferences")
@require_auth
def get_preferences():
    prefs = _get_or_init_prefs(g.user["id"])
    return jsonify(
        {
            "preferences": {k: v for k, v in prefs.items() if k != "_tokens"},
            "firebaseMessaging": get_firebase_status(),
        }
    )


@notifications_bp.put("/preferences")
@require_auth
def update_preferences():
    body = request.get_json(silent=True) or {}
    cur = _get_or_init_prefs(g.user["id"])
    daily = 1 if body.get("daily_reminders", cur["daily_reminders"]) else 0
    upcoming = 1 if body.get("upcoming_revisions", cur["upcoming_revisions"]) else 0
    quiz = 1 if body.get("quiz_reminders", cur["quiz_reminders"]) else 0
    progress = 1 if body.get("progress_alerts", cur["progress_alerts"]) else 0
    pref_hour = clamp_int(body.get("preferred_hour", cur["preferred_hour"]), 0, 23, 19)

    execute_sql(
        """UPDATE notification_preferences
           SET daily_reminders = ?, upcoming_revisions = ?, quiz_reminders = ?,
               progress_alerts = ?, preferred_hour = ?, updated_at = datetime('now')
           WHERE user_id = ?""",
        (daily, upcoming, quiz, progress, pref_hour, g.user["id"]),
    )
    updated = _get_or_init_prefs(g.user["id"])
    _mirror_prefs_to_firestore(g.user["id"], updated)
    return jsonify({"preferences": {k: v for k, v in updated.items() if k != "_tokens"}})


@notifications_bp.post("/fcm-token")
@require_auth
def register_fcm_token():
    body = request.get_json(silent=True) or {}
    token = sanitize_text(body.get("token"), 512)
    if not token or len(token) < 20:
        return jsonify({"error": "Valid FCM registration token is required."}), 400
    prefs = _get_or_init_prefs(g.user["id"])
    tokens = [t for t in prefs["_tokens"] if isinstance(t, str)]
    if token not in tokens:
        tokens.append(token)
        tokens = tokens[-5:]  # Keep up to 5 active devices per user
        execute_sql(
            "UPDATE notification_preferences SET fcm_tokens_json = ?, updated_at = datetime('now') WHERE user_id = ?",
            (json.dumps(tokens), g.user["id"]),
        )
        prefs["_tokens"] = tokens
        _mirror_prefs_to_firestore(g.user["id"], prefs)
    return jsonify({"ok": True, "deviceCount": len(tokens)})


@notifications_bp.delete("/fcm-token")
@require_auth
def unregister_fcm_token():
    body = request.get_json(silent=True) or {}
    token = str(body.get("token") or "").strip()
    prefs = _get_or_init_prefs(g.user["id"])
    tokens = [t for t in prefs["_tokens"] if t != token] if token else []
    execute_sql(
        "UPDATE notification_preferences SET fcm_tokens_json = ?, updated_at = datetime('now') WHERE user_id = ?",
        (json.dumps(tokens), g.user["id"]),
    )
    prefs["_tokens"] = tokens
    _mirror_prefs_to_firestore(g.user["id"], prefs)
    return jsonify({"ok": True, "deviceCount": len(tokens)})


@notifications_bp.post("/check-reminders")
@require_auth
def trigger_user_reminders_check():
    res = run_due_reminders_check(user_id=g.user["id"])
    return jsonify(res)


@notifications_bp.post("/<notif_id>/read")
@require_auth
def mark_read(notif_id: str):
    execute_sql("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?", (notif_id, g.user["id"]))
    return jsonify({"ok": True})


@notifications_bp.post("/read-all")
@require_auth
def mark_all_read():
    execute_sql("UPDATE notifications SET is_read = 1 WHERE user_id = ?", (g.user["id"],))
    return jsonify({"ok": True})
