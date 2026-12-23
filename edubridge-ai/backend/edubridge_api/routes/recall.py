import json
import math
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from flask import Blueprint, g, jsonify, request
from scipy import stats

from ..db import execute_sql, new_id, query_all, query_one, transaction
from ..middleware.auth import require_auth
from ..middleware.consent import has_consent, require_consent_flag
from ..middleware.security import clamp_int
from ..services.gemini_service import generate_quiz, get_ai_config_status

recall_bp = Blueprint("recall", __name__)
DEFAULT_RECALL_INTERVALS = [1, 3, 7, 14, 30]


def schedule_recall_checkpoints_for_topic(
    *,
    user_id: str,
    study_topic_id: str,
    strategy_type: str = "adaptive_spaced",
    intervals: Optional[list[int]] = None,
) -> list[str]:
    days_list = intervals or DEFAULT_RECALL_INTERVALS
    today = datetime.now(timezone.utc).date()
    existing = {
        r["interval_day"]
        for r in query_all(
            "SELECT interval_day FROM recall_assessments WHERE user_id = ? AND study_topic_id = ?",
            (user_id, study_topic_id),
        )
    }
    created: list[str] = []
    with transaction() as conn:
        for d in days_list:
            d_int = clamp_int(d, 1, 90, 1)
            if d_int in existing:
                continue
            rid = new_id()
            sched_date = (today + timedelta(days=d_int)).isoformat()
            conn.execute(
                """INSERT INTO recall_assessments (id, user_id, study_topic_id, interval_day, scheduled_date, status, strategy_type)
                   VALUES (?, ?, ?, ?, ?, 'pending', ?)""",
                (rid, user_id, study_topic_id, d_int, sched_date, strategy_type),
            )
            created.append(rid)
    return created


def _grade_open(user_ans: object, canonical: object) -> bool:
    u = str(user_ans or "").lower().strip()
    c = str(canonical or "").lower().strip()
    if not u:
        return False
    if u == c:
        return True
    tokens = [w for w in re.split(r"\W+", c) if len(w) > 3]
    if not tokens:
        return len(u) > 5
    hits = sum(1 for t in tokens if t in u)
    return (hits / len(tokens) >= 0.35) or (len(u) >= 25 and hits >= 2)


def _compute_ab_and_effectiveness(user_id: str) -> dict[str, Any]:
    experiments = query_all(
        """SELECT ae.*, st.title as topic_title, s.name as subject_name
           FROM ab_experiments ae
           JOIN study_topics st ON st.id = ae.study_topic_id
           JOIN subjects s ON s.id = st.subject_id
           WHERE ae.user_id = ?""",
        (user_id,),
    )
    completed_recalls = query_all(
        """SELECT ra.*, st.title as topic_title, s.name as subject_name
           FROM recall_assessments ra
           JOIN study_topics st ON st.id = ra.study_topic_id
           JOIN subjects s ON s.id = st.subject_id
           WHERE ra.user_id = ? AND ra.status = 'completed'
           ORDER BY ra.completed_at ASC""",
        (user_id,),
    )

    by_strategy: dict[str, list[dict[str, Any]]] = {"adaptive_spaced": [], "fixed_interval": []}
    for ex in experiments:
        strat = ex.get("strategy") or "adaptive_spaced"
        by_strategy.setdefault(strat, []).append(ex)

    ab_summary = {}
    for strat, items in by_strategy.items():
        with_recall = [x for x in items if x.get("latest_recall_pct") is not None]
        deltas = [x["recall_delta_pct"] for x in items if x.get("recall_delta_pct") is not None]
        ab_summary[strat] = {
            "topicCount": len(items),
            "measuredCount": len(with_recall),
            "avgRecallPct": round(sum(x["latest_recall_pct"] for x in with_recall) / len(with_recall), 1) if with_recall else None,
            "avgDeltaPct": round(sum(deltas) / len(deltas), 1) if deltas else None,
        }

    total_measured = ab_summary["adaptive_spaced"]["measuredCount"] + ab_summary["fixed_interval"]["measuredCount"]
    adaptive_scores = [float(x["latest_recall_pct"]) for x in by_strategy.get("adaptive_spaced", []) if x.get("latest_recall_pct") is not None]
    fixed_scores = [float(x["latest_recall_pct"]) for x in by_strategy.get("fixed_interval", []) if x.get("latest_recall_pct") is not None]

    welch_t: Optional[float] = None
    welch_p: Optional[float] = None
    if len(adaptive_scores) >= 2 and len(fixed_scores) >= 2:
        t_res = stats.ttest_ind(adaptive_scores, fixed_scores, equal_var=False)
        if t_res.statistic is not None and not math.isnan(float(t_res.statistic)) and not math.isnan(float(t_res.pvalue)):
            welch_t = round(float(t_res.statistic), 3)
            welch_p = round(float(t_res.pvalue), 4)

    n_sufficient = ab_summary["adaptive_spaced"]["measuredCount"] >= 20 and ab_summary["fixed_interval"]["measuredCount"] >= 20
    is_stat_sig = bool(n_sufficient and welch_p is not None and welch_p < 0.05)

    stat_note = (
        f"Sample size is small ({total_measured} measured topic outcomes). Results are observational only and NOT statistically significant (requires n >= 20 per arm)."
        if not n_sufficient
        else (
            f"Statistically significant difference observed (Welch t={welch_t}, p={welch_p} < 0.05, n>={min(len(adaptive_scores), len(fixed_scores))} per arm)."
            if is_stat_sig
            else f"Adequate sample size reached (Welch t={welch_t}, p={welch_p}), but difference is not yet statistically significant (p >= 0.05)."
        )
    )

    # Learning Effectiveness per topic
    topic_outcomes = []
    topics_with_data = query_all(
        """SELECT st.id, st.title, s.name as subject_name, st.revision_strategy, st.baseline_recall_pct, st.latest_recall_pct, st.revision_count
           FROM study_topics st JOIN subjects s ON s.id = st.subject_id
           WHERE st.user_id = ?""",
        (user_id,),
    )
    for t in topics_with_data:
        base = t.get("baseline_recall_pct")
        latest = t.get("latest_recall_pct")
        delta = round(latest - base, 1) if (base is not None and latest is not None) else None
        topic_outcomes.append(
            {
                "study_topic_id": t["id"],
                "topic_title": t["title"],
                "subject_name": t["subject_name"],
                "strategy": t.get("revision_strategy") or "adaptive_spaced",
                "baseline_recall_pct": base,
                "latest_recall_pct": latest,
                "improvement_pct": delta,
                "revision_count": t["revision_count"],
            }
        )

    measured_topics = [x for x in topic_outcomes if x["latest_recall_pct"] is not None]
    deltas_all = [x["improvement_pct"] for x in topic_outcomes if x["improvement_pct"] is not None]

    return {
        "abTesting": {
            "strategies": ab_summary,
            "experiments": experiments,
            "totalMeasured": total_measured,
            "welchTStat": welch_t,
            "welchPValue": welch_p,
            "isStatisticallySignificant": is_stat_sig,
            "statisticalLimitation": stat_note,
        },
        "cohortProgress": {
            "realObservations": len(completed_recalls),
            "mlValidationTarget": 25,
            "abMeasuredTotal": total_measured,
            "abSignificanceTarget": 40,
        },
        "learningEffectiveness": {
            "measuredTopicsCount": len(measured_topics),
            "completedAssessmentsCount": len(completed_recalls),
            "avgBaselineRecallPct": round(sum(x["baseline_recall_pct"] for x in measured_topics if x["baseline_recall_pct"] is not None) / len(measured_topics), 1)
            if measured_topics
            else None,
            "avgLatestRecallPct": round(sum(x["latest_recall_pct"] for x in measured_topics) / len(measured_topics), 1)
            if measured_topics
            else None,
            "avgImprovementPct": round(sum(deltas_all) / len(deltas_all), 1) if deltas_all else None,
            "topicOutcomes": topic_outcomes,
            "timeline": [
                {
                    "id": r["id"],
                    "topic_title": r["topic_title"],
                    "subject_name": r["subject_name"],
                    "interval_day": r["interval_day"],
                    "recall_score_pct": r["recall_score_pct"],
                    "previous_score_pct": r["previous_score_pct"],
                    "time_taken_seconds": r["time_taken_seconds"],
                    "completed_at": r["completed_at"],
                }
                for r in completed_recalls
            ],
            "limitationNotice": (
                "Insufficient delayed-recall observations to measure post-revision recall improvement reliably. Complete scheduled Day 1/3/7/14/30 recall checks."
                if len(completed_recalls) < 3
                else "Delayed recall scores measure point-in-time retrieval accuracy; combine with longitudinal revisions before drawing causal conclusions."
            ),
        },
    }


@recall_bp.get("/")
@require_auth
def list_recalls():
    assessments = query_all(
        """SELECT ra.*, st.title as topic_title, st.difficulty, s.name as subject_name
           FROM recall_assessments ra
           JOIN study_topics st ON st.id = ra.study_topic_id
           JOIN subjects s ON s.id = st.subject_id
           WHERE ra.user_id = ?
           ORDER BY CASE ra.status WHEN 'pending' THEN 0 ELSE 1 END, ra.scheduled_date ASC, ra.interval_day ASC""",
        (g.user["id"],),
    )
    for a in assessments:
        a["questions"] = json.loads(a["questions_json"]) if a.get("questions_json") else []

    analytics = _compute_ab_and_effectiveness(g.user["id"])
    if not has_consent(g.user["id"], "ab_testing_consent"):
        analytics["abTesting"] = {
            "disabledByConsent": True,
            "strategies": {},
            "experiments": [],
            "totalMeasured": 0,
            "statisticalLimitation": "A/B strategy comparison is disabled by your privacy consent (ab_testing_consent=false).",
        }
    return jsonify({"assessments": assessments, **analytics, "aiConfig": get_ai_config_status()})


@recall_bp.post("/schedule/<topic_id>")
@require_auth
def schedule_for_topic(topic_id: str):
    topic = query_one("SELECT * FROM study_topics WHERE id = ? AND user_id = ?", (topic_id, g.user["id"]))
    if not topic:
        return jsonify({"error": "Study topic not found."}), 404
    body = request.get_json(silent=True) or {}
    intervals = body.get("intervals")
    if not isinstance(intervals, list) or not intervals:
        intervals = DEFAULT_RECALL_INTERVALS
    created = schedule_recall_checkpoints_for_topic(
        user_id=g.user["id"],
        study_topic_id=topic_id,
        strategy_type=topic.get("revision_strategy") or "adaptive_spaced",
        intervals=[int(x) for x in intervals if str(x).isdigit()],
    )
    return jsonify({"ok": True, "createdCount": len(created)}), 201


@recall_bp.post("/<assessment_id>/start")
@require_auth
def start_recall_assessment(assessment_id: str):
    ra = query_one(
        """SELECT ra.*, st.title as topic_title, st.difficulty, st.notes, s.name as subject_name
           FROM recall_assessments ra
           JOIN study_topics st ON st.id = ra.study_topic_id
           JOIN subjects s ON s.id = st.subject_id
           WHERE ra.id = ? AND ra.user_id = ?""",
        (assessment_id, g.user["id"]),
    )
    if not ra:
        return jsonify({"error": "Recall assessment not found."}), 404

    if ra.get("questions_json"):
        questions = json.loads(ra["questions_json"])
        return jsonify({"assessment": {**ra, "questions": questions}, "aiProvider": "cached"})

    gen = generate_quiz(
        subject=ra["subject_name"],
        chapter=f"Day {ra['interval_day']} Delayed Recall",
        topic=ra["topic_title"],
        difficulty=ra.get("difficulty") or "medium",
        question_count=3,
        question_types=["delayed_recall", "mcq"],
        pdf_context=ra.get("notes") or "",
        assessment_purpose=f"delayed_recall_day_{ra['interval_day']}",
        user_id=g.user["id"],
    )
    questions = gen["questions"]
    execute_sql(
        "UPDATE recall_assessments SET questions_json = ? WHERE id = ?",
        (json.dumps(questions), ra["id"]),
    )
    return jsonify(
        {
            "assessment": {**ra, "questions": questions},
            "aiProvider": gen["aiProvider"],
            "isLiveGemini": gen["isLiveGemini"],
        }
    )


@recall_bp.post("/<assessment_id>/submit")
@require_auth
def submit_recall_assessment(assessment_id: str):
    consent_err = require_consent_flag(g.user["id"], "data_collection_consent", "Delayed-recall data recording")
    if consent_err:
        return consent_err

    ra = query_one(
        """SELECT ra.*, st.title as topic_title, st.baseline_recall_pct, st.latest_recall_pct, st.confidence_level
           FROM recall_assessments ra
           JOIN study_topics st ON st.id = ra.study_topic_id
           WHERE ra.id = ? AND ra.user_id = ?""",
        (assessment_id, g.user["id"]),
    )
    if not ra:
        return jsonify({"error": "Recall assessment not found."}), 404

    body = request.get_json(silent=True) or {}
    answers = body.get("answers") or {}
    time_taken = clamp_int(body.get("timeTakenSeconds"), 0, 7200, 0)
    questions = json.loads(ra.get("questions_json") or "[]")
    if not questions:
        return jsonify({"error": "Start the recall assessment to generate questions before submitting."}), 400

    correct = 0
    breakdown = []
    for q in questions:
        u_ans = answers.get(q["id"], "")
        if q.get("type") in ("short_answer", "application"):
            ok = _grade_open(u_ans, q.get("correct_answer"))
        else:
            ok = str(u_ans).strip().lower() == str(q.get("correct_answer", "")).strip().lower()
        if ok:
            correct += 1
        breakdown.append(
            {
                "id": q["id"],
                "prompt": q["prompt"],
                "userAnswer": u_ans,
                "correctAnswer": q.get("correct_answer"),
                "isCorrect": ok,
                "explanation": q.get("explanation"),
            }
        )

    score_pct = round((correct / max(1, len(questions))) * 100.0, 1)
    prev_score = ra.get("latest_recall_pct")
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

    with transaction() as conn:
        conn.execute(
            """UPDATE recall_assessments
               SET status = 'completed', answers_json = ?, recall_score_pct = ?, previous_score_pct = ?,
                   time_taken_seconds = ?, completed_at = ?
               WHERE id = ?""",
            (json.dumps(answers), score_pct, prev_score, time_taken, now_str, ra["id"]),
        )
        baseline = ra.get("baseline_recall_pct") if ra.get("baseline_recall_pct") is not None else score_pct
        conn.execute(
            """UPDATE study_topics
               SET baseline_recall_pct = COALESCE(baseline_recall_pct, ?),
                   latest_recall_pct = ?,
                   updated_at = datetime('now')
               WHERE id = ?""",
            (baseline, score_pct, ra["study_topic_id"]),
        )
        delta = round(score_pct - baseline, 1)
        if has_consent(g.user["id"], "ab_testing_consent"):
            conn.execute(
                """UPDATE ab_experiments
                   SET baseline_recall_pct = COALESCE(baseline_recall_pct, ?),
                       latest_recall_pct = ?,
                       recall_delta_pct = ?
                   WHERE user_id = ? AND study_topic_id = ?""",
                (baseline, score_pct, delta, g.user["id"], ra["study_topic_id"]),
            )
        conn.execute("UPDATE users SET xp = xp + ? WHERE id = ?", (max(10, correct * 15), g.user["id"]))
        conn.execute(
            "INSERT INTO audit_logs (id, user_id, action, resource, status, detail) VALUES (?, ?, 'recall_submit', 'recall_assessments', 'ok', ?)",
            (new_id(), g.user["id"], f"Day {ra['interval_day']} recall score={score_pct}%"),
        )

    return jsonify(
        {
            "assessmentId": ra["id"],
            "recallScorePct": score_pct,
            "previousScorePct": prev_score,
            "scoreChangePct": round(score_pct - prev_score, 1) if prev_score is not None else None,
            "correctCount": correct,
            "totalCount": len(questions),
            "xpEarned": max(10, correct * 15),
            "breakdown": breakdown,
            "cautionNote": "Delayed recall scores reflect retrieval performance on this test and are stored to calibrate future retention estimates.",
        }
    )


@recall_bp.get("/ab-testing")
@require_auth
def ab_testing():
    consent_err = require_consent_flag(g.user["id"], "ab_testing_consent", "A/B revision strategy analytics")
    if consent_err:
        return consent_err
    return jsonify(_compute_ab_and_effectiveness(g.user["id"]))
