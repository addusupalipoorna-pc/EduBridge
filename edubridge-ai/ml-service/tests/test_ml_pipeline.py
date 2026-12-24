import sys
from pathlib import Path

from fastapi.testclient import TestClient

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from app.lstm_model import LSTMRetentionRegressor
from app.main import app
from app.retention_model import (
    BUNDLE_PATH,
    classify_risk,
    compute_ebbinghaus_stability,
    ebbinghaus_retention,
    extract_notes_nlp_signals,
    generate_forgetting_curve,
    predict_retention_batch,
)
import numpy as np


def test_ebbinghaus_stability_and_risk_thresholds():
    s_low_rev = compute_ebbinghaus_stability(0, 20, 2, 3.0, 50)
    s_high_rev = compute_ebbinghaus_stability(4, 60, 5, 1.0, 95, 15)
    assert s_high_rev > s_low_rev

    r0 = ebbinghaus_retention(0.0, s_high_rev)
    r10 = ebbinghaus_retention(10.0, s_high_rev)
    assert r0 > r10 >= 2.0

    assert classify_risk(85) == "Low risk"
    assert classify_risk(60) == "Medium risk"
    assert classify_risk(35) == "High risk"
    assert classify_risk(15) == "Critical risk"
    assert classify_risk(70, {"low_min": 65, "medium_min": 45, "high_min": 20}) == "Low risk"


def test_lstm_regressor_fit_predict_and_serialize():
    rng = np.random.default_rng(7)
    X = rng.normal(0, 1, size=(24, 9))
    y = np.clip(70.0 - 5.0 * X[:, 0] + 4.0 * X[:, 1], 10.0, 95.0)
    model = LSTMRetentionRegressor(input_dim=9, hidden_dim=8, epochs=15, seed=7)
    model.fit(X, y)
    preds = model.predict(X[:5])
    assert preds.shape == (5,)
    assert np.all((preds >= 2.0) & (preds <= 99.5))
    serialized = model.to_dict()
    assert serialized["type"] == "LSTMRetentionRegressor"
    assert len(serialized["loss_history"]) == 15


def test_five_model_pipeline_and_experimental_honesty():
    topics = [
        {
            "study_topic_id": "t1",
            "title": "Deadlocks",
            "days_since_study": 8,
            "revision_count": 0,
            "quiz_score_pct": 48,
            "previous_performance_pct": 60,
            "difficulty": "hard",
            "study_duration_minutes": 25,
            "confidence_level": 2,
        }
    ]
    res_exp = predict_retention_batch(topics, historical_observations=[])
    metrics_exp = res_exp["model_metrics"]
    assert metrics_exp["model_status"] == "EXPERIMENTAL"
    assert len(metrics_exp["model_comparison"]) == 5
    algos = {m["algorithm"] for m in metrics_exp["model_comparison"]}
    assert {
        "LinearRegression",
        "RandomForestRegressor",
        "GradientBoostingRegressor",
        "HistGradientBoostingRegressor",
        "LSTMRetentionRegressor",
    } == algos

    pred = res_exp["predictions"][0]
    assert 2.0 <= pred["blended_retention_pct"] <= 99.5
    assert pred["measurement_basis"] == "estimated_theoretical_and_ml"
    assert len(pred["xai"]["top_factors"]) >= 3

    # With >= 25 real student delayed-recall samples, model_status upgrades cleanly
    real_obs = [
        {
            "days_since_study": float(i % 14),
            "revision_count": i % 5,
            "quiz_score_pct": 50.0 + (i % 40),
            "previous_performance_pct": 55.0,
            "difficulty": "medium",
            "study_duration_minutes": 35.0,
            "confidence_level": 3,
            "observed_retention_pct": max(15.0, 90.0 - (i % 14) * 3.5 + (i % 5) * 4.0),
        }
        for i in range(28)
    ]
    res_real = predict_retention_batch(topics, historical_observations=real_obs)
    assert res_real["model_metrics"]["model_status"] == "TRAINED_ON_STUDENT_DATA"
    assert res_real["model_metrics"]["real_student_samples"] == 28


def test_forgetting_curve_and_fastapi_endpoints():
    curve = generate_forgetting_curve({"title": "Mutex", "days_since_study": 2, "revision_count": 1}, horizon_days=14)
    assert len(curve) == 15
    assert curve[-1]["with_revision"] >= curve[-1]["without_revision"]

    client = TestClient(app)
    assert client.get("/health").status_code == 200
    assert client.get("/retention/models").status_code == 200

    rag_txt = client.post(
        "/rag/process-text",
        json={"title": "OS Notes", "text": "Deadlocks require mutual exclusion, hold and wait, no preemption, and circular wait."},
    )
    assert rag_txt.status_code == 200
    chunks = rag_txt.json()["chunks"]
    assert len(chunks) >= 1

    rag_q = client.post("/rag/query", json={"question": "What does deadlock require?", "chunks": chunks, "top_k": 3})
    assert rag_q.status_code == 200
    assert len(rag_q.json()["matches"]) >= 1


def test_notes_nlp_signals_extraction():
    sig_conf = extract_notes_nlp_signals("I am confused about mutual exclusion vs hold and wait? Still stuck on safety check.")
    assert sig_conf["has_notes"] is True
    assert sig_conf["confusion_score"] >= 0.35
    assert sig_conf["needs_concept_review"] is True
    assert "confused" in sig_conf["uncertainty_cues"]
    assert "mutual exclusion" not in sig_conf  # never returns raw note content

    sig_empty = extract_notes_nlp_signals("")
    assert sig_empty["has_notes"] is False and sig_empty["confusion_score"] == 0.0


def test_lstm_genuine_multi_session_sequences_and_padding():
    # Variable-length sequences padded with all-zero tail rows should train cleanly on real lengths
    seq1 = np.array([[0.0, 0, 50, 50, 2, 20, 2, 0.0, 0.0], [2.0, 1, 72, 50, 2, 45, 3, 0.3, 22.0], [0.0] * 9])
    seq2 = np.array([[1.0, 0, 80, 80, 1, 30, 4, 0.0, 0.0], [4.0, 2, 92, 80, 1, 60, 5, 0.4, 12.0], [7.0, 3, 95, 92, 1, 80, 5, 0.38, 3.0]])
    y = np.array([68.0, 91.0])

    lstm = LSTMRetentionRegressor(input_dim=9, hidden_dim=6, epochs=12, seed=42)
    lstm.fit_sequences([seq1, seq2] * 5, np.tile(y, 5))
    assert lstm.is_fitted is True
    assert lstm.sequence_source == "genuine_chronological_sequences"

    preds = lstm.predict_sequences([seq1, seq2])
    assert preds.shape == (2,)
    assert np.all((preds >= 2.0) & (preds <= 99.5))

    restored = LSTMRetentionRegressor.from_dict(lstm.to_dict())
    preds2 = restored.predict_sequences([seq1, seq2])
    assert np.allclose(preds, preds2, atol=1e-5)


def test_hyperparameter_tuning_unified_split_and_bundle_cache():
    topics = [
        {
            "study_topic_id": "t_seq",
            "title": "Dynamic Programming",
            "days_since_study": 4,
            "revision_count": 2,
            "quiz_score_pct": 78,
            "previous_performance_pct": 65,
            "difficulty": "hard",
            "study_duration_minutes": 60,
            "confidence_level": 3,
            "notes_nlp": extract_notes_nlp_signals("Still confused about state transitions?"),
        }
    ]
    # Fresh train (force_retrain=True)
    res1 = predict_retention_batch(topics, historical_observations=[], force_retrain=True)
    m1 = res1["model_metrics"]
    assert m1["cache_hit"] is False
    assert m1["data_provenance"] == "synthetic_data_experiment"
    assert m1["train_split_samples"] + m1["test_split_samples"] == m1["total_training_samples"]
    assert m1["test_split_samples"] == 32
    assert "classification" in m1 and "target_definition" in m1["classification"]
    # Notes NLP uncertainty cues appear in explanation
    assert any("notes flagged" in r.lower() for r in res1["predictions"][0]["reasons"])

    # Second identical call reuses saved bundle without retraining
    res2 = predict_retention_batch(topics, historical_observations=[])
    assert res2["model_metrics"]["cache_hit"] is True

    # Corrupt bundle artifact recovers cleanly without crashing
    BUNDLE_PATH.write_bytes(b"corrupt-pickle-bytes")
    res3 = predict_retention_batch(topics, historical_observations=[])
    assert res3["model_metrics"]["cache_hit"] is False
    assert len(res3["predictions"]) == 1


def test_ml_rag_vertex_ai_provider_selection_and_health(monkeypatch):
    from unittest.mock import MagicMock, patch
    from app import rag_engine

    monkeypatch.setenv("AI_PROVIDER", "VERTEX_AI")
    monkeypatch.setenv("GOOGLE_CLOUD_PROJECT", "edu-bridge-ai-180e3")
    monkeypatch.setenv("VERTEX_AI_LOCATION", "us-central1")
    monkeypatch.setenv("AI_ALLOW_STUDIO_FALLBACK", "false")

    # Without ADC and fallback disabled -> vertex-ai-unconnected
    with patch("google.auth.default", side_effect=RuntimeError("no adc")):
        c, tag, _ = rag_engine._resolve_ml_genai_client()
        assert c is None and tag == "vertex-ai-unconnected"

    # With ADC -> constructs genai.Client(vertexai=True, ...)
    fake_vertex = MagicMock()
    with (
        patch("google.auth.default", return_value=(object(), "edu-bridge-ai-180e3")),
        patch("google.genai.Client", return_value=fake_vertex) as mock_cls,
    ):
        c2, tag2, model2 = rag_engine._resolve_ml_genai_client()
        assert c2 is fake_vertex and tag2 == "vertex-ai"
        assert model2 == "gemini-2.5-flash"
        mock_cls.assert_called_once_with(vertexai=True, project="edu-bridge-ai-180e3", location="us-central1")

        st = rag_engine.get_ml_ai_provider_status()
        assert st["vertex_configured"] is True
        assert st["vertex_project"] == "edu-bridge-ai-180e3"

    tc = TestClient(app)
    hr = tc.get("/health")
    assert hr.status_code == 200 and "ai" in hr.json()
