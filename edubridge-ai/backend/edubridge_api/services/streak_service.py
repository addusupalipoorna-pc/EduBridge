from datetime import date, datetime, timedelta, timezone

from ..db import execute_sql, query_all


def _extract_iso_date(raw_ts: str | None) -> date | None:
    if not raw_ts:
        return None
    s = str(raw_ts).strip()
    if len(s) >= 10:
        try:
            return date.fromisoformat(s[:10])
        except ValueError:
            pass
    try:
        cleaned = s.replace(" ", "T")
        if not cleaned.endswith("Z") and "+" not in cleaned:
            cleaned += "Z"
        return datetime.fromisoformat(cleaned.replace("Z", "+00:00")).date()
    except Exception:
        return None


def compute_user_streak(user_id: str) -> int:
    """Compute consecutive active days ending today (or yesterday) from real learner activity."""
    active_dates: set[date] = set()

    queries = [
        ("SELECT studied_at AS ts FROM study_sessions WHERE user_id = ?", (user_id,)),
        ("SELECT created_at AS ts FROM ai_quiz_attempts WHERE user_id = ?", (user_id,)),
        ("SELECT completed_at AS ts FROM revision_tasks WHERE user_id = ? AND completed_at IS NOT NULL", (user_id,)),
        ("SELECT completed_at AS ts FROM recall_assessments WHERE user_id = ? AND completed_at IS NOT NULL", (user_id,)),
        ("SELECT created_at AS ts FROM practice_attempts WHERE user_id = ?", (user_id,)),
    ]

    for sql, params in queries:
        try:
            rows = query_all(sql, params)
        except Exception:
            rows = []
        for row in rows:
            d = _extract_iso_date(row.get("ts"))
            if d:
                active_dates.add(d)

    if not active_dates:
        return 0

    today = datetime.now(timezone.utc).date()
    if today in active_dates:
        cursor = today
    elif (today - timedelta(days=1)) in active_dates:
        cursor = today - timedelta(days=1)
    else:
        return 0

    streak = 0
    while cursor in active_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def sync_user_streak(user_id: str) -> int:
    """Recompute user streak from activity history and keep users.streak synchronized."""
    streak = compute_user_streak(user_id)
    try:
        execute_sql("UPDATE users SET streak = ? WHERE id = ?", (streak, user_id))
    except Exception:
        pass
    return streak
