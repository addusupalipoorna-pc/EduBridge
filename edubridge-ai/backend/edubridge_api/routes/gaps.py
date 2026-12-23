import json
from datetime import datetime, timezone
from typing import Any

from flask import Blueprint, g, jsonify

from ..db import new_id, query_all, query_one, transaction
from ..middleware.auth import require_auth, require_role
from ..middleware.consent import has_consent, require_consent_flag
from ..services.gemini_service import generate_learning_gap_roadmap, get_ai_config_status
from ..services.ml_client import predict_retention
from .retention import build_topic_features_for_user, get_user_thresholds

gaps_bp = Blueprint("gaps", __name__)


def _parse_utc_ts(val: str) -> float:
    cleaned = str(val).replace(" ", "T")
    if not cleaned.endswith("Z") and "+" not in cleaned:
        cleaned += "Z"
    return datetime.fromisoformat(cleaned.replace("Z", "+00:00")).timestamp() * 1000.0


def _analyze_study_gaps_for_user(user_id: str) -> dict[str, Any]:
    built = build_topic_features_for_user(user_id)
    study_topics = built["studyTopics"]
    feature_rows = built["featureRows"]
    if not feature_rows:
        return {
            "topics": [],
            "summary": {"strong": 0, "average": 0, "weak": 0, "critical": 0},
            "roadmap": "Add subjects and topics in Study Tracker to enable personalized learning-gap detection.",
            "aiProvider": "local-gap-analyzer",
            "isLiveGemini": False,
        }

    thresholds = get_user_thresholds(user_id)
    ml_res = predict_retention(feature_rows, built["historicalObservations"], thresholds=thresholds)
    preds = {p["study_topic_id"]: p for p in (ml_res.get("predictions") or [])}

    quizzes = query_all(
        "SELECT study_topic_id, score_pct, weak_concepts_json, created_at FROM ai_quiz_attempts WHERE user_id = ? ORDER BY created_at DESC",
        (user_id,),
    )
    chapters = query_all("SELECT * FROM chapters WHERE user_id = ? ORDER BY order_index ASC", (user_id,))

    analyzed: list[dict[str, Any]] = []
    for st in study_topics:
        pred = preds.get(st["id"], {})
        ret_pct = float(pred.get("blended_retention_pct", st["confidence_level"] * 18))
        topic_quizzes = [q for q in quizzes if q.get("study_topic_id") == st["id"]]
        quiz_avg = round(sum(q["score_pct"] for q in topic_quizzes) / len(topic_quizzes), 1) if topic_quizzes else None
        score_trend = (
            round(topic_quizzes[0]["score_pct"] - topic_quizzes[1]["score_pct"], 1)
            if len(topic_quizzes) >= 2
            else 0.0
        )

        weak_concepts: list[str] = []
        for q in topic_quizzes:
            try:
                weak_concepts.extend(json.loads(q.get("weak_concepts_json") or "[]"))
            except Exception:
                pass
        weak_concepts = list(dict.fromkeys(weak_concepts))

        # Check earlier chapter prerequisite risk inside same subject
        prereq_gaps: list[str] = []
        if st.get("chapter_id"):
            cur_chap = next((c for c in chapters if c["id"] == st["chapter_id"]), None)
            if cur_chap:
                earlier = [c for c in chapters if c["subject_id"] == st["subject_id"] and c["order_index"] < cur_chap["order_index"]]
                for ec in earlier:
                    ec_topics = [x for x in study_topics if x.get("chapter_id") == ec["id"]]
                    for et in ec_topics:
                        et_ret = float(preds.get(et["id"], {}).get("blended_retention_pct", 70.0))
                        if et_ret < 55.0:
                            prereq_gaps.append(f"Prerequisite '{et['title']}' in {ec['title']} ({round(et_ret)}% est. retention)")

        # Categorize into Strong / Average / Weak / Critical
        if ret_pct < thresholds["high_min"] or (quiz_avg is not None and quiz_avg < 45) or score_trend <= -20:
            gap_tier = "critical"
            severity = "critical"
        elif ret_pct < thresholds["medium_min"] or (quiz_avg is not None and quiz_avg < 65) or len(weak_concepts) >= 2 or prereq_gaps:
            gap_tier = "weak"
            severity = "high"
        elif ret_pct < thresholds["low_min"] or st["confidence_level"] <= 3:
            gap_tier = "average"
            severity = "medium"
        else:
            gap_tier = "strong"
            severity = "low"

        actions = []
        if prereq_gaps:
            actions.append(f"Review prerequisite topic first: {prereq_gaps[0]}")
        if weak_concepts:
            actions.append(f"Practice weak sub-concepts: {', '.join(weak_concepts[:3])}")
        if st["revision_count"] < 2:
            actions.append("Complete a 20m spaced revision session and log recall score.")
        if not topic_quizzes:
            actions.append("Take an AI Quiz linked to this topic to verify recall.")
        if not actions:
            actions.append("Maintain periodic delayed-recall checks.")

        analyzed.append(
            {
                "study_topic_id": st["id"],
                "subject_name": st["subject_name"],
                "topic_title": st["title"],
                "gap_tier": gap_tier,
                "severity": severity,
                "retention_pct": round(ret_pct, 1),
                "quiz_avg_pct": quiz_avg,
                "score_trend": score_trend,
                "revision_count": st["revision_count"],
                "weak_concepts": weak_concepts,
                "prerequisite_gaps": prereq_gaps,
                "suggested_actions": actions,
                "reasons": pred.get("reasons") or [],
            }
        )

    weak_and_critical = [x for x in analyzed if x["gap_tier"] in ("critical", "weak")]
    weak_and_critical.sort(key=lambda x: x["retention_pct"])
    if has_consent(user_id, "ai_analytics_consent"):
        roadmap_res = generate_learning_gap_roadmap(weak_topics=weak_and_critical, user_id=user_id)
    else:
        roadmap_res = {
            "roadmap": "AI-generated roadmap disabled by your privacy preferences (ai_analytics_consent=false).",
            "aiProvider": "consent-disabled-local",
            "isLiveGemini": False,
        }

    with transaction() as conn:
        conn.execute("DELETE FROM study_learning_gaps WHERE user_id = ?", (user_id,))
        for g_item in analyzed:
            conn.execute(
                """INSERT INTO study_learning_gaps (id, user_id, study_topic_id, subject_name, topic_title, gap_tier, severity, retention_pct, quiz_avg_pct, score_trend, weak_concepts_json, prerequisite_gaps_json, suggested_actions_json, ai_explanation)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    new_id(),
                    user_id,
                    g_item["study_topic_id"],
                    g_item["subject_name"],
                    g_item["topic_title"],
                    g_item["gap_tier"],
                    g_item["severity"],
                    g_item["retention_pct"],
                    g_item["quiz_avg_pct"],
                    g_item["score_trend"],
                    json.dumps(g_item["weak_concepts"]),
                    json.dumps(g_item["prerequisite_gaps"]),
                    json.dumps(g_item["suggested_actions"]),
                    "; ".join(g_item["reasons"][:2]),
                ),
            )

    summary = {
        "strong": sum(1 for x in analyzed if x["gap_tier"] == "strong"),
        "average": sum(1 for x in analyzed if x["gap_tier"] == "average"),
        "weak": sum(1 for x in analyzed if x["gap_tier"] == "weak"),
        "critical": sum(1 for x in analyzed if x["gap_tier"] == "critical"),
    }
    return {
        "topics": sorted(analyzed, key=lambda x: x["retention_pct"]),
        "summary": summary,
        "roadmap": roadmap_res["roadmap"],
        "aiProvider": roadmap_res["aiProvider"],
        "isLiveGemini": roadmap_res["isLiveGemini"],
        "aiConfig": get_ai_config_status(),
    }


@gaps_bp.get("/study")
@require_auth
def get_study_gaps():
    consent_err = require_consent_flag(g.user["id"], "ai_analytics_consent", "AI Learning Gap Detection")
    if consent_err:
        return consent_err
    return jsonify(_analyze_study_gaps_for_user(g.user["id"]))


@gaps_bp.post("/study/analyze")
@require_auth
def analyze_study_gaps():
    consent_err = require_consent_flag(g.user["id"], "ai_analytics_consent", "AI Learning Gap Detection")
    if consent_err:
        return consent_err
    return jsonify(_analyze_study_gaps_for_user(g.user["id"]))


@gaps_bp.get("/mine")
@require_auth
def my_gaps():
    gaps = query_all(
        """SELECT lg.*, t.title as topic_title, c.title as concept_title
           FROM learning_gaps lg
           JOIN topics t ON t.id = lg.topic_id
           JOIN concepts c ON c.id = lg.concept_id
           WHERE lg.user_id = ? AND lg.status = 'active'
           ORDER BY CASE lg.severity WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, lg.updated_at DESC""",
        (g.user["id"],),
    )
    return jsonify({"gaps": [{**g_row, "recommended_actions": json.loads(g_row.get("recommended_actions") or "[]")} for g_row in gaps]})


@gaps_bp.get("/class")
@require_auth
@require_role("teacher")
def class_gaps():
    students = query_all(
        "SELECT u.* FROM teacher_students ts JOIN users u ON u.id = ts.student_id WHERE ts.teacher_id = ?",
        (g.user["id"],),
    )
    if not students:
        students = query_all("SELECT * FROM users WHERE role = 'student'")

    now_ms = datetime.now(timezone.utc).timestamp() * 1000.0
    rows = []
    for s in students:
        gaps = query_all(
            """SELECT lg.*, c.title as concept_title, t.title as topic_title
               FROM learning_gaps lg JOIN concepts c ON c.id = lg.concept_id JOIN topics t ON t.id = lg.topic_id
               WHERE lg.user_id = ? AND lg.status='active'""",
            (s["id"],),
        )
        last_attempt = query_one(
            "SELECT created_at FROM practice_attempts WHERE user_id=? ORDER BY created_at DESC LIMIT 1",
            (s["id"],),
        )
        days_since = None
        if last_attempt and last_attempt.get("created_at"):
            try:
                days_since = int((now_ms - _parse_utc_ts(last_attempt["created_at"])) // 86400000)
            except Exception:
                days_since = None

        high_gaps = sum(1 for g_row in gaps if g_row["severity"] == "high")
        risk = "on_track"
        reasons = []
        if high_gaps > 0:
            risk = "high"
            reasons.append(f"{high_gaps} high-severity learning gap{'s' if high_gaps > 1 else ''} detected")
        elif gaps:
            risk = "medium"
            reasons.append(f"{len(gaps)} active learning gap{'s' if len(gaps) > 1 else ''} detected")

        if days_since is not None and days_since >= 5:
            if risk != "high":
                risk = "medium"
            reasons.append(f"No practice activity for {days_since} days")
        elif days_since is None:
            reasons.append("No practice activity recorded yet")

        for g_row in gaps:
            reasons.append(f"Repeated confusion on \"{g_row['concept_title']}\" ({g_row['topic_title']}): {g_row['evidence_summary']}")

        avg_row = query_one("SELECT AVG(mastery_score) as avg FROM mastery WHERE user_id=?", (s["id"],))
        overall_mastery = round(avg_row["avg"]) if (avg_row and avg_row["avg"] is not None) else 0

        rows.append(
            {
                "student": {
                    "id": s["id"],
                    "name": s["name"],
                    "email": s["email"],
                    "preferred_language": s["preferred_language"],
                },
                "risk": risk,
                "reasons": reasons,
                "gaps": [
                    {
                        "topic": g_row["topic_title"],
                        "concept": g_row["concept_title"],
                        "severity": g_row["severity"],
                        "evidence": g_row["evidence_summary"],
                        "recommended_actions": json.loads(g_row.get("recommended_actions") or "[]"),
                    }
                    for g_row in gaps
                ],
                "masteryAvg": overall_mastery,
                "daysSinceActivity": days_since,
            }
        )

    rank_map = {"high": 2, "medium": 1, "on_track": 0}
    rows.sort(key=lambda r: rank_map.get(r["risk"], 0), reverse=True)
    return jsonify({"students": rows})
