from datetime import datetime, timedelta, timezone

from flask import Blueprint, g, jsonify

from ..db import query_all, query_one
from ..middleware.auth import require_auth
from ..services.gemini_service import get_ai_config_status
from ..services.streak_service import sync_user_streak
from .topics import ensure_roadmap

dashboard_bp = Blueprint("dashboard", __name__)


def _parse_utc_ts(val: str | None, fallback_ms: float) -> float:
    if not val:
        return fallback_ms
    try:
        cleaned = str(val).replace(" ", "T")
        if not cleaned.endswith("Z") and "+" not in cleaned:
            cleaned += "Z"
        return datetime.fromisoformat(cleaned.replace("Z", "+00:00")).timestamp() * 1000.0
    except Exception:
        return fallback_ms


@dashboard_bp.get("/summary")
@require_auth
def summary():
    user_id = g.user["id"]
    ensure_roadmap(user_id)
    synced_streak = sync_user_streak(user_id)

    user = query_one("SELECT * FROM users WHERE id = ?", (user_id,))
    if not user:
        return jsonify({"error": "User not found."}), 404

    current_node = query_one(
        """SELECT rn.*, t.title, t.subject FROM roadmap_nodes rn JOIN topics t ON t.id=rn.topic_id
           WHERE rn.user_id=? AND (rn.status='current' OR rn.status='gap') ORDER BY rn.order_index ASC LIMIT 1""",
        (user_id,),
    )
    current_mastery = (
        query_one("SELECT * FROM mastery WHERE user_id=? AND topic_id=?", (user_id, current_node["topic_id"]))
        if current_node
        else None
    )

    total_problems = (query_one("SELECT COUNT(*) as n FROM practice_attempts WHERE user_id=?", (user_id,)) or {"n": 0})["n"]
    total_topics = (query_one("SELECT COUNT(*) as n FROM topics") or {"n": 0})["n"]
    completed_topics = (
        query_one("SELECT COUNT(*) as n FROM roadmap_nodes WHERE user_id=? AND status='completed'", (user_id,)) or {"n": 0}
    )["n"]

    skill_mastery = query_all(
        """SELECT t.subject as subject, AVG(m.mastery_score) as avg
           FROM mastery m JOIN topics t ON t.id = m.topic_id
           WHERE m.user_id = ? GROUP BY t.subject""",
        (user_id,),
    )
    active_gaps = query_all(
        """SELECT lg.*, c.title as concept_title, t.title as topic_title
           FROM learning_gaps lg JOIN concepts c ON c.id=lg.concept_id JOIN topics t ON t.id=lg.topic_id
           WHERE lg.user_id=? AND lg.status='active' ORDER BY lg.updated_at DESC LIMIT 5""",
        (user_id,),
    )
    subjects_count = (
        query_one("SELECT COUNT(*) as n FROM subjects WHERE user_id = ?", (user_id,)) or {"n": 0}
    )["n"]
    study_topics = query_all(
        """SELECT st.*, s.name as subject_name
           FROM study_topics st
           JOIN subjects s ON s.id = st.subject_id
           WHERE st.user_id = ?
           ORDER BY COALESCE(st.last_studied_at, st.created_at) DESC""",
        (user_id,),
    )
    latest_predictions = query_all(
        """SELECT rp.* FROM retention_predictions rp
           INNER JOIN (
             SELECT study_topic_id, MAX(created_at) as max_dt
             FROM retention_predictions WHERE user_id = ? GROUP BY study_topic_id
           ) latest ON latest.study_topic_id = rp.study_topic_id AND latest.max_dt = rp.created_at
           WHERE rp.user_id = ?""",
        (user_id, user_id),
    )

    if latest_predictions:
        avg_ret_score = round(sum(p["blended_retention_pct"] for p in latest_predictions) / len(latest_predictions))
        topics_at_risk = sum(1 for p in latest_predictions if p["risk_category"] in ("High risk", "Critical risk"))
    elif study_topics:
        avg_ret_score = round((sum(t["confidence_level"] for t in study_topics) / len(study_topics)) * 18)
        topics_at_risk = sum(1 for t in study_topics if t["confidence_level"] <= 2)
    else:
        avg_ret_score = 0
        topics_at_risk = 0

    topics_mastered = sum(1 for t in study_topics if t["status"] == "mastered")
    total_topics_learned = len(study_topics)
    pending_revisions = (
        query_one("SELECT COUNT(*) as n FROM revision_tasks WHERE user_id = ? AND status = 'pending'", (user_id,)) or {"n": 0}
    )["n"]
    quiz_stats = query_one("SELECT COUNT(*) as cnt, AVG(score_pct) as avg FROM ai_quiz_attempts WHERE user_id = ?", (user_id,))

    sessions = query_all(
        "SELECT duration_minutes, session_type, studied_at FROM study_sessions WHERE user_id = ? ORDER BY studied_at ASC",
        (user_id,),
    )

    now_dt = datetime.now(timezone.utc)
    weekly_map = {}
    for i in range(6, -1, -1):
        d = now_dt - timedelta(days=i)
        weekly_map[d.date().isoformat()] = {"day": d.strftime("%a"), "minutes": 0, "xp": 0}

    monthly_study_minutes = 0
    now_ms = now_dt.timestamp() * 1000.0
    for s in sessions:
        day_key = str(s.get("studied_at") or "")[:10]
        if day_key in weekly_map:
            mins = s.get("duration_minutes") or 0
            weekly_map[day_key]["minutes"] += mins
            weekly_map[day_key]["xp"] += mins * 2
        dt_ms = _parse_utc_ts(s.get("studied_at"), now_ms)
        if now_ms - dt_ms <= 30 * 86400000.0:
            monthly_study_minutes += s.get("duration_minutes") or 0

    weekly_study_stats = list(weekly_map.values())
    weekly_study_minutes = sum(d["minutes"] for d in weekly_study_stats)

    recommendations = []
    critical_preds = sorted(
        [p for p in latest_predictions if p["risk_category"] in ("Critical risk", "High risk")],
        key=lambda p: p["blended_retention_pct"],
    )
    if critical_preds:
        recommendations.append(
            {
                "id": "rec_retention",
                "priority": "high",
                "title": f'Review "{critical_preds[0]["topic_title"]}"',
                "reason": f"Estimated retention is {round(critical_preds[0]['blended_retention_pct'])}% ({critical_preds[0]['risk_category']}). Scheduled review prevents rapid decay.",
                "actionLabel": "Open Retention AI",
                "actionUrl": "/retention",
            }
        )
    if active_gaps:
        recommendations.append(
            {
                "id": "rec_gap",
                "priority": "high",
                "title": f'Close gap in "{active_gaps[0]["concept_title"]}"',
                "reason": active_gaps[0]["evidence_summary"],
                "actionLabel": "Practice Remediation",
                "actionUrl": f"/learn/{active_gaps[0]['topic_id']}",
            }
        )
    if pending_revisions > 0:
        recommendations.append(
            {
                "id": "rec_planner",
                "priority": "medium",
                "title": f"Complete {pending_revisions} pending revision{'s' if pending_revisions > 1 else ''}",
                "reason": "Completing scheduled spaced-repetition sessions stabilizes long-term recall.",
                "actionLabel": "Open Revision Planner",
                "actionUrl": "/planner",
            }
        )
    if not recommendations:
        recommendations.append(
            {
                "id": "rec_quiz",
                "priority": "low",
                "title": "Take an AI Diagnostic Quiz",
                "reason": "Generate a tailored quiz to verify mastery and feed new calibration data into the ML model.",
                "actionLabel": "Open Quiz Studio",
                "actionUrl": "/quizzes",
            }
        )

    pred_by_topic = {p["study_topic_id"]: p for p in latest_predictions}

    if not skill_mastery and study_topics:
        subj_buckets = {}
        for st in study_topics:
            sname = st.get("subject_name") or "General"
            pred = pred_by_topic.get(st["id"])
            val = float(pred["blended_retention_pct"]) if pred else float((st.get("confidence_level") or 3) * 18)
            subj_buckets.setdefault(sname, []).append(val)
        skill_mastery_rows = [
            {"subject": sname, "score": round(sum(vals) / len(vals))}
            for sname, vals in subj_buckets.items()
        ]
    else:
        skill_mastery_rows = [{"subject": s["subject"], "score": round(s["avg"] or 0)} for s in skill_mastery]

    active_tracked = next((t for t in study_topics if t.get("status") != "mastered"), None) or (
        study_topics[0] if study_topics else None
    )
    tracked_continue = None
    if active_tracked:
        t_pred = pred_by_topic.get(active_tracked["id"])
        t_progress = (
            round(t_pred["blended_retention_pct"])
            if t_pred
            else round(((active_tracked.get("confidence_level") or 3) / 5.0) * 100)
        )
        tracked_continue = {
            "topicId": active_tracked["id"],
            "title": active_tracked["title"],
            "subject": active_tracked.get("subject_name") or "General",
            "chapterName": active_tracked.get("chapter_name") or "",
            "progress": t_progress,
            "studyMinutes": active_tracked.get("total_study_minutes") or 0,
            "totalMinutes": active_tracked.get("total_study_minutes") or 0,
            "revisionCount": active_tracked.get("revision_count") or 0,
            "riskCategory": t_pred.get("risk_category") if t_pred else None,
            "nextRevisionDate": t_pred.get("recommended_revision_date") if t_pred else None,
            "actionUrl": "/tracker",
        }

    overall_progress = avg_ret_score if study_topics else 0

    return jsonify(
        {
            "user": {
                "id": user["id"],
                "name": user["name"],
                "role": user["role"],
                "xp": user["xp"],
                "streak": synced_streak,
                "preferred_language": user["preferred_language"],
                "skill_level": user["skill_level"],
                "daily_time_minutes": user["daily_time_minutes"],
            },
            "hasTrackedTopics": len(study_topics) > 0,
            "subjectsCount": subjects_count,
            "continueLearning": tracked_continue,
            "overallProgress": overall_progress,
            "progressPct": tracked_continue["progress"] if tracked_continue else 0,
            "problemsSolved": total_problems + (quiz_stats["cnt"] if quiz_stats else 0),
            "retentionScore": avg_ret_score,
            "totalTopicsLearned": total_topics_learned,
            "topicsAtRisk": topics_at_risk + len(active_gaps),
            "topicsMastered": topics_mastered,
            "pendingRevisions": pending_revisions,
            "quizPerformancePct": round(quiz_stats["avg"]) if (quiz_stats and quiz_stats["avg"]) else 0,
            "quizAttemptsCount": quiz_stats["cnt"] if quiz_stats else 0,
            "weeklyStudyMinutes": weekly_study_minutes,
            "monthlyStudyMinutes": monthly_study_minutes,
            "weeklyStudyStats": weekly_study_stats,
            "stats": {
                "problems": total_problems,
                "topics": completed_topics,
                "totalTopics": total_topics,
                "streak": synced_streak,
            },
            "skillMastery": skill_mastery_rows,
            "learningGaps": [
                {
                    "topic": g_row["topic_title"],
                    "concept": g_row["concept_title"],
                    "severity": g_row["severity"],
                    "evidence": g_row["evidence_summary"],
                }
                for g_row in active_gaps
            ],
            "recommendations": recommendations,
            "aiConfig": get_ai_config_status(),
        }
    )
