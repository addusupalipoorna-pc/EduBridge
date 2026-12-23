from __future__ import annotations

import hashlib
import json
import math
import pickle
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
from sklearn.ensemble import GradientBoostingRegressor, HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
    root_mean_squared_error,
)
from sklearn.model_selection import GridSearchCV, KFold, cross_val_predict, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from .lstm_model import LSTMRetentionRegressor

DIFFICULTY_MAP = {"easy": 1.0, "medium": 2.0, "hard": 3.0}
MODEL_DIR = Path(__file__).resolve().parent.parent / "models"
MODEL_DIR.mkdir(parents=True, exist_ok=True)
BUNDLE_PATH = MODEL_DIR / "retention_bundle.pkl"
META_PATH = MODEL_DIR / "model_registry.json"
BUNDLE_SCHEMA_VERSION = "ret-schema-v3"

CONFUSION_CUES = [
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
]

MASTERY_CUES = [
    "clear",
    "understood",
    "solved",
    "easy now",
    "confident",
    "mastered",
    "revised",
]

DEFAULT_THRESHOLDS = {
    "low_min": 75.0,
    "medium_min": 50.0,
    "high_min": 25.0,
}

FEATURE_NAMES = [
    "days_since_study",
    "revision_count",
    "quiz_score_pct",
    "previous_performance_pct",
    "difficulty",
    "study_duration_minutes",
    "confidence_level",
    "revision_frequency",
    "revision_effectiveness",
]


def extract_notes_nlp_signals(notes: Optional[str]) -> Dict[str, Any]:
    """
    Extracts structured non-sensitive study signals from learner notes without
    equating raw sentiment to actual memory retention. Raw note text is never returned.
    """
    text = (notes or "").strip()
    if not text:
        return {
            "has_notes": False,
            "word_count": 0,
            "question_count": 0,
            "confusion_score": 0.0,
            "uncertainty_cues": [],
            "clarity_cues": [],
            "needs_concept_review": False,
            "nlp_disclaimer": "Linguistic cues highlight learner-reported difficulty; they are not clinical memory measurements.",
        }

    lower = text.lower()
    words = re.findall(r"\b\w+\b", lower)
    uncertainty_cues = [cue for cue in CONFUSION_CUES if cue in lower]
    clarity_cues = [cue for cue in MASTERY_CUES if cue in lower]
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
        "nlp_disclaimer": "Linguistic cues highlight learner-reported difficulty; they are not clinical memory measurements.",
    }


def compute_ebbinghaus_stability(
    revision_count: int,
    study_duration_minutes: float,
    confidence_level: float,
    difficulty_num: float,
    quiz_score_pct: float,
    revision_effectiveness: float = 0.0,
) -> float:
    """
    Computes memory stability S (in days) for Ebbinghaus curve R(t) = exp(-t / S).
    Higher revision count, recall/quiz mastery, confidence, revision effectiveness,
    and focused duration increase S; higher topic difficulty decreases S.
    """
    base_stability = 2.4
    rev_factor = 1.0 + 0.85 * max(0, revision_count)
    score_factor = 0.65 + 0.70 * (max(0.0, min(100.0, quiz_score_pct)) / 100.0)
    conf_factor = 0.70 + 0.15 * max(1.0, min(5.0, confidence_level))
    dur_factor = 0.85 + 0.25 * min(2.0, max(0.0, study_duration_minutes) / 45.0)
    eff_factor = 1.0 + max(-0.2, min(0.35, revision_effectiveness / 100.0))
    diff_penalty = 1.25 if difficulty_num == 1.0 else (1.0 if difficulty_num == 2.0 else 0.76)
    return max(0.8, base_stability * rev_factor * score_factor * conf_factor * dur_factor * eff_factor * diff_penalty)


def ebbinghaus_retention(days_since_study: float, stability_days: float) -> float:
    t = max(0.0, float(days_since_study))
    r = 100.0 * math.exp(-t / max(0.5, stability_days))
    return round(max(2.0, min(99.5, r)), 2)


def classify_risk(retention_pct: float, thresholds: Optional[Dict[str, float]] = None) -> str:
    th = thresholds or DEFAULT_THRESHOLDS
    if retention_pct >= float(th.get("low_min", 75.0)):
        return "Low risk"
    if retention_pct >= float(th.get("medium_min", 50.0)):
        return "Medium risk"
    if retention_pct >= float(th.get("high_min", 25.0)):
        return "High risk"
    return "Critical risk"


def _forgetting_window_label(days_until_review: int, retention_pct: float) -> str:
    if retention_pct < 25.0 or days_until_review <= 0:
        return "Immediate (< 24 hours)"
    if days_until_review <= 2:
        return f"Within {days_until_review} day(s)"
    if days_until_review <= 6:
        return f"3–{days_until_review} days"
    return f"{days_until_review}+ days"


def _extract_feature_vector(item: Dict[str, Any]) -> List[float]:
    days_since = float(item.get("days_since_study", 0.0) or 0.0)
    rev_count = float(item.get("revision_count", 0) or 0.0)
    quiz_score = float(item.get("quiz_score_pct", 70.0) or 70.0)
    prev_perf = float(item.get("previous_performance_pct", quiz_score) or quiz_score)
    diff_num = DIFFICULTY_MAP.get(str(item.get("difficulty", "medium")).lower(), 2.0)
    duration = float(item.get("study_duration_minutes", 30.0) or 30.0)
    confidence = float(item.get("confidence_level", 3.0) or 3.0)
    rev_freq = rev_count / max(1.0, days_since + 1.0)
    rev_eff = float(item.get("revision_effectiveness", quiz_score - prev_perf) or 0.0)
    return [
        days_since,
        rev_count,
        quiz_score,
        prev_perf,
        diff_num,
        duration,
        confidence,
        rev_freq,
        rev_eff,
    ]


def _generate_ebbinghaus_priors(n_samples: int = 160) -> tuple[np.ndarray, np.ndarray]:
    """
    Synthetic Ebbinghaus prior samples used ONLY during cold-start development
    when real student delayed-recall observations are insufficient (< 20).
    """
    rng = np.random.default_rng(42)
    X_rows = []
    y_rows = []
    for _ in range(n_samples):
        days_since = float(rng.uniform(0.0, 28.0))
        rev_count = int(rng.integers(0, 7))
        quiz_score = float(rng.uniform(25.0, 100.0))
        prev_perf = float(np.clip(quiz_score + rng.normal(0, 10), 20.0, 100.0))
        diff_num = float(rng.choice([1.0, 2.0, 3.0]))
        duration = float(rng.uniform(10.0, 90.0))
        confidence = float(rng.integers(1, 6))
        rev_freq = rev_count / max(1.0, days_since + 1.0)
        rev_eff = quiz_score - prev_perf

        stability = compute_ebbinghaus_stability(rev_count, duration, confidence, diff_num, quiz_score, rev_eff)
        perf_adjustment = (prev_perf - 65.0) * 0.12
        target = float(np.clip(ebbinghaus_retention(days_since, stability) + perf_adjustment + rng.normal(0, 2.2), 2.5, 99.0))
        X_rows.append([days_since, float(rev_count), quiz_score, prev_perf, diff_num, duration, confidence, rev_freq, rev_eff])
        y_rows.append(target)
    return np.array(X_rows, dtype=float), np.array(y_rows, dtype=float)


def _compute_regression_and_risk_metrics(y_true: np.ndarray, y_pred: np.ndarray, thresholds: Dict[str, float]) -> Dict[str, Any]:
    y_pred_c = np.clip(y_pred, 0.0, 100.0)
    errors = y_true - y_pred_c
    mae = float(mean_absolute_error(y_true, y_pred_c))
    mse = float(mean_squared_error(y_true, y_pred_c))
    rmse = float(root_mean_squared_error(y_true, y_pred_c))
    r2 = float(r2_score(y_true, y_pred_c)) if len(y_true) >= 2 else 0.0

    abs_err = np.abs(errors)
    error_dist = {
        "p50_abs_error": round(float(np.percentile(abs_err, 50)), 2),
        "p90_abs_error": round(float(np.percentile(abs_err, 90)), 2),
        "max_abs_error": round(float(np.max(abs_err)), 2),
        "within_5_pct": round(float(np.mean(abs_err <= 5.0) * 100.0), 1),
        "within_10_pct": round(float(np.mean(abs_err <= 10.0) * 100.0), 1),
    }

    # Risk classification metrics derived by thresholding continuous outputs
    labels_order = ["Low risk", "Medium risk", "High risk", "Critical risk"]
    y_true_cls = [classify_risk(float(v), thresholds) for v in y_true]
    y_pred_cls = [classify_risk(float(v), thresholds) for v in y_pred_c]

    acc = float(accuracy_score(y_true_cls, y_pred_cls))
    prec = float(precision_score(y_true_cls, y_pred_cls, average="weighted", zero_division=0))
    rec = float(recall_score(y_true_cls, y_pred_cls, average="weighted", zero_division=0))
    f1 = float(f1_score(y_true_cls, y_pred_cls, average="weighted", zero_division=0))
    cm = confusion_matrix(y_true_cls, y_pred_cls, labels=labels_order).tolist()

    # Binary at-risk ROC-AUC (<50% retention vs >=50%)
    y_true_bin = (y_true < float(thresholds.get("medium_min", 50.0))).astype(int)
    at_risk_prob = np.clip((100.0 - y_pred_c) / 100.0, 0.0, 1.0)
    roc_auc: Optional[float] = None
    if len(np.unique(y_true_bin)) == 2:
        try:
            roc_auc = round(float(roc_auc_score(y_true_bin, at_risk_prob)), 3)
        except Exception:
            roc_auc = None

    return {
        "mae": round(mae, 2),
        "mse": round(mse, 2),
        "rmse": round(rmse, 2),
        "r2_score": round(r2, 3),
        "error_distribution": error_dist,
        "classification": {
            "accuracy": round(acc, 3),
            "precision": round(prec, 3),
            "recall": round(rec, 3),
            "f1_score": round(f1, 3),
            "roc_auc": roc_auc,
            "labels": labels_order,
            "confusion_matrix": cm,
            "target_definition": (
                f"4-class risk bands from thresholds (Low>={thresholds.get('low_min', 75.0)}, "
                f"Medium>={thresholds.get('medium_min', 50.0)}, High>={thresholds.get('high_min', 25.0)}); "
                f"binary at-risk ROC-AUC uses retention < {thresholds.get('medium_min', 50.0)}%."
            ),
        },
    }


def _explain_topic_prediction(
    vec: np.ndarray,
    stability: float,
    blended_ret: float,
    topic: Dict[str, Any],
) -> tuple[List[str], List[Dict[str, Any]]]:
    days_since = float(vec[0, 0])
    rev_count = int(vec[0, 1])
    quiz_score = float(vec[0, 2])
    prev_perf = float(vec[0, 3])
    diff_num = float(vec[0, 4])
    duration = float(vec[0, 5])
    confidence = float(vec[0, 6])
    rev_eff = float(vec[0, 8])

    factors = []
    reasons = []

    # 1. Elapsed time factor
    time_impact = round(max(-35.0, min(15.0, 10.0 - days_since * 2.5)), 1)
    factors.append({"factor": "Days Since Last Study", "value": f"{days_since:.1f} days", "impact_pct": time_impact})
    if days_since >= 7:
        reasons.append(f"Elapsed {int(days_since)} days since last study accelerates memory decay along the forgetting curve.")
    elif days_since <= 1:
        reasons.append("Studied within the last 24 hours, keeping short-term recall elevated.")

    # 2. Revision count
    rev_impact = round(min(28.0, -8.0 + rev_count * 7.5), 1)
    factors.append({"factor": "Prior Revisions", "value": f"{rev_count} sessions", "impact_pct": rev_impact})
    if rev_count == 0:
        reasons.append("Zero spaced-repetition revisions completed yet (steepest initial decay rate).")
    elif rev_count >= 2:
        reasons.append(f"{rev_count} revisions increased estimated memory stability to {stability:.1f} days.")

    # 3. Assessment / recall accuracy
    quiz_impact = round((quiz_score - 65.0) * 0.35, 1)
    factors.append({"factor": "Quiz & Recall Score", "value": f"{quiz_score:.0f}%", "impact_pct": quiz_impact})
    if quiz_score < 60:
        reasons.append(f"Low assessment accuracy ({quiz_score:.0f}%) suggests incomplete consolidation.")
    elif quiz_score >= 85:
        reasons.append(f"Strong assessment performance ({quiz_score:.0f}%) reinforces recall durability.")

    # 4. Difficulty & confidence
    diff_label = str(topic.get("difficulty", "medium")).capitalize()
    diff_impact = 6.0 if diff_num == 1.0 else (0.0 if diff_num == 2.0 else -9.5)
    factors.append({"factor": "Topic Difficulty", "value": diff_label, "impact_pct": diff_impact})
    if diff_num >= 3.0:
        reasons.append("High topic difficulty raises the required revision frequency.")

    conf_impact = round((confidence - 3.0) * 4.5, 1)
    factors.append({"factor": "Self-Reported Confidence", "value": f"{int(confidence)}/5", "impact_pct": conf_impact})
    if confidence <= 2:
        reasons.append(f"Low learner confidence ({int(confidence)}/5) signals fragile retrieval cues.")

    # 5. Study duration & effectiveness
    dur_impact = round(min(8.0, (duration - 25.0) * 0.15), 1)
    factors.append({"factor": "Cumulative Study Time", "value": f"{int(duration)}m", "impact_pct": dur_impact})
    if rev_eff > 5:
        reasons.append(f"Positive revision effectiveness (+{rev_eff:.0f}% score trend) boosted stability.")

    # 6. Consent-gated NLP study notes signals (never exposes raw notes)
    notes_nlp = topic.get("notes_nlp") or {}
    conf_score = float(notes_nlp.get("confusion_score", 0.0) or 0.0)
    if notes_nlp.get("has_notes") and conf_score >= 0.25:
        nlp_impact = round(-min(12.0, conf_score * 14.0), 1)
        cues = ", ".join(notes_nlp.get("uncertainty_cues", [])[:3]) or f"{notes_nlp.get('question_count', 0)} open question(s)"
        factors.append({"factor": "Study Notes Confusion Cues", "value": cues, "impact_pct": nlp_impact})
        reasons.append(f"Learner study notes flagged review cues ({cues}).")

    factors.sort(key=lambda f: abs(f["impact_pct"]), reverse=True)
    return reasons, factors


def _build_session_sequence_matrix(session_sequence: Optional[List[Dict[str, Any]]]) -> Optional[np.ndarray]:
    if not session_sequence or len(session_sequence) < 2:
        return None
    rows = [_extract_feature_vector(step) for step in session_sequence]
    return np.asarray(rows, dtype=float)


def _compute_cache_key(
    X_all: np.ndarray,
    y_all: np.ndarray,
    training_mode: str,
    real_count: int,
    genuine_seq_count: int,
    thresholds: Dict[str, float],
) -> str:
    h = hashlib.sha256()
    h.update(BUNDLE_SCHEMA_VERSION.encode("utf-8"))
    h.update(f"|{training_mode}|{real_count}|{genuine_seq_count}|".encode("utf-8"))
    h.update(json.dumps(thresholds, sort_keys=True).encode("utf-8"))
    h.update(np.round(X_all, 4).tobytes())
    h.update(np.round(y_all, 4).tobytes())
    return h.hexdigest()[:24]


def _load_cached_bundle(expected_key: str) -> Optional[Dict[str, Any]]:
    if not BUNDLE_PATH.exists():
        return None
    try:
        with open(BUNDLE_PATH, "rb") as f:
            bundle = pickle.load(f)
        if not isinstance(bundle, dict):
            return None
        if bundle.get("schema_version") != BUNDLE_SCHEMA_VERSION:
            return None
        if bundle.get("cache_key") != expected_key:
            return None
        if bundle.get("model") is None or "lstm_dict" not in bundle or "model_metrics" not in bundle:
            return None
        lstm = LSTMRetentionRegressor.from_dict(bundle["lstm_dict"])
        bundle["lstm_model"] = lstm
        return bundle
    except Exception:
        # Corrupt or incompatible bundle artifact: ignore cleanly and retrain
        return None


def predict_retention_batch(
    topics: List[Dict[str, Any]],
    historical_observations: Optional[List[Dict[str, Any]]] = None,
    thresholds: Optional[Dict[str, float]] = None,
    force_retrain: bool = False,
) -> Dict[str, Any]:
    thresholds = {**DEFAULT_THRESHOLDS, **(thresholds or {})}
    historical_observations = historical_observations or []

    real_rows: List[tuple[List[float], float, str, Optional[np.ndarray]]] = []
    for obs in historical_observations:
        if obs.get("observed_retention_pct") is not None:
            real_rows.append(
                (
                    _extract_feature_vector(obs),
                    float(obs["observed_retention_pct"]),
                    str(obs.get("observed_at") or ""),
                    _build_session_sequence_matrix(obs.get("session_sequence")),
                )
            )

    real_count = len(real_rows)
    if real_count >= 25:
        ts_count = sum(1 for row in real_rows if row[2])
        if ts_count >= max(10, int(0.8 * real_count)):
            real_rows.sort(key=lambda r: r[2])
            split_strategy = "chronological_time_aware_holdout"
        else:
            split_strategy = "reproducible_holdout_seed_42"
        X_all = np.array([r[0] for r in real_rows], dtype=float)
        y_all = np.array([r[1] for r in real_rows], dtype=float)
        seq_all = [r[3] for r in real_rows]
        training_mode = "validated_real_student_data"
        data_provenance = "real_student_data_evaluation"
        model_status = "TRAINED_ON_STUDENT_DATA"
    else:
        prior_X, prior_y = _generate_ebbinghaus_priors(160)
        if real_count > 0:
            X_all = np.vstack([prior_X, np.array([r[0] for r in real_rows], dtype=float)])
            y_all = np.concatenate([prior_y, np.array([r[1] for r in real_rows], dtype=float)])
            seq_all = [None] * len(prior_X) + [r[3] for r in real_rows]
            training_mode = "hybrid_student_plus_synthetic_priors"
            data_provenance = "mixed_data_experiment"
        else:
            X_all = prior_X
            y_all = prior_y
            seq_all = [None] * len(prior_X)
            training_mode = "synthetic_ebbinghaus_priors_only"
            data_provenance = "synthetic_data_experiment"
        split_strategy = "reproducible_holdout_seed_42"
        model_status = "EXPERIMENTAL"

    genuine_seq_count = sum(1 for s in seq_all if s is not None)
    cache_key = _compute_cache_key(X_all, y_all, training_mode, real_count, genuine_seq_count, thresholds)
    cached = None if force_retrain else _load_cached_bundle(cache_key)

    if cached is not None:
        best_model = cached["model"]
        lstm_model = cached["lstm_model"]
        metrics = {**cached["model_metrics"], "cache_hit": True}
    else:
        # ONE unified reproducible outer holdout split across ALL 5 models (zero test-set leakage)
        indices = np.arange(len(X_all))
        if split_strategy == "chronological_time_aware_holdout":
            cut = max(5, int(len(indices) * 0.8))
            idx_tr, idx_te = indices[:cut], indices[cut:]
        else:
            idx_tr, idx_te = train_test_split(indices, test_size=0.2, random_state=42)

        X_tr, X_te = X_all[idx_tr], X_all[idx_te]
        y_tr, y_te = y_all[idx_tr], y_all[idx_te]
        seq_tr = [seq_all[i] for i in idx_tr]
        seq_te = [seq_all[i] for i in idx_te]

        inner_splits = min(3, max(2, len(X_tr) // 6))
        inner_cv = KFold(n_splits=inner_splits, shuffle=True, random_state=42)

        tuned_specs = {
            "RandomForestRegressor": (
                Pipeline([("imputer", SimpleImputer(strategy="median")), ("model", RandomForestRegressor(random_state=42))]),
                {"model__n_estimators": [60, 100], "model__max_depth": [5, 7], "model__min_samples_leaf": [2]},
            ),
            "GradientBoostingRegressor": (
                Pipeline([("imputer", SimpleImputer(strategy="median")), ("model", GradientBoostingRegressor(random_state=42))]),
                {"model__n_estimators": [80, 120], "model__learning_rate": [0.05, 0.08], "model__max_depth": [3]},
            ),
            "HistGradientBoostingRegressor": (
                Pipeline([("imputer", SimpleImputer(strategy="median")), ("model", HistGradientBoostingRegressor(random_state=42))]),
                {"model__max_iter": [80, 120], "model__max_depth": [4, 6], "model__learning_rate": [0.07]},
            ),
        }

        comparison: List[Dict[str, Any]] = []
        best_params_by_model: Dict[str, Any] = {}
        fitted_on_train: Dict[str, Any] = {}
        best_name = "GradientBoostingRegressor"
        best_holdout_mae = float("inf")
        best_full_metrics: Dict[str, Any] = {}

        # 1. Linear Regression baseline evaluated on same outer holdout (X_te, y_te)
        lin_pipe = Pipeline(
            [("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler()), ("model", LinearRegression())]
        )
        lin_cv_preds = cross_val_predict(lin_pipe, X_tr, y_tr, cv=inner_cv) if len(X_tr) >= inner_splits * 2 else None
        lin_cv_mae = round(float(mean_absolute_error(y_tr, lin_cv_preds)), 2) if lin_cv_preds is not None else None
        lin_pipe.fit(X_tr, y_tr)
        lin_eval = _compute_regression_and_risk_metrics(y_te, lin_pipe.predict(X_te), thresholds)
        fitted_on_train["LinearRegression"] = lin_pipe
        best_params_by_model["LinearRegression"] = {}
        comparison.append(
            {
                "algorithm": "LinearRegression",
                "experimental": False,
                "cv_mae": lin_cv_mae,
                "best_params": {},
                "mae": lin_eval["mae"],
                "mse": lin_eval["mse"],
                "rmse": lin_eval["rmse"],
                "r2_score": lin_eval["r2_score"],
                "risk_accuracy": lin_eval["classification"]["accuracy"],
                "risk_f1": lin_eval["classification"]["f1_score"],
            }
        )
        if lin_eval["mae"] < best_holdout_mae:
            best_holdout_mae = lin_eval["mae"]
            best_name = "LinearRegression"
            best_full_metrics = lin_eval

        # 2. Hyperparameter-tuned classical ML candidates via GridSearchCV INSIDE X_tr only
        for name, (pipe, grid) in tuned_specs.items():
            if len(X_tr) >= max(8, inner_splits * 2):
                gs = GridSearchCV(pipe, param_grid=grid, cv=inner_cv, scoring="neg_mean_absolute_error", n_jobs=1)
                gs.fit(X_tr, y_tr)
                tuned_est = gs.best_estimator_
                best_p = {k.replace("model__", ""): v for k, v in gs.best_params_.items()}
                cv_mae = round(float(-gs.best_score_), 2)
            else:
                pipe.fit(X_tr, y_tr)
                tuned_est = pipe
                best_p = {}
                cv_mae = None

            te_preds = tuned_est.predict(X_te)
            eval_metrics = _compute_regression_and_risk_metrics(y_te, te_preds, thresholds)
            fitted_on_train[name] = tuned_est
            best_params_by_model[name] = best_p
            comparison.append(
                {
                    "algorithm": name,
                    "experimental": False,
                    "cv_mae": cv_mae,
                    "best_params": best_p,
                    "mae": eval_metrics["mae"],
                    "mse": eval_metrics["mse"],
                    "rmse": eval_metrics["rmse"],
                    "r2_score": eval_metrics["r2_score"],
                    "risk_accuracy": eval_metrics["classification"]["accuracy"],
                    "risk_f1": eval_metrics["classification"]["f1_score"],
                }
            )
            if eval_metrics["mae"] < best_holdout_mae:
                best_holdout_mae = eval_metrics["mae"]
                best_name = name
                best_full_metrics = eval_metrics

        # 3. LSTM Regressor evaluated on the exact same holdout observations (X_te / y_te or matched genuine seq_te)
        real_seq_train = [(s, y_val) for s, y_val in zip(seq_tr, y_tr) if s is not None]
        has_real_sequences = len(real_seq_train) >= 10 and sum(1 for s in seq_te if s is not None) >= 2
        lstm_eval = LSTMRetentionRegressor(input_dim=len(FEATURE_NAMES), hidden_dim=12, lr=0.02, epochs=45, seed=42)
        if has_real_sequences:
            lstm_eval.fit_sequences([p[0] for p in real_seq_train], np.array([p[1] for p in real_seq_train], dtype=float))
            lstm_te_preds = lstm_eval.predict_sequences(seq_te, fallback_X=X_te)
            lstm_sequence_status = "trained_on_real_sequences"
        else:
            lstm_eval.fit(X_tr, y_tr)
            lstm_te_preds = lstm_eval.predict(X_te)
            lstm_sequence_status = "experimental_cold_start_tabular"

        lstm_metrics = _compute_regression_and_risk_metrics(y_te, lstm_te_preds, thresholds)
        best_params_by_model["LSTMRetentionRegressor"] = {"hidden_dim": 12, "epochs": 45, "lr": 0.02, "sequence_mode": lstm_sequence_status}
        comparison.append(
            {
                "algorithm": "LSTMRetentionRegressor",
                "experimental": True,
                "cv_mae": None,
                "best_params": best_params_by_model["LSTMRetentionRegressor"],
                "mae": lstm_metrics["mae"],
                "mse": lstm_metrics["mse"],
                "rmse": lstm_metrics["rmse"],
                "r2_score": lstm_metrics["r2_score"],
                "risk_accuracy": lstm_metrics["classification"]["accuracy"],
                "risk_f1": lstm_metrics["classification"]["f1_score"],
            }
        )

        # Allow LSTM to win only if genuinely trained on sequences and demonstrably better on identical test split
        if has_real_sequences and lstm_metrics["mae"] < best_holdout_mae - 0.5:
            best_holdout_mae = lstm_metrics["mae"]
            best_name = "LSTMRetentionRegressor"
            best_full_metrics = lstm_metrics

        comparison.sort(key=lambda c: c["mae"])

        # Refit best estimator + full LSTM on ALL available training data (preserving tuned params) for inference
        if best_name == "LSTMRetentionRegressor":
            full_winner = LSTMRetentionRegressor(input_dim=len(FEATURE_NAMES), hidden_dim=12, lr=0.02, epochs=45, seed=42)
            full_seqs = [(s, y_v) for s, y_v in zip(seq_all, y_all) if s is not None]
            full_winner.fit_sequences([p[0] for p in full_seqs], np.array([p[1] for p in full_seqs], dtype=float))
            best_model = full_winner
            lstm_model = full_winner
        else:
            winner_template = fitted_on_train[best_name]
            winner_template.fit(X_all, y_all)
            best_model = winner_template

            lstm_model = LSTMRetentionRegressor(input_dim=len(FEATURE_NAMES), hidden_dim=12, lr=0.02, epochs=45, seed=42)
            if has_real_sequences:
                full_seqs = [(s, y_v) for s, y_v in zip(seq_all, y_all) if s is not None]
                lstm_model.fit_sequences([p[0] for p in full_seqs], np.array([p[1] for p in full_seqs], dtype=float))
            else:
                lstm_model.fit(X_all, y_all)

        # Feature importances from best tree model (or tuned GradientBoostingRegressor fallback)
        imp_source = best_model
        if not hasattr(imp_source, "named_steps") or not hasattr(imp_source.named_steps.get("model", object()), "feature_importances_"):
            imp_source = fitted_on_train["GradientBoostingRegressor"]
            imp_source.fit(X_all, y_all)
        model_step = imp_source.named_steps["model"]
        importances = getattr(model_step, "feature_importances_", None)
        feature_importance = (
            {name: round(float(val), 3) for name, val in zip(FEATURE_NAMES, importances)}
            if importances is not None
            else {}
        )

        trained_at = datetime.now(timezone.utc).isoformat()
        version_id = f"ret-v3-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}"
        metrics = {
            "version": version_id,
            "algorithm": best_name,
            "model_status": model_status,
            "training_mode": training_mode,
            "data_provenance": data_provenance,
            "split_strategy": split_strategy,
            "lstm_sequence_status": lstm_sequence_status,
            "genuine_sequence_count": genuine_seq_count,
            "real_student_samples": real_count,
            "synthetic_prior_samples": 0 if real_count >= 25 else 160,
            "total_training_samples": int(len(X_all)),
            "train_split_samples": int(len(X_tr)),
            "test_split_samples": int(len(X_te)),
            "cv_folds": inner_splits,
            "tuning_method": "GridSearchCV(scoring=neg_mean_absolute_error, inner_only=True)",
            "best_params": best_params_by_model.get(best_name, {}),
            "thresholds": thresholds,
            "feature_importance": feature_importance,
            "model_comparison": comparison,
            "last_trained_at": trained_at,
            "cache_hit": False,
            **best_full_metrics,
            "honesty_notice": (
                "MODEL STATUS: EXPERIMENTAL — Insufficient real delayed-recall observations (< 25). "
                "Predictions combine Ebbinghaus forgetting theory with development priors and should be treated as estimates, not validated clinical memory measurements."
                if model_status == "EXPERIMENTAL"
                else "Trained and evaluated on chronological/held-out real learner delayed-recall and quiz observations."
            ),
        }

        try:
            with open(BUNDLE_PATH, "wb") as f:
                pickle.dump(
                    {
                        "schema_version": BUNDLE_SCHEMA_VERSION,
                        "cache_key": cache_key,
                        "version": version_id,
                        "best_algorithm": best_name,
                        "model": best_model,
                        "lstm_dict": lstm_model.to_dict(),
                        "model_metrics": metrics,
                        "thresholds": thresholds,
                        "trained_at": trained_at,
                    },
                    f,
                )
            META_PATH.write_text(
                json.dumps(
                    {
                        "active_version": version_id,
                        "best_algorithm": best_name,
                        "model_status": model_status,
                        "training_mode": training_mode,
                        "data_provenance": data_provenance,
                        "split_strategy": split_strategy,
                        "lstm_sequence_status": lstm_sequence_status,
                        "best_params": best_params_by_model.get(best_name, {}),
                        "real_student_samples": real_count,
                        "total_training_samples": int(len(X_all)),
                        "comparison": comparison,
                        "updated_at": trained_at,
                    },
                    indent=2,
                ),
                encoding="utf-8",
            )
        except Exception as exc:
            print(f"Model serialization warning: {exc}")

    predictions = []
    today = datetime.now(timezone.utc).date()

    for topic in topics:
        vec = np.array([_extract_feature_vector(topic)], dtype=float)
        days_since = float(vec[0, 0])
        rev_count = int(vec[0, 1])
        quiz_score = float(vec[0, 2])
        diff_num = float(vec[0, 4])
        duration = float(vec[0, 5])
        confidence = float(vec[0, 6])
        rev_eff = float(vec[0, 8])

        stability = compute_ebbinghaus_stability(rev_count, duration, confidence, diff_num, quiz_score, rev_eff)
        baseline_ret = ebbinghaus_retention(days_since, stability)

        topic_seq = _build_session_sequence_matrix(topic.get("session_sequence"))
        if isinstance(best_model, LSTMRetentionRegressor) and topic_seq is not None:
            ml_ret = round(float(best_model.predict_sequences([topic_seq], fallback_X=vec)[0]), 2)
        else:
            ml_ret = round(float(np.clip(best_model.predict(vec)[0], 2.0, 99.5)), 2)

        if topic_seq is not None and lstm_model.sequence_source == "genuine_chronological_sequences":
            lstm_ret = round(float(lstm_model.predict_sequences([topic_seq], fallback_X=vec)[0]), 2)
        else:
            lstm_ret = round(float(np.clip(lstm_model.predict(vec)[0], 2.0, 99.5)), 2)

        blended_ret = round(0.40 * baseline_ret + 0.60 * ml_ret, 2)
        forgetting_prob = round(100.0 - blended_ret, 2)
        memory_strength = round(min(100.0, stability * 6.5), 1)
        risk = classify_risk(blended_ret, thresholds)

        target_days = max(0.0, -stability * math.log(0.75))
        days_remaining = 0 if blended_ret < 75.0 else max(0, round(target_days - days_since))
        rec_date = (today + timedelta(days=days_remaining)).isoformat()
        forgetting_window = _forgetting_window_label(days_remaining, blended_ret)

        reasons, xai_factors = _explain_topic_prediction(vec, stability, blended_ret, topic)
        has_measured_recall = topic.get("measured_recall_pct") is not None

        predictions.append(
            {
                "study_topic_id": topic.get("study_topic_id"),
                "title": topic.get("title", "Topic"),
                "baseline_retention_pct": baseline_ret,
                "ml_retention_pct": ml_ret,
                "lstm_experimental_pct": lstm_ret,
                "blended_retention_pct": blended_ret,
                "forgetting_probability_pct": forgetting_prob,
                "memory_strength": memory_strength,
                "stability_days": round(stability, 2),
                "risk_category": risk,
                "expected_forgetting_window": forgetting_window,
                "recommended_revision_date": rec_date,
                "days_until_review": days_remaining,
                "measured_recall_pct": topic.get("measured_recall_pct"),
                "measurement_basis": "calibrated_with_delayed_recall" if has_measured_recall else "estimated_theoretical_and_ml",
                "notes_nlp": topic.get("notes_nlp"),
                "reasons": reasons,
                "xai": {
                    "top_factors": xai_factors,
                    "explanation_note": "Model feature attributions show statistical associations in the estimator; they do not establish biological causation.",
                },
            }
        )

    return {
        "predictions": predictions,
        "model_metrics": metrics,
    }


def generate_forgetting_curve(topic: Dict[str, Any], horizon_days: int = 14) -> List[Dict[str, Any]]:
    days_since = float(topic.get("days_since_study", 0.0) or 0.0)
    rev_count = int(topic.get("revision_count", 0) or 0)
    quiz_score = float(topic.get("quiz_score_pct", 70.0) or 70.0)
    diff_num = DIFFICULTY_MAP.get(str(topic.get("difficulty", "medium")).lower(), 2.0)
    duration = float(topic.get("study_duration_minutes", 30.0) or 30.0)
    confidence = float(topic.get("confidence_level", 3.0) or 3.0)
    rev_eff = float(topic.get("revision_effectiveness", 0.0) or 0.0)

    stability = compute_ebbinghaus_stability(rev_count, duration, confidence, diff_num, quiz_score, rev_eff)
    boosted_stability = compute_ebbinghaus_stability(
        rev_count + 1,
        duration + 20,
        min(5.0, confidence + 1),
        diff_num,
        min(100.0, quiz_score + 10),
        max(rev_eff, 10.0),
    )

    points = []
    for d in range(horizon_days + 1):
        without_rev = ebbinghaus_retention(days_since + d, stability)
        with_rev = without_rev if d < 2 else ebbinghaus_retention(d - 2, boosted_stability)
        points.append(
            {
                "day": d,
                "label": f"Day {d}",
                "without_revision": without_rev,
                "with_revision": with_rev,
            }
        )
    return points


def get_model_registry_status() -> Dict[str, Any]:
    if META_PATH.exists():
        try:
            return json.loads(META_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {
        "active_version": "untrained",
        "best_algorithm": "GradientBoostingRegressor",
        "model_status": "EXPERIMENTAL",
        "real_student_samples": 0,
    }
