import math
import os
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import requests

from .cloud_observability import record_custom_metric
from .gcp_service import fetch_cloud_run_id_token, get_runtime_secret

ML_SERVICE_URL = os.getenv("ML_SERVICE_URL", "http://127.0.0.1:8001").rstrip("/")
DEFAULT_THRESHOLDS = {"low_min": 75.0, "medium_min": 50.0, "high_min": 25.0}


def _ml_auth_headers() -> dict[str, str]:
    headers: dict[str, str] = {}
    internal_tok = get_runtime_secret("ML_INTERNAL_TOKEN", "edubridge-ml-internal-token")
    if internal_tok:
        headers["X-Internal-Token"] = internal_tok
    id_tok = fetch_cloud_run_id_token(ML_SERVICE_URL)
    if id_tok:
        headers["Authorization"] = f"Bearer {id_tok}"
    return headers


def _fallback_stability(topic: dict[str, Any]) -> float:
    difficulty = str(topic.get("difficulty", "medium")).lower()
    diff_penalty = 1.25 if difficulty == "easy" else (0.76 if difficulty == "hard" else 1.0)
    rev_count = max(0, int(topic.get("revision_count", 0) or 0))
    quiz_score = max(0.0, min(100.0, float(topic.get("quiz_score_pct", 70.0) or 70.0)))
    conf = max(1.0, min(5.0, float(topic.get("confidence_level", 3.0) or 3.0)))
    dur = max(0.0, float(topic.get("study_duration_minutes", 30.0) or 30.0))
    rev_eff = float(topic.get("revision_effectiveness", 0.0) or 0.0)
    eff_factor = 1.0 + max(-0.2, min(0.35, rev_eff / 100.0))

    return max(
        0.8,
        2.4
        * (1.0 + 0.85 * rev_count)
        * (0.65 + 0.70 * (quiz_score / 100.0))
        * (0.70 + 0.15 * conf)
        * (0.85 + 0.25 * min(2.0, dur / 45.0))
        * eff_factor
        * diff_penalty,
    )


def _classify_risk(ret: float, thresholds: Optional[dict[str, float]] = None) -> str:
    th = thresholds or DEFAULT_THRESHOLDS
    if ret >= float(th.get("low_min", 75.0)):
        return "Low risk"
    if ret >= float(th.get("medium_min", 50.0)):
        return "Medium risk"
    if ret >= float(th.get("high_min", 25.0)):
        return "High risk"
    return "Critical risk"


def predict_retention(
    topics: list[dict[str, Any]],
    historical_observations: Optional[list[dict[str, Any]]] = None,
    thresholds: Optional[dict[str, float]] = None,
    force_retrain: bool = False,
) -> dict[str, Any]:
    historical_observations = historical_observations or []
    th = {**DEFAULT_THRESHOLDS, **(thresholds or {})}
    try:
        t0 = time.time()
        resp = requests.post(
            f"{ML_SERVICE_URL}/retention/predict",
            headers=_ml_auth_headers(),
            json={
                "topics": topics,
                "historical_observations": historical_observations,
                "thresholds": th,
                "force_retrain": force_retrain,
            },
            timeout=12,
        )
        if resp.ok:
            data = resp.json()
            data["engine"] = "scikit-learn-fastapi"
            m = data.get("model_metrics") or {}
            record_custom_metric(
                "ml_prediction_count",
                float(len(data.get("predictions") or [])),
                labels={"algorithm": str(m.get("algorithm") or "unknown"), "status": str(m.get("model_status") or "EXPERIMENTAL")},
            )
            record_custom_metric("retention_prediction_latency_ms", round((time.time() - t0) * 1000, 1))
            return data
    except Exception as exc:
        print(f"ML service unavailable, using Ebbinghaus Python fallback: {exc}")

    today = datetime.now(timezone.utc).date()
    predictions = []
    for t in topics:
        stability = _fallback_stability(t)
        days_since = float(t.get("days_since_study", 0.0) or 0.0)
        ret = round(max(2.0, min(99.5, 100.0 * math.exp(-days_since / stability))), 2)
        target_days = max(0.0, -stability * math.log(0.75))
        days_rem = 0 if ret < 75 else max(0, round(target_days - days_since))
        rec_date = (today + timedelta(days=days_rem)).isoformat()

        reasons = []
        if days_since >= 7:
            reasons.append(f"{round(days_since)} days elapsed since last review accelerates memory decay.")
        if int(t.get("revision_count", 0) or 0) == 0:
            reasons.append("No prior spaced revisions recorded yet.")
        if float(t.get("quiz_score_pct", 70) or 70) < 60:
            reasons.append(f"Quiz score ({round(float(t.get('quiz_score_pct', 70)))}%) indicates conceptual gaps.")
        if not reasons:
            reasons.append(f"Memory stability estimated at {stability:.1f} days based on study & revision cadence.")

        predictions.append(
            {
                "study_topic_id": t.get("study_topic_id"),
                "title": t.get("title"),
                "baseline_retention_pct": ret,
                "ml_retention_pct": ret,
                "lstm_experimental_pct": ret,
                "blended_retention_pct": ret,
                "forgetting_probability_pct": round(100.0 - ret, 2),
                "memory_strength": round(min(100.0, stability * 6.5), 1),
                "stability_days": round(stability, 2),
                "risk_category": _classify_risk(ret, th),
                "expected_forgetting_window": "Immediate (< 24 hours)" if days_rem == 0 else f"Within {days_rem} day(s)",
                "recommended_revision_date": rec_date,
                "days_until_review": days_rem,
                "measured_recall_pct": t.get("measured_recall_pct"),
                "measurement_basis": "calibrated_with_delayed_recall" if t.get("measured_recall_pct") is not None else "estimated_theoretical_and_ml",
                "reasons": reasons,
                "xai": {
                    "top_factors": [
                        {"factor": "Days Since Last Study", "value": f"{days_since:.1f} days", "impact_pct": round(10.0 - days_since * 2.5, 1)},
                        {"factor": "Prior Revisions", "value": f"{int(t.get('revision_count', 0) or 0)} sessions", "impact_pct": round(-8.0 + int(t.get('revision_count', 0) or 0) * 7.5, 1)},
                    ],
                    "explanation_note": "Ebbinghaus theoretical fallback estimate; start ml-service for 5-model ML & LSTM comparison.",
                },
            }
        )

    return {
        "predictions": predictions,
        "model_metrics": {
            "version": "fallback-ebbinghaus",
            "algorithm": "EbbinghausExponentialFallback",
            "model_status": "EXPERIMENTAL",
            "training_mode": "ebbinghaus_formula_fallback",
            "real_student_samples": len(historical_observations),
            "thresholds": th,
            "mae": None,
            "mse": None,
            "rmse": None,
            "r2_score": None,
        },
        "engine": "flask-ebbinghaus-fallback",
    }


def fetch_forgetting_curve(topic: dict[str, Any], horizon_days: int = 14) -> dict[str, Any]:
    try:
        resp = requests.post(
            f"{ML_SERVICE_URL}/retention/curve",
            headers=_ml_auth_headers(),
            json={"topic": topic, "horizon_days": horizon_days},
            timeout=3.5,
        )
        if resp.ok:
            return resp.json()
    except Exception:
        pass

    stability = _fallback_stability(topic)
    boosted_topic = {
        **topic,
        "revision_count": int(topic.get("revision_count", 0) or 0) + 1,
        "confidence_level": min(5, int(topic.get("confidence_level", 3) or 3) + 1),
    }
    boosted = _fallback_stability(boosted_topic)
    days_since = float(topic.get("days_since_study", 0.0) or 0.0)
    curve = []
    for d in range(horizon_days + 1):
        without_rev = round(100.0 * math.exp(-(days_since + d) / stability), 2)
        with_rev = without_rev if d < 2 else round(100.0 * math.exp(-(d - 2) / boosted), 2)
        curve.append({"day": d, "label": f"Day {d}", "without_revision": without_rev, "with_revision": with_rev})
    return {"title": topic.get("title"), "curve": curve}


def process_pdf_with_ml_service(buf: bytes, original_name: str, mimetype: str = "application/octet-stream") -> dict[str, Any]:
    resp = requests.post(
        f"{ML_SERVICE_URL}/rag/process-document",
        headers=_ml_auth_headers(),
        files={"file": (original_name, buf, mimetype or "application/octet-stream")},
        timeout=90,
    )
    if not resp.ok:
        raise RuntimeError(f"Document ML service error ({resp.status_code}): {resp.text}")
    return resp.json()


def process_text_with_ml_service(title: str, text: str) -> dict[str, Any]:
    resp = requests.post(
        f"{ML_SERVICE_URL}/rag/process-text",
        headers=_ml_auth_headers(),
        json={"title": title, "text": text},
        timeout=60,
    )
    if not resp.ok:
        raise RuntimeError(f"Text ML service error ({resp.status_code}): {resp.text}")
    return resp.json()


def query_rag_chunks(question: str, chunks: list[dict[str, Any]], top_k: int = 4) -> dict[str, Any]:
    try:
        resp = requests.post(
            f"{ML_SERVICE_URL}/rag/query",
            headers=_ml_auth_headers(),
            json={"question": question, "chunks": chunks, "top_k": top_k},
            timeout=15,
        )
        if resp.ok:
            return resp.json()
    except Exception as exc:
        print(f"RAG query fallback: {exc}")

    words = [w for w in re.split(r"\W+", (question or "").lower()) if len(w) > 2]
    scored = []
    for c in chunks:
        lc = (c.get("content") or "").lower()
        hits = sum(1 for w in words if w in lc)
        score = round(hits / len(words), 3) if words else 0.1
        scored.append({**c, "score": score})
    scored.sort(key=lambda item: item["score"], reverse=True)
    return {"matches": scored[:top_k], "provider": "python-lexical-fallback"}
