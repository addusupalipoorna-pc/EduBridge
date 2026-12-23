import json
from datetime import datetime, timedelta, timezone

from flask import Blueprint, Response, g, jsonify, request

from ..db import query_all, query_one
from ..middleware.auth import require_auth
from ..middleware.consent import has_consent
from ..services.gemini_service import generate_weekly_insight_with_gemini

analytics_bp = Blueprint("analytics", __name__)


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


@analytics_bp.get("/overview")
@require_auth
def overview():
    user_id = g.user["id"]
    subject_filter = request.args.get("subject", "all")

    subjects = query_all("SELECT * FROM subjects WHERE user_id = ?", (user_id,))
    study_topics = query_all(
        """SELECT st.*, s.name as subject_name, s.color as subject_color
           FROM study_topics st JOIN subjects s ON s.id = st.subject_id
           WHERE st.user_id = ?""",
        (user_id,),
    )

    filtered_topics = (
        study_topics
        if subject_filter == "all"
        else [t for t in study_topics if t["subject_id"] == subject_filter or t["subject_name"] == subject_filter]
    )

    sessions = query_all(
        """SELECT ss.*, s.name as subject_name
           FROM study_sessions ss JOIN subjects s ON s.id = ss.subject_id
           WHERE ss.user_id = ? ORDER BY ss.studied_at ASC""",
        (user_id,),
    )
    quiz_attempts = query_all(
        """SELECT a.*, q.subject, q.topic, q.difficulty
           FROM ai_quiz_attempts a JOIN ai_quizzes q ON q.id = a.quiz_id
           WHERE a.user_id = ? ORDER BY a.created_at ASC""",
        (user_id,),
    )
    practice_attempts = query_all(
        """SELECT pa.*, t.title as topic_title, t.subject
           FROM practice_attempts pa JOIN topics t ON t.id = pa.topic_id
           WHERE pa.user_id = ? ORDER BY pa.created_at ASC""",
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

    subject_performance = []
    for sub in subjects:
        sub_topics = [t for t in study_topics if t["subject_id"] == sub["id"]]
        total_minutes = sum(t.get("total_study_minutes") or 0 for t in sub_topics)
        avg_conf = round((sum(t["confidence_level"] for t in sub_topics) / len(sub_topics)) * 20) if sub_topics else 0
        sub_ids = {t["id"] for t in sub_topics}
        preds = [p for p in latest_predictions if p["study_topic_id"] in sub_ids]
        avg_ret = round(sum(p["blended_retention_pct"] for p in preds) / len(preds)) if preds else avg_conf
        mastered = sum(1 for t in sub_topics if t["status"] == "mastered")
        subject_performance.append(
            {
                "subjectId": sub["id"],
                "subject": sub["name"],
                "color": sub["color"],
                "topicCount": len(sub_topics),
                "masteredCount": mastered,
                "totalMinutes": total_minutes,
                "confidencePct": avg_conf,
                "retentionPct": avg_ret,
            }
        )

    now_dt = datetime.now(timezone.utc)
    daily_map = {}
    for i in range(6, -1, -1):
        d = now_dt - timedelta(days=i)
        key = d.date().isoformat()
        daily_map[key] = {"date": key, "day": d.strftime("%a"), "minutes": 0, "revisions": 0}
    for s in sessions:
        day_key = str(s.get("studied_at") or "")[:10]
        if day_key in daily_map:
            daily_map[day_key]["minutes"] += s.get("duration_minutes") or 0
            if s.get("session_type") == "revision":
                daily_map[day_key]["revisions"] += 1
    weekly_activity = list(daily_map.values())

    monthly_buckets = [
        {"label": "Week 1", "minutes": 0, "sessions": 0},
        {"label": "Week 2", "minutes": 0, "sessions": 0},
        {"label": "Week 3", "minutes": 0, "sessions": 0},
        {"label": "Week 4 (Current)", "minutes": 0, "sessions": 0},
    ]
    now_ms = now_dt.timestamp() * 1000.0
    for s in sessions:
        dt_ms = _parse_utc_ts(s.get("studied_at"), now_ms)
        days_ago = int((now_ms - dt_ms) // 86400000)
        if 0 <= days_ago < 28:
            idx = 3 - min(3, days_ago // 7)
            monthly_buckets[idx]["minutes"] += s.get("duration_minutes") or 0
            monthly_buckets[idx]["sessions"] += 1

    revised = [t for t in filtered_topics if t["revision_count"] >= 2]
    unrevised = [t for t in filtered_topics if t["revision_count"] < 2]
    avg_conf_rev = round(sum(t["confidence_level"] for t in revised) / len(revised), 2) if revised else 0
    avg_conf_unrev = round(sum(t["confidence_level"] for t in unrevised) / len(unrevised), 2) if unrevised else 0

    weak_topics = []
    for t in filtered_topics:
        pred = next((p for p in latest_predictions if p["study_topic_id"] == t["id"]), None)
        ret_pct = round(pred["blended_retention_pct"]) if pred else t["confidence_level"] * 18
        risk_cat = pred["risk_category"] if pred else ("High risk" if t["confidence_level"] <= 2 else "Medium risk")
        if ret_pct < 70 or t["confidence_level"] <= 2:
            weak_topics.append(
                {
                    "id": t["id"],
                    "title": t["title"],
                    "subject": t["subject_name"],
                    "difficulty": t["difficulty"],
                    "confidence": t["confidence_level"],
                    "retentionPct": ret_pct,
                    "riskCategory": risk_cat,
                }
            )
    weak_topics.sort(key=lambda w: w["retentionPct"])

    graph_nodes = [{"id": f"sub_{sub['id']}", "label": sub["name"], "type": "subject", "color": sub["color"], "score": 100} for sub in subjects]
    graph_edges = []
    for t in study_topics:
        pred = next((p for p in latest_predictions if p["study_topic_id"] == t["id"]), None)
        ret = round(pred["blended_retention_pct"]) if pred else t["confidence_level"] * 18
        graph_nodes.append(
            {
                "id": f"top_{t['id']}",
                "label": t["title"],
                "type": "topic",
                "status": t["status"],
                "retentionPct": ret,
                "riskCategory": pred["risk_category"] if pred else "Medium risk",
                "subject": t["subject_name"],
            }
        )
        graph_edges.append({"from": f"sub_{t['subject_id']}", "to": f"top_{t['id']}", "label": "contains"})
    for sub in subjects:
        sub_t = [t for t in study_topics if t["subject_id"] == sub["id"]]
        for i in range(len(sub_t) - 1):
            graph_edges.append({"from": f"top_{sub_t[i]['id']}", "to": f"top_{sub_t[i + 1]['id']}", "label": "builds_on"})

    total_study_minutes = sum(t.get("total_study_minutes") or 0 for t in filtered_topics)
    comp_row = query_one("SELECT COUNT(*) as n FROM revision_tasks WHERE user_id = ? AND status = 'completed'", (user_id,))
    pend_row = query_one("SELECT COUNT(*) as n FROM revision_tasks WHERE user_id = ? AND status = 'pending'", (user_id,))
    completed_rev = comp_row["n"] if comp_row else 0
    pending_rev = pend_row["n"] if pend_row else 0

    if quiz_attempts:
        avg_quiz = round(sum(a["score_pct"] for a in quiz_attempts) / len(quiz_attempts))
    elif practice_attempts:
        avg_quiz = round((sum(1 for p in practice_attempts if p["is_correct"]) / len(practice_attempts)) * 100)
    else:
        avg_quiz = 0

    if has_consent(user_id, "ai_analytics_consent"):
        insight = generate_weekly_insight_with_gemini(
            total_study_minutes=total_study_minutes,
            sessions_count=len(sessions),
            completed_revisions=completed_rev,
            pending_revisions=pending_rev,
            avg_quiz_score=avg_quiz,
            weak_topics=weak_topics,
        )
    else:
        insight = {
            "summaryText": f"Logged {total_study_minutes} study minutes across {len(sessions)} sessions (Gemini analytics disabled by privacy settings).",
            "aiProvider": "consent-disabled-local",
            "isLiveGemini": False,
            "fallbackReason": "ai_analytics_consent_disabled",
        }

    weekly_report = {
        "generatedAt": now_dt.isoformat(),
        "totalStudyMinutes": total_study_minutes,
        "sessionsCount": len(sessions),
        "completedRevisions": completed_rev,
        "pendingRevisions": pending_rev,
        "averageQuizScorePct": avg_quiz,
        "weakestTopic": weak_topics[0] if weak_topics else None,
        "summaryText": insight["summaryText"],
        "aiProvider": insight["aiProvider"],
        "isLiveGemini": insight["isLiveGemini"],
        "fallbackReason": insight["fallbackReason"],
    }

    topic_accuracy = []
    for t in filtered_topics:
        pred = next((p for p in latest_predictions if p["study_topic_id"] == t["id"]), None)
        topic_accuracy.append(
            {
                "id": t["id"],
                "title": t["title"],
                "subject": t["subject_name"],
                "studyMinutes": t["total_study_minutes"],
                "revisions": t["revision_count"],
                "confidencePct": t["confidence_level"] * 20,
                "retentionPct": round(pred["blended_retention_pct"]) if pred else None,
                "riskCategory": pred["risk_category"] if pred else "Unanalyzed",
            }
        )

    return jsonify(
        {
            "subjects": subjects,
            "subjectPerformance": subject_performance,
            "weeklyActivity": weekly_activity,
            "monthlyProgress": monthly_buckets,
            "quizPerformance": [
                {"date": q["created_at"][:10], "topic": q["topic"], "scorePct": q["score_pct"], "difficulty": q["difficulty"]}
                for q in quiz_attempts
            ],
            "topicAccuracy": topic_accuracy,
            "revisionEffectiveness": {
                "revisedCount": len(revised),
                "unrevisedCount": len(unrevised),
                "avgConfidenceRevised": avg_conf_rev,
                "avgConfidenceUnrevised": avg_conf_unrev,
            },
            "weakTopics": weak_topics,
            "knowledgeGraph": {"nodes": graph_nodes, "edges": graph_edges},
            "weeklyReport": weekly_report,
        }
    )


@analytics_bp.get("/export")
@require_auth
def export_report():
    fmt = "csv" if request.args.get("format") == "csv" else "json"
    topics = query_all(
        """SELECT st.title, s.name as subject, st.difficulty, st.confidence_level, st.status, st.total_study_minutes, st.revision_count, st.last_studied_at
           FROM study_topics st JOIN subjects s ON s.id = st.subject_id WHERE st.user_id = ?""",
        (g.user["id"],),
    )

    if fmt == "csv":
        header = "Topic,Subject,Difficulty,Confidence,Status,StudyMinutes,Revisions,LastStudied\n"
        lines = []
        for t in topics:
            vals = [
                t["title"],
                t["subject"],
                t["difficulty"],
                t["confidence_level"],
                t["status"],
                t["total_study_minutes"],
                t["revision_count"],
                t.get("last_studied_at") or "",
            ]
            escaped = ['"' + str(v).replace('"', '""') + '"' for v in vals]
            lines.append(",".join(escaped))
        return Response(
            header + "\n".join(lines),
            mimetype="text/csv",
            headers={"Content-Disposition": 'attachment; filename="edubridge-learning-report.csv"'},
        )

    payload = json.dumps({"exportedAt": datetime.now(timezone.utc).isoformat(), "topics": topics})
    return Response(
        payload,
        mimetype="application/json",
        headers={"Content-Disposition": 'attachment; filename="edubridge-learning-report.json"'},
    )
