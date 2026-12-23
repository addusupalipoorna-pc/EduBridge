from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from flask import jsonify

from ..db import execute_sql, new_id, query_one, transaction


def get_user_consents(user_id: str) -> dict[str, Any]:
    row = query_one("SELECT * FROM user_consents WHERE user_id = ?", (user_id,))
    if not row:
        execute_sql("INSERT OR IGNORE INTO user_consents (user_id) VALUES (?)", (user_id,))
        row = query_one("SELECT * FROM user_consents WHERE user_id = ?", (user_id,))
    assert row is not None
    return row


def has_consent(user_id: str, flag_name: str) -> bool:
    consents = get_user_consents(user_id)
    return bool(consents.get(flag_name, 1))


def require_consent_flag(user_id: str, flag_name: str, feature_label: str):
    """Returns None if permitted, or a (response, 403) tuple when consent is disabled."""
    if has_consent(user_id, flag_name):
        return None
    return (
        jsonify(
            {
                "error": f"{feature_label} is disabled by your privacy settings ({flag_name}=false). Enable it on the Privacy & AI Transparency page to use this optional feature.",
                "consentRequired": flag_name,
            }
        ),
        403,
    )


def enforce_retention_cleanup(target_user_id: Optional[str] = None) -> dict[str, Any]:
    """
    Safely deletes expired optional learning & telemetry records older than each
    user's configured retention_policy_days while preserving accounts, subjects,
    and consent preferences.
    """
    from ..db import query_all

    if target_user_id:
        users = query_all(
            """SELECT u.id, COALESCE(uc.retention_policy_days, 365) as retention_days
               FROM users u LEFT JOIN user_consents uc ON uc.user_id = u.id
               WHERE u.id = ?""",
            (target_user_id,),
        )
    else:
        users = query_all(
            """SELECT u.id, COALESCE(uc.retention_policy_days, 365) as retention_days
               FROM users u LEFT JOIN user_consents uc ON uc.user_id = u.id"""
        )

    summary = {"usersEvaluated": len(users), "recordsDeleted": 0}
    now = datetime.now(timezone.utc)

    with transaction() as conn:
        for u in users:
            days = max(30, min(1825, int(u.get("retention_days") or 365)))
            cutoff_str = (now - timedelta(days=days)).strftime("%Y-%m-%d %H:%M:%S")
            uid = u["id"]
            user_deleted = 0

            cleanup_queries = [
                ("retention_predictions", "created_at"),
                ("study_sessions", "studied_at"),
                ("ai_quiz_attempts", "created_at"),
                ("ai_conversations", "created_at"),
                ("token_usage_logs", "created_at"),
                ("audit_logs", "created_at"),
            ]
            for tbl, col in cleanup_queries:
                cur = conn.execute(f"DELETE FROM {tbl} WHERE user_id = ? AND {col} < ?", (uid, cutoff_str))
                user_deleted += cur.rowcount

            if user_deleted > 0:
                summary["recordsDeleted"] += user_deleted
                conn.execute(
                    "INSERT INTO audit_logs (id, user_id, action, resource, status, detail) VALUES (?, ?, 'retention_cleanup', 'expired_records', 'ok', ?)",
                    (new_id(), uid, f"Purged {user_deleted} expired record(s) older than {days} days"),
                )

    return summary
