import json
import re
from datetime import datetime, timezone
from typing import Any

from flask import Blueprint, g, jsonify, request

from ..db import execute_sql, new_id, query_all, query_one, transaction
from ..middleware.auth import require_auth
from ..middleware.consent import has_consent, require_consent_flag
from ..services.ml_client import DEFAULT_THRESHOLDS, fetch_forgetting_curve, predict_retention

retention_bp = Blueprint("retention", __name__)

_CONFUSION_CUES = (
    "confused",
    "confusing",
    "don't understand",
    "do not understand",
    "unclear",
    "stuck",
    "forgot",
    "forgetting",
    "keep forgetting",
    "mix up",
    "not sure",
    "difficult",
    "hard to grasp",
    "revisit",
    "revise again",
    "need help",
    "weak",
    "blurry",
    "tricky",
)
_MASTERY_CUES = ("clear", "understood", "solved", "easy now", "confident", "mastered", "revised")


def _extract_notes_nlp_signals(notes_text: str | None) -> dict[str, Any]:
    text = (notes_text or "").strip()
    if not text:
        return {
            "has_notes": False,
            "word_count": 0,
            "question_count": 0,
            "confusion_score": 0.0,
            "uncertainty_cues": [],
            "clarity_cues": [],
            "needs_concept_review": False,
        }
    lower = text.lower()
    words = re.findall(r"\b\w+\b", lower)
    uncertainty_cues = [c for c in _CONFUSION_CUES if c in lower]
    clarity_cues = [c for c in _MASTERY_CUES if c in lower]
    question_count = text.count("?")
    raw_conf = len(uncertainty_cues) * 0.28 + min(3, question_count) * 0.14 - len(clarity_cues) * 0.12
    confusion_score = round(max(0.0, min(1.0, raw_conf)), 2)
    return {
        "has_notes": True,
        "word_count": len(words),
        "question_count": question_count,
        "confusion_score": confusion_score,
        "uncertainty_cues": uncertainty_cues[:5],
        "clarity_cues": clarity_cues[:4],
        "needs_concept_review": confusion_score >= 0.25 or question_count >= 2,
    }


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


def get_user_thresholds(user_id: str) -> dict[str, float]:
    user = query_one("SELECT risk_thresholds_json FROM users WHERE id = ?", (user_id,))
    if user and user.get("risk_thresholds_json"):
        try:
            parsed = json.loads(user["risk_thresholds_json"])
            return {
                "low_min": float(parsed.get("low_min", 75.0)),
                "medium_min": float(parsed.get("medium_min", 50.0)),
                "high_min": float(parsed.get("high_min", 25.0)),
            }
        except Exception:
            pass
    return dict(DEFAULT_THRESHOLDS)


def build_topic_features_for_user(user_id: str, include_notes_nlp: bool | None = None) -> dict[str, Any]:
    study_topics = query_all(
        """SELECT st.*, s.name as subject_name, s.color as subject_color
           FROM study_topics st
           JOIN subjects s ON s.id = st.subject_id
           WHERE st.user_id = ?
           ORDER BY st.updated_at DESC""",
        (user_id,),
    )
    quiz_attempts = query_all(
        "SELECT study_topic_id, score_pct, created_at FROM ai_quiz_attempts WHERE user_id = ? ORDER BY created_at DESC",
        (user_id,),
    )
    recall_rows = query_all(
        "SELECT study_topic_id, recall_score_pct, completed_at FROM recall_assessments WHERE user_id = ? AND status = 'completed' ORDER BY completed_at DESC",
        (user_id,),
    )
    study_sessions = query_all(
        "SELECT study_topic_id, duration_minutes, confidence_level, session_type, notes, studied_at FROM study_sessions WHERE user_id = ? ORDER BY studied_at ASC",
        (user_id,),
    )
    practice_stats = query_all(
        "SELECT topic_id, AVG(is_correct) * 100 as avg_acc FROM practice_attempts WHERE user_id = ? GROUP BY topic_id",
        (user_id,),
    )

    notes_allowed = has_consent(user_id, "ai_analytics_consent") if include_notes_nlp is None else include_notes_nlp
    now_ms = datetime.now(timezone.utc).timestamp() * 1000.0
    feature_rows = []
    sequence_by_topic: dict[str, list[dict[str, Any]]] = {}

    for st in study_topics:
        last_ms = _parse_utc_ts(st.get("last_studied_at"), now_ms)
        days_since = max(0.0, (now_ms - last_ms) / 86400000.0)

        topic_recalls = [r for r in recall_rows if r.get("study_topic_id") == st["id"] and r.get("recall_score_pct") is not None]
        topic_quizzes = [q for q in quiz_attempts if q.get("study_topic_id") == st["id"]]
        topic_sessions = [s for s in study_sessions if s.get("study_topic_id") == st["id"]]

        # Build genuine chronological sequence ONLY from actual recorded events (sessions + completed recalls + quizzes)
        events: list[tuple[float, str, dict[str, Any]]] = []
        for s in topic_sessions:
            events.append((_parse_utc_ts(s.get("studied_at"), last_ms), "session", s))
        for rr in sorted(topic_recalls, key=lambda x: str(x.get("completed_at") or "")):
            events.append((_parse_utc_ts(rr.get("completed_at"), last_ms), "recall", rr))
        for qa in sorted(topic_quizzes, key=lambda x: str(x.get("created_at") or "")):
            events.append((_parse_utc_ts(qa.get("created_at"), last_ms), "quiz", qa))
        events.sort(key=lambda e: e[0])

        seq_steps: list[dict[str, Any]] = []
        if len(events) >= 2:
            revs_so_far = 0
            dur_so_far = 0.0
            last_score = float(topic_quizzes[-1]["score_pct"]) if topic_quizzes else min(95.0, max(40.0, st["confidence_level"] * 17.0))
            prev_score = last_score
            conf_so_far = float(st.get("confidence_level") or 3)
            prev_ev_ms = events[0][0]
            for ev_ms, ev_type, ev in events[-8:]:
                gap_days = max(0.0, (ev_ms - prev_ev_ms) / 86400000.0)
                if ev_type == "session":
                    dur_so_far += float(ev.get("duration_minutes") or 25.0)
                    if ev.get("session_type") == "revision":
                        revs_so_far += 1
                    if ev.get("confidence_level") is not None:
                        conf_so_far = float(ev["confidence_level"])
                elif ev_type == "recall":
                    prev_score = last_score
                    last_score = float(ev["recall_score_pct"])
                    revs_so_far += 1
                elif ev_type == "quiz":
                    prev_score = last_score
                    last_score = float(ev["score_pct"])
                seq_steps.append(
                    {
                        "days_since_study": round(gap_days, 2),
                        "revision_count": revs_so_far,
                        "quiz_score_pct": round(last_score, 1),
                        "previous_performance_pct": round(prev_score, 1),
                        "difficulty": st.get("difficulty") or "medium",
                        "study_duration_minutes": round(max(10.0, dur_so_far), 1),
                        "confidence_level": conf_so_far,
                        "revision_effectiveness": round(last_score - prev_score, 1),
                    }
                )
                prev_ev_ms = ev_ms
            sequence_by_topic[st["id"]] = seq_steps

        measured_recall = topic_recalls[0]["recall_score_pct"] if topic_recalls else None
        if topic_recalls and topic_quizzes:
            quiz_score = round(0.55 * topic_recalls[0]["recall_score_pct"] + 0.45 * topic_quizzes[0]["score_pct"], 1)
            prev_perf = topic_recalls[1]["recall_score_pct"] if len(topic_recalls) > 1 else topic_quizzes[0]["score_pct"]
        elif topic_recalls:
            quiz_score = topic_recalls[0]["recall_score_pct"]
            prev_perf = topic_recalls[1]["recall_score_pct"] if len(topic_recalls) > 1 else quiz_score
        elif topic_quizzes:
            quiz_score = topic_quizzes[0]["score_pct"]
            prev_perf = topic_quizzes[1]["score_pct"] if len(topic_quizzes) > 1 else quiz_score
        elif st.get("linked_topic_id"):
            p = next((ps for ps in practice_stats if ps["topic_id"] == st["linked_topic_id"]), None)
            if p:
                quiz_score = round(p["avg_acc"])
                prev_perf = quiz_score
            else:
                quiz_score = min(95, max(40, st["confidence_level"] * 17))
                prev_perf = quiz_score
        else:
            quiz_score = min(95, max(40, st["confidence_level"] * 17))
            prev_perf = quiz_score

        base_r = st.get("baseline_recall_pct")
        latest_r = st.get("latest_recall_pct")
        rev_eff = round(latest_r - base_r, 1) if (base_r is not None and latest_r is not None) else round(float(quiz_score) - float(prev_perf), 1)

        notes_nlp = None
        if notes_allowed:
            combined_notes = " ".join(
                part for part in ([st.get("notes") or ""] + [s.get("notes") or "" for s in topic_sessions[-3:]]) if part
            ).strip()
            notes_nlp = _extract_notes_nlp_signals(combined_notes)

        feature_rows.append(
            {
                "study_topic_id": st["id"],
                "title": st["title"],
                "subject_name": st["subject_name"],
                "subject_color": st["subject_color"],
                "days_since_study": round(days_since, 2),
                "revision_count": st.get("revision_count") or 0,
                "quiz_score_pct": quiz_score,
                "previous_performance_pct": prev_perf,
                "difficulty": st.get("difficulty") or "medium",
                "study_duration_minutes": st.get("total_study_minutes") or 30,
                "confidence_level": st.get("confidence_level") or 3,
                "revision_effectiveness": rev_eff,
                "measured_recall_pct": measured_recall,
                "notes_nlp": notes_nlp,
                "session_sequence": seq_steps if len(seq_steps) >= 2 else None,
            }
        )

    # Prefer real delayed-recall observations first, then linked quiz attempts
    historical_observations = []
    for rr in recall_rows[:60]:
        if rr.get("recall_score_pct") is None:
            continue
        st = next((t for t in study_topics if t["id"] == rr["study_topic_id"]), None)
        days_val = 2.0
        if st and st.get("last_studied_at") and rr.get("completed_at"):
            days_val = max(0.0, (_parse_utc_ts(rr["completed_at"], now_ms) - _parse_utc_ts(st["last_studied_at"], now_ms)) / 86400000.0)
        historical_observations.append(
            {
                "study_topic_id": rr["study_topic_id"],
                "title": st["title"] if st else "Recall Topic",
                "days_since_study": round(days_val, 2),
                "revision_count": st.get("revision_count", 0) if st else 0,
                "quiz_score_pct": rr["recall_score_pct"],
                "previous_performance_pct": rr["recall_score_pct"],
                "difficulty": st.get("difficulty", "medium") if st else "medium",
                "study_duration_minutes": st.get("total_study_minutes", 30) if st else 30,
                "confidence_level": st.get("confidence_level", 3) if st else 3,
                "observed_retention_pct": rr["recall_score_pct"],
                "observed_at": rr.get("completed_at"),
                "session_sequence": sequence_by_topic.get(rr["study_topic_id"]),
            }
        )

    for qa in quiz_attempts[:40]:
        st = next((t for t in study_topics if t["id"] == qa.get("study_topic_id")), None)
        if not st:
            continue
        qa_ms = _parse_utc_ts(qa.get("created_at"), now_ms)
        st_ms = _parse_utc_ts(st.get("last_studied_at"), qa_ms)
        days_val = max(0.0, (qa_ms - st_ms) / 86400000.0)
        historical_observations.append(
            {
                "study_topic_id": qa.get("study_topic_id"),
                "title": st["title"],
                "days_since_study": round(days_val, 2),
                "revision_count": st.get("revision_count", 0),
                "quiz_score_pct": qa["score_pct"],
                "previous_performance_pct": qa["score_pct"],
                "difficulty": st.get("difficulty", "medium"),
                "study_duration_minutes": st.get("total_study_minutes", 30),
                "confidence_level": st.get("confidence_level", 3),
                "observed_retention_pct": qa["score_pct"],
                "observed_at": qa.get("created_at"),
                "session_sequence": sequence_by_topic.get(qa.get("study_topic_id")),
            }
        )

    return {
        "studyTopics": study_topics,
        "featureRows": feature_rows,
        "historicalObservations": historical_observations,
    }


@retention_bp.get("/predict")
@require_auth
def predict():
    consent_err = require_consent_flag(g.user["id"], "ai_analytics_consent", "ML Retention Prediction")
    if consent_err:
        return consent_err

    try:
        built = build_topic_features_for_user(g.user["id"])
        study_topics = built["studyTopics"]
        feature_rows = built["featureRows"]
        historical_observations = built["historicalObservations"]
        thresholds = get_user_thresholds(g.user["id"])

        if not feature_rows:
            return jsonify(
                {
                    "predictions": [],
                    "modelMetrics": None,
                    "thresholds": thresholds,
                    "engine": "none",
                    "summary": {"averageRetention": 0, "atRiskCount": 0, "criticalCount": 0, "masteredCount": 0},
                }
            )

        force_retrain = request.args.get("retrain") in ("1", "true", "yes")
        result = predict_retention(
            feature_rows,
            historical_observations,
            thresholds=thresholds,
            force_retrain=force_retrain,
        )
        metrics = result.get("model_metrics") or {}
        enriched = []
        for p in result.get("predictions", []):
            meta = next((s for s in study_topics if s["id"] == p.get("study_topic_id")), None)
            enriched.append(
                {
                    **p,
                    "subject_name": meta["subject_name"] if meta else "General",
                    "subject_color": meta["subject_color"] if meta else "#8B6BFF",
                    "difficulty": meta["difficulty"] if meta else "medium",
                    "confidence_level": meta["confidence_level"] if meta else 3,
                    "revision_count": meta["revision_count"] if meta else 0,
                    "total_study_minutes": meta["total_study_minutes"] if meta else 0,
                    "initial_learned_at": (meta.get("initial_learned_at") or meta.get("created_at")) if meta else None,
                    "last_studied_at": meta["last_studied_at"] if meta else None,
                    "revision_strategy": meta.get("revision_strategy", "adaptive_spaced") if meta else "adaptive_spaced",
                    "baseline_recall_pct": meta.get("baseline_recall_pct") if meta else None,
                    "latest_recall_pct": meta.get("latest_recall_pct") if meta else None,
                }
            )

        with transaction() as conn:
            for row in feature_rows:
                if row.get("notes_nlp") is not None:
                    conn.execute(
                        "UPDATE study_topics SET notes_nlp_json = ? WHERE id = ?",
                        (json.dumps(row["notes_nlp"]), row["study_topic_id"]),
                    )
            for p in enriched:
                conn.execute(
                    """INSERT INTO retention_predictions (id, user_id, study_topic_id, topic_title, baseline_retention_pct, ml_retention_pct, blended_retention_pct, risk_category, recommended_revision_date, reasons_json, model_metrics_json, forgetting_probability_pct, expected_forgetting_window, xai_json, measurement_basis)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        new_id(),
                        g.user["id"],
                        p["study_topic_id"],
                        p["title"],
                        p["baseline_retention_pct"],
                        p["ml_retention_pct"],
                        p["blended_retention_pct"],
                        p["risk_category"],
                        p["recommended_revision_date"],
                        json.dumps(p.get("reasons") or []),
                        json.dumps(metrics),
                        p.get("forgetting_probability_pct"),
                        p.get("expected_forgetting_window"),
                        json.dumps(p.get("xai") or {}),
                        p.get("measurement_basis", "estimated_theoretical_and_ml"),
                    ),
                )
                if p["risk_category"] in ("Critical risk", "High risk"):
                    exists = conn.execute(
                        "SELECT id FROM notifications WHERE user_id = ? AND type = 'risk' AND title LIKE ? AND date(created_at) = date('now')",
                        (g.user["id"], f"%{p['title']}%"),
                    ).fetchone()
                    if not exists:
                        conn.execute(
                            "INSERT INTO notifications (id, user_id, type, title, message, action_url) VALUES (?, ?, 'risk', ?, ?, '/retention')",
                            (
                                new_id(),
                                g.user["id"],
                                f"{p['risk_category']}: {p['title']}",
                                f"Estimated retention dropped to {round(p['blended_retention_pct'])}%. Review recommended by {p['recommended_revision_date']}.",
                            ),
                        )

            if metrics.get("version"):
                conn.execute(
                    """INSERT INTO model_versions (id, version, algorithm, model_status, training_mode, real_samples, mae, mse, rmse, r2_score, metrics_json)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        new_id(),
                        metrics.get("version", "unknown"),
                        metrics.get("algorithm", "GradientBoostingRegressor"),
                        metrics.get("model_status", "EXPERIMENTAL"),
                        metrics.get("training_mode", "synthetic_ebbinghaus_priors_only"),
                        metrics.get("real_student_samples", 0),
                        metrics.get("mae"),
                        metrics.get("mse"),
                        metrics.get("rmse"),
                        metrics.get("r2_score"),
                        json.dumps(metrics),
                    ),
                )

        avg_ret = round(sum(p["blended_retention_pct"] for p in enriched) / len(enriched)) if enriched else 0
        at_risk = sum(1 for p in enriched if p["risk_category"] in ("High risk", "Critical risk"))
        critical_cnt = sum(1 for p in enriched if p["risk_category"] == "Critical risk")
        enriched.sort(key=lambda item: item["blended_retention_pct"])

        return jsonify(
            {
                "predictions": enriched,
                "modelMetrics": metrics,
                "thresholds": thresholds,
                "engine": result.get("engine"),
                "summary": {
                    "averageRetention": avg_ret,
                    "atRiskCount": at_risk,
                    "criticalCount": critical_cnt,
                    "totalAnalyzed": len(enriched),
                },
            }
        )
    except Exception as exc:
        print(f"Retention prediction error: {exc}")
        return jsonify({"error": "Failed to run knowledge retention prediction."}), 500


@retention_bp.put("/thresholds")
@require_auth
def update_thresholds():
    body = request.get_json(silent=True) or {}
    try:
        low_min = max(55.0, min(95.0, float(body.get("low_min", 75.0))))
        medium_min = max(25.0, min(low_min - 5.0, float(body.get("medium_min", 50.0))))
        high_min = max(5.0, min(medium_min - 5.0, float(body.get("high_min", 25.0))))
    except (TypeError, ValueError):
        return jsonify({"error": "Threshold values must be valid numbers."}), 400

    th = {"low_min": low_min, "medium_min": medium_min, "high_min": high_min}
    execute_sql("UPDATE users SET risk_thresholds_json = ? WHERE id = ?", (json.dumps(th), g.user["id"]))
    return jsonify({"ok": True, "thresholds": th})


@retention_bp.get("/curve/<topic_id>")
@require_auth
def retention_curve(topic_id: str):
    built = build_topic_features_for_user(g.user["id"])
    feature_rows = built["featureRows"]
    target = next((f for f in feature_rows if f["study_topic_id"] == topic_id), feature_rows[0] if feature_rows else None)
    if not target:
        return jsonify({"error": "No study topics available for curve."}), 404
    try:
        horizon = max(7, min(30, int(request.args.get("days", 14))))
    except ValueError:
        horizon = 14
    return jsonify(fetch_forgetting_curve(target, horizon))
