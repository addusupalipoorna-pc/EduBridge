import json
import os
import random
import re
import time
from datetime import datetime, timezone
from typing import Any, Optional

from google import genai
from google.genai import types

from ..db import execute_sql, new_id
from ..middleware.security import sanitize_prompt_input
from .cloud_observability import emit_structured_log, record_custom_metric
from .gcp_service import get_gcp_config, get_runtime_secret

GEMINI_KEY = get_runtime_secret("GEMINI_API_KEY", "edubridge-gemini-key") or (os.getenv("GOOGLE_API_KEY") or "").strip()
_gcp_cfg = get_gcp_config()
AI_PROVIDER_CONFIG = (os.getenv("AI_PROVIDER") or ("VERTEX_AI" if _gcp_cfg["vertexAiRequested"] else "GOOGLE_AI_STUDIO")).strip().upper()
ALLOW_STUDIO_FALLBACK = os.getenv("AI_ALLOW_STUDIO_FALLBACK", "false").strip().lower() in ("1", "true", "yes")
GEMINI_MODEL = (
    (os.getenv("VERTEX_AI_MODEL") or os.getenv("GEMINI_MODEL") or "gemini-2.5-flash")
    if AI_PROVIDER_CONFIG == "VERTEX_AI"
    else (os.getenv("GEMINI_MODEL") or "gemini-2.5-flash")
).strip()

_genai_client = None
if GEMINI_KEY:
    try:
        _genai_client = genai.Client(api_key=GEMINI_KEY)
    except Exception as exc:
        print(f"Failed to initialize google-genai Client: {exc}")

_vertex_client = None
if _gcp_cfg["vertexAiEnabled"] and _gcp_cfg["projectId"]:
    try:
        _vertex_client = genai.Client(
            vertexai=True,
            project=_gcp_cfg["projectId"],
            location=_gcp_cfg["vertexAiLocation"],
        )
    except Exception as exc:
        print(f"Failed to initialize Vertex AI GenAI Client: {exc}")


def _resolve_active_client() -> tuple[Any, str]:
    """
    Explicitly selects VERTEX_AI or GOOGLE_AI_STUDIO based on AI_PROVIDER / USE_VERTEX_AI.
    Never silently falls back from VERTEX_AI to GOOGLE_AI_STUDIO unless AI_ALLOW_STUDIO_FALLBACK=true.
    """
    if AI_PROVIDER_CONFIG == "VERTEX_AI":
        if _vertex_client is not None:
            return _vertex_client, "vertex-ai"
        if ALLOW_STUDIO_FALLBACK and _genai_client is not None:
            return _genai_client, "google-ai-studio"
        return None, "vertex-ai-unconnected"
    if _genai_client is not None:
        return _genai_client, "google-ai-studio"
    return None, "local-fallback"


_initial_client, _initial_tag = _resolve_active_client()
_runtime_state: dict[str, Any] = {
    "status": "connected" if _initial_client else "not_configured",
    "lastError": None,
    "cooldownUntil": 0.0,
    "lastSuccessAt": None,
    "lastProbeStatus": "NOT TESTED",
}


def classify_gemini_error(err: Exception | str) -> str:
    msg = str(err or "").lower()
    if any(k in msg for k in ("429", "quota", "resource_exhausted", "rate limit")):
        return "quota_exceeded"
    if any(k in msg for k in ("401", "403", "api_key_invalid", "api key not valid", "permission_denied")):
        return "invalid_api_key"
    if "timeout" in msg or "timed out" in msg:
        return "timeout"
    return "api_unavailable"


def _record_failure(err: Exception) -> str:
    reason = classify_gemini_error(err)
    _runtime_state["status"] = "quota_exceeded" if reason == "quota_exceeded" else "unavailable"
    _runtime_state["lastError"] = str(err)[:240]
    _runtime_state["cooldownUntil"] = time.time() + (60.0 if reason == "quota_exceeded" else 25.0)
    return reason


def _record_success() -> None:
    _runtime_state["status"] = "connected"
    _runtime_state["lastError"] = None
    _runtime_state["cooldownUntil"] = 0.0
    _runtime_state["lastSuccessAt"] = datetime.now(timezone.utc).isoformat()


def _log_token_usage(
    *,
    user_id: Optional[str],
    provider: str,
    model: str,
    feature: str,
    prompt_chars: int,
    output_chars: int,
    latency_ms: int,
    status: str,
) -> None:
    try:
        est_tokens = max(1, (prompt_chars + output_chars) // 4)
        execute_sql(
            """INSERT INTO token_usage_logs (id, user_id, provider, model, feature, prompt_chars, output_chars, estimated_tokens, latency_ms, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (new_id(), user_id, provider, model, feature, prompt_chars, output_chars, est_tokens, latency_ms, status),
        )
    except Exception:
        pass


def get_ai_config_status() -> dict[str, Any]:
    gcp = get_gcp_config()
    client, active_provider = _resolve_active_client()

    if not client:
        err_status = "CONFIGURATION MISSING" if AI_PROVIDER_CONFIG == "VERTEX_AI" and not gcp["connected"] else "not_configured"
        return {
            "provider": active_provider,
            "requestedProvider": AI_PROVIDER_CONFIG,
            "geminiConfigured": bool(_genai_client),
            "vertexAiConfigured": bool(_vertex_client),
            "geminiModel": GEMINI_MODEL,
            "status": "not_configured",
            "statusLabel": "Local Adaptive Mode",
            "vertexConnectionStatus": "NOT CONNECTED" if AI_PROVIDER_CONFIG == "VERTEX_AI" else "NOT TESTED",
            "lastError": _runtime_state["lastError"],
            "lastSuccessAt": _runtime_state["lastSuccessAt"],
            "localMlEngine": "scikit-learn+lstm",
            "localRagEngine": "tfidf-svd-cosine",
            "gcpStatus": gcp["gcpStatus"],
            "gcp": gcp,
            "requiresAnthropic": False,
        }

    now = time.time()
    eff_status = _runtime_state["status"]
    if _runtime_state["cooldownUntil"] <= now and eff_status in ("quota_exceeded", "unavailable"):
        eff_status = "connected"

    labels = {
        "connected": "Adaptive AI Ready",
        "quota_exceeded": "AI Busy — Local Adaptive Mode",
        "unavailable": "AI Temporarily Unavailable — Local Mode",
        "invalid_api_key": "Local Adaptive Mode",
        "not_configured": "Local Adaptive Mode",
    }

    return {
        "provider": active_provider,
        "requestedProvider": AI_PROVIDER_CONFIG,
        "geminiConfigured": bool(_genai_client),
        "vertexAiConfigured": bool(_vertex_client),
        "vertexProject": gcp.get("projectId"),
        "vertexLocation": gcp.get("vertexAiLocation"),
        "vertexModel": (os.getenv("VERTEX_AI_MODEL") or GEMINI_MODEL),
        "allowStudioFallback": ALLOW_STUDIO_FALLBACK,
        "geminiModel": GEMINI_MODEL,
        "status": eff_status,
        "statusLabel": labels.get(eff_status, labels["connected"]),
        "vertexConnectionStatus": (
            _runtime_state["lastProbeStatus"]
            if _vertex_client
            else ("CONFIGURATION MISSING" if not gcp.get("projectConfigured") else "NOT CONNECTED")
        ),
        "lastError": _runtime_state["lastError"],
        "lastSuccessAt": _runtime_state["lastSuccessAt"],
        "localMlEngine": "scikit-learn+lstm",
        "localRagEngine": "tfidf-svd-cosine",
        "gcpStatus": gcp["gcpStatus"],
        "gcp": gcp,
        "requiresAnthropic": False,
    }


def probe_vertex_ai_connection() -> dict[str, Any]:
    """
    Probes Google Cloud Vertex AI connectivity honestly without silently falling back to AI Studio.
    """
    gcp = get_gcp_config()
    if not gcp.get("projectConfigured"):
        return {
            "connected": False,
            "provider": "vertex-ai",
            "model": os.getenv("VERTEX_AI_MODEL") or GEMINI_MODEL,
            "location": gcp.get("vertexAiLocation"),
            "status": "CONFIGURATION MISSING",
            "detail": "Set GOOGLE_CLOUD_PROJECT and Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS).",
        }
    if not gcp.get("connected"):
        return {
            "connected": False,
            "provider": "vertex-ai",
            "project": gcp.get("projectId"),
            "location": gcp.get("vertexAiLocation"),
            "model": os.getenv("VERTEX_AI_MODEL") or GEMINI_MODEL,
            "status": "NOT CONNECTED",
            "detail": gcp.get("adcError") or "GCP ADC credentials not available.",
        }

    client = _vertex_client
    if client is None:
        try:
            client = genai.Client(
                vertexai=True,
                project=gcp["projectId"],
                location=gcp["vertexAiLocation"],
            )
        except Exception as exc:
            return {
                "connected": False,
                "provider": "vertex-ai",
                "project": gcp.get("projectId"),
                "location": gcp.get("vertexAiLocation"),
                "model": os.getenv("VERTEX_AI_MODEL") or GEMINI_MODEL,
                "status": "SERVICE UNAVAILABLE",
                "detail": str(exc)[:180],
            }

    t0 = time.time()
    v_model = (os.getenv("VERTEX_AI_MODEL") or GEMINI_MODEL).strip()
    try:
        tok = client.models.count_tokens(model=v_model, contents="vertex healthcheck")
        return {
            "connected": True,
            "provider": "vertex-ai",
            "project": gcp.get("projectId"),
            "location": gcp.get("vertexAiLocation"),
            "model": v_model,
            "status": "CONNECTED",
            "latencyMs": round((time.time() - t0) * 1000),
            "totalTokens": getattr(tok, "total_tokens", None),
        }
    except Exception as exc:
        reason = classify_gemini_error(exc)
        st = "PERMISSION DENIED" if reason == "invalid_api_key" else "SERVICE UNAVAILABLE"
        return {
            "connected": False,
            "provider": "vertex-ai",
            "project": gcp.get("projectId"),
            "location": gcp.get("vertexAiLocation"),
            "model": v_model,
            "status": st,
            "errorCategory": reason,
        }


def probe_ai_connection() -> dict[str, Any]:
    client, provider_tag = _resolve_active_client()
    if not client:
        return {
            "connected": False,
            "provider": provider_tag,
            "model": GEMINI_MODEL,
            "status": "NOT CONNECTED",
        }
    t0 = time.time()
    try:
        tok = client.models.count_tokens(model=GEMINI_MODEL, contents="healthcheck")
        latency_ms = round((time.time() - t0) * 1000)
        _record_success()
        _runtime_state["lastProbeStatus"] = "CONNECTED"
        return {
            "connected": True,
            "provider": provider_tag,
            "model": GEMINI_MODEL,
            "status": "CONNECTED",
            "latencyMs": latency_ms,
            "totalTokens": getattr(tok, "total_tokens", None),
            "lastSuccessAt": _runtime_state["lastSuccessAt"],
        }
    except Exception as exc:
        reason = _record_failure(exc)
        st = "PERMISSION DENIED" if reason == "invalid_api_key" else "SERVICE UNAVAILABLE"
        _runtime_state["lastProbeStatus"] = st
        return {
            "connected": False,
            "provider": provider_tag,
            "model": GEMINI_MODEL,
            "status": st,
            "errorCategory": reason,
        }


def is_gemini_available_now() -> tuple[bool, Optional[str]]:
    client, _ = _resolve_active_client()
    if not client:
        return False, "not_configured"
    if _runtime_state["cooldownUntil"] > time.time():
        return False, _runtime_state["status"]
    return True, None


def _parse_json_safe(raw_text: str) -> Any:
    if not raw_text or not isinstance(raw_text, str):
        return None
    cleaned = raw_text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    return json.loads(cleaned)


def validate_quiz_questions(
    questions: Any,
    default_difficulty: str = "medium",
    allowed_types: Optional[list[str]] = None,
) -> list[dict[str, Any]]:
    if not isinstance(questions, list):
        return []
    valid_types = {"mcq", "true_false", "short_answer", "conceptual", "application", "scenario", "delayed_recall"}
    allowed_set = set(allowed_types) if allowed_types else valid_types
    cleaned = []
    seen_prompts: set[str] = set()

    for i, q in enumerate(questions):
        if not isinstance(q, dict):
            continue
        prompt = q.get("prompt")
        if not isinstance(prompt, str) or not prompt.strip():
            continue
        norm_prompt = prompt.strip().lower()
        if norm_prompt in seen_prompts:
            continue

        qtype = q.get("type") if q.get("type") in valid_types else "mcq"
        if qtype not in allowed_set:
            continue

        raw_choices = q.get("choices")
        choices = [str(c) for c in raw_choices if str(c).strip()] if isinstance(raw_choices, list) else []
        if qtype == "true_false":
            choices = ["True", "False"]
        elif qtype in ("short_answer", "application", "scenario", "delayed_recall"):
            if qtype in ("short_answer", "application"):
                choices = []
        elif qtype in ("mcq", "conceptual") and len(choices) < 2:
            if qtype == "conceptual":
                choices = []
            else:
                continue

        correct = str(q.get("correct_answer", "")).strip()
        if not correct:
            continue

        if choices and qtype in ("mcq", "true_false", "conceptual", "scenario", "delayed_recall"):
            if qtype == "true_false":
                correct = "True" if correct.lower().startswith("t") else "False"
            elif correct not in choices:
                choices[0] = correct

        seen_prompts.add(norm_prompt)
        diff = q.get("difficulty") if q.get("difficulty") in ("easy", "medium", "hard") else default_difficulty
        expl = q.get("explanation")
        concept = q.get("concept")
        obj = q.get("learning_objective")
        cleaned.append(
            {
                "id": q.get("id") or f"q_{len(cleaned) + 1}",
                "type": qtype,
                "difficulty": diff,
                "prompt": prompt.strip(),
                "choices": choices,
                "correct_answer": correct,
                "explanation": expl.strip()
                if isinstance(expl, str) and expl.strip()
                else "Review the core definition and trace the example step by step.",
                "concept": concept.strip() if isinstance(concept, str) and concept.strip() else "Core Concept",
                "learning_objective": obj.strip() if isinstance(obj, str) and obj.strip() else "Recall & apply core principles accurately.",
            }
        )
    return cleaned


def generate_text_with_gemini(
    *,
    system_instruction: str,
    prompt: str,
    json_mode: bool = False,
    feature: str = "general",
    user_id: Optional[str] = None,
    max_retries: int = 2,
    timeout_ms: int = 20000,
) -> dict[str, Any]:
    client, provider_tag = _resolve_active_client()
    if not client:
        return {
            "text": None,
            "provider": "local-grounded-fallback",
            "isLiveGemini": False,
            "fallbackReason": "not_configured",
        }

    if _runtime_state["cooldownUntil"] > time.time():
        return {
            "text": None,
            "provider": "local-grounded-fallback",
            "isLiveGemini": False,
            "fallbackReason": _runtime_state["status"],
        }

    clean, _ = sanitize_prompt_input(prompt, 8000)
    last_exc: Optional[Exception] = None

    for attempt in range(max_retries + 1):
        t0 = time.time()
        try:
            cfg_kwargs: dict[str, Any] = {
                "system_instruction": system_instruction,
                "temperature": 0.3 if json_mode else 0.5,
                "http_options": types.HttpOptions(timeout=timeout_ms),
            }
            if json_mode:
                cfg_kwargs["response_mime_type"] = "application/json"

            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=clean,
                config=types.GenerateContentConfig(**cfg_kwargs),
            )
            latency_ms = round((time.time() - t0) * 1000)
            text = (getattr(response, "text", None) or "").strip()
            record_custom_metric("gemini_request_count", 1.0, labels={"provider": provider_tag, "feature": feature})
            if not text:
                _log_token_usage(
                    user_id=user_id,
                    provider=provider_tag,
                    model=GEMINI_MODEL,
                    feature=feature,
                    prompt_chars=len(clean),
                    output_chars=0,
                    latency_ms=latency_ms,
                    status="empty_response",
                )
                return {
                    "text": None,
                    "provider": "local-grounded-fallback",
                    "isLiveGemini": False,
                    "fallbackReason": "empty_response",
                }
            _record_success()
            est_tokens = max(1, (len(clean) + len(text)) // 4)
            record_custom_metric("token_usage_est", float(est_tokens), labels={"provider": provider_tag})
            _log_token_usage(
                user_id=user_id,
                provider=provider_tag,
                model=GEMINI_MODEL,
                feature=feature,
                prompt_chars=len(clean),
                output_chars=len(text),
                latency_ms=latency_ms,
                status="ok",
            )
            emit_structured_log(
                event_name="gemini_generate_ok",
                payload={"feature": feature, "provider": provider_tag},
                latency_ms=latency_ms,
            )
            return {
                "text": text,
                "provider": f"{provider_tag}:{GEMINI_MODEL}",
                "isLiveGemini": True,
                "fallbackReason": None,
            }
        except Exception as exc:
            last_exc = exc
            reason = classify_gemini_error(exc)
            # Do not retry quota or authentication errors
            if reason in ("quota_exceeded", "invalid_api_key") or attempt >= max_retries:
                break
            # Exponential backoff with random jitter
            time.sleep(0.5 * (2**attempt) + random.uniform(0.05, 0.25))

    reason = _record_failure(last_exc or RuntimeError("Gemini call failed"))
    record_custom_metric("gemini_error_count", 1.0, labels={"provider": provider_tag, "reason": reason})
    _log_token_usage(
        user_id=user_id,
        provider=provider_tag,
        model=GEMINI_MODEL,
        feature=feature,
        prompt_chars=len(clean),
        output_chars=0,
        latency_ms=0,
        status=reason,
    )
    emit_structured_log(
        event_name="gemini_generate_fallback",
        payload={"feature": feature, "provider": provider_tag},
        severity="WARNING",
        error_category=reason,
    )
    return {
        "text": None,
        "provider": "local-grounded-fallback",
        "isLiveGemini": False,
        "fallbackReason": reason,
        "error": str(last_exc),
    }


def _build_deterministic_quiz(
    *,
    subject: str,
    chapter: str,
    topic: str,
    difficulty: str,
    count: int,
    question_types: list[str],
    pdf_context: str,
) -> list[dict[str, Any]]:
    types_list = question_types or ["mcq"]
    sentences = []
    if pdf_context:
        sentences = [
            s.strip()
            for s in re.split(r"(?<=[.!?])\s+", pdf_context)
            if 40 < len(s.strip()) < 220
        ]
    chap_label = f" ({chapter})" if chapter else ""

    bank_by_type: dict[str, list[dict[str, Any]]] = {
        "mcq": [
            {
                "type": "mcq",
                "concept": f"{topic} Fundamentals",
                "learning_objective": f"Identify the core mechanism of {topic}.",
                "prompt": (
                    f'Based on your study material ("{sentences[0][:120]}..."), which principle best describes {topic}?'
                    if sentences
                    else f"In {subject}{chap_label}, what is the primary purpose of {topic}?"
                ),
                "choices": [
                    f"Structuring and applying {topic} rules reliably to solve {subject} problems",
                    f"Bypassing core {subject} validation checks",
                    "Replacing persistent state with temporary logs",
                    "Disabling error handling across modules",
                ],
                "correct_answer": f"Structuring and applying {topic} rules reliably to solve {subject} problems",
                "explanation": f"{topic} provides structured abstractions and predictable behavior in {subject}.",
            },
            {
                "type": "mcq",
                "concept": f"{topic} Debugging",
                "learning_objective": f"Diagnose common mistakes in {topic}.",
                "prompt": f"When practicing {topic} at a {difficulty} level, what most commonly causes subtle misunderstandings?",
                "choices": [
                    "Confusing surface examples with underlying state transitions and edge conditions",
                    "Testing small verifiable inputs step by step",
                    "Reviewing spaced-repetition flashcards",
                    "Documenting assumptions before solving",
                ],
                "correct_answer": "Confusing surface examples with underlying state transitions and edge conditions",
                "explanation": "Tracing state transitions and edge conditions prevents surface-level memorization.",
            },
            {
                "type": "mcq",
                "concept": f"{topic} Best Practices",
                "learning_objective": f"Apply best practices to retain {topic}.",
                "prompt": f"Which approach best improves long-term mastery and reliability when applying {topic}?",
                "choices": [
                    "Testing edge cases and verifying expected outputs with active recall",
                    "Skipping verification after the first successful run",
                    "Cramming once without spaced review",
                    "Avoiding worked examples",
                ],
                "correct_answer": "Testing edge cases and verifying expected outputs with active recall",
                "explanation": "Active recall paired with edge-case verification strengthens memory stability.",
            },
            {
                "type": "mcq",
                "concept": f"{topic} Architecture",
                "learning_objective": f"Connect {topic} to broader {subject} principles.",
                "prompt": f"How does {topic} contribute to clean problem-solving in {subject}?",
                "choices": [
                    "It clarifies responsibilities and makes behavior predictable and verifiable",
                    "It eliminates the need for inputs or validation",
                    "It removes all constraints from execution",
                    "It prevents modular reuse",
                ],
                "correct_answer": "It clarifies responsibilities and makes behavior predictable and verifiable",
                "explanation": "Clear mental models make solutions easier to debug, test, and retain.",
            },
        ],
        "true_false": [
            {
                "type": "true_false",
                "concept": f"{topic} Verification",
                "learning_objective": "Evaluate spaced retrieval effectiveness.",
                "prompt": f"True or False: Active recall and spaced practice on {topic} improve long-term retention compared to passive re-reading.",
                "choices": ["True", "False"],
                "correct_answer": "True",
                "explanation": "Spaced retrieval practice strengthens memory consolidation along the forgetting curve.",
            },
            {
                "type": "true_false",
                "concept": f"{topic} Edge Cases",
                "learning_objective": f"Assess boundary conditions in {topic}.",
                "prompt": f"True or False: Testing boundary and edge cases on {topic} is unnecessary once the simplest example works.",
                "choices": ["True", "False"],
                "correct_answer": "False",
                "explanation": "Edge cases expose hidden assumptions and solidify conceptual mastery.",
            },
            {
                "type": "true_false",
                "concept": f"{topic} Core Rule",
                "learning_objective": f"Verify preconditions of {topic}.",
                "prompt": f"True or False: Understanding preconditions, state transitions, and expected outcomes of {topic} is essential in {subject}.",
                "choices": ["True", "False"],
                "correct_answer": "True",
                "explanation": "Explicitly tracking preconditions and outputs prevents common conceptual errors.",
            },
        ],
        "short_answer": [
            {
                "type": "short_answer",
                "concept": f"{topic} Recall",
                "learning_objective": f"Explain {topic} in your own words.",
                "prompt": f"In 1-2 sentences, explain the core mechanism of {topic} in {subject} and when you would use it.",
                "choices": [],
                "correct_answer": f"{topic} organizes core rules in {subject} so solutions are reusable, verifiable, and easy to reason about.",
                "explanation": f"A strong answer defines {topic}, states preconditions, and gives a concrete use case.",
            },
            {
                "type": "short_answer",
                "concept": f"{topic} Pitfalls",
                "learning_objective": f"Identify pitfalls when applying {topic}.",
                "prompt": f"Briefly describe one common mistake learners make with {topic} and how to avoid it.",
                "choices": [],
                "correct_answer": "A common mistake is overlooking edge cases or misreading state changes; verify outputs on small test inputs.",
                "explanation": "Recognizing common pitfalls speeds up debugging and strengthens conceptual clarity.",
            },
        ],
        "conceptual": [
            {
                "type": "conceptual",
                "concept": f"{topic} Intuition",
                "learning_objective": f"Demonstrate deep conceptual understanding of {topic}.",
                "prompt": f"Why does {topic} behave the way it does in {subject}, and what breaks if its key precondition is violated?",
                "choices": [
                    f"Violating the precondition causes unpredictable state or incorrect results in {topic}",
                    "Preconditions have no effect on outcomes",
                    "Results automatically self-correct without validation",
                    "Execution becomes faster without checks",
                ],
                "correct_answer": f"Violating the precondition causes unpredictable state or incorrect results in {topic}",
                "explanation": "Conceptual mastery focuses on *why* rules and preconditions exist, not rote memorization.",
            },
            {
                "type": "conceptual",
                "concept": f"{topic} Contrast",
                "learning_objective": f"Distinguish {topic} from naive alternatives.",
                "prompt": f"What key trade-off distinguishes {topic} from simpler ad-hoc approaches in {subject}?",
                "choices": [
                    f"{topic} trades slight upfront structure for reliability and scalability",
                    "Ad-hoc approaches are always more maintainable",
                    "There is no structural difference",
                    "Structure prevents testing",
                ],
                "correct_answer": f"{topic} trades slight upfront structure for reliability and scalability",
                "explanation": "Understanding trade-offs helps choose the right approach under constraints.",
            },
        ],
        "application": [
            {
                "type": "application",
                "concept": f"{topic} Application",
                "learning_objective": f"Design a practical verification example for {topic}.",
                "prompt": f"Apply {topic} ({difficulty} level): design a minimal self-test example you would trace to verify mastery of {topic}.",
                "choices": [],
                "correct_answer": f"Construct a minimal input for {topic}, trace intermediate state changes before checking output, and test an edge case.",
                "explanation": "Predictive tracing builds robust transferable skill.",
            },
        ],
        "scenario": [
            {
                "type": "scenario",
                "concept": f"{topic} Scenario",
                "learning_objective": f"Resolve a realistic scenario involving {topic}.",
                "prompt": f"Scenario: Your team hits a subtle failure in a {subject} module relying on {topic}. What diagnostic sequence best isolates the root cause?",
                "choices": [
                    f"Reproduce with minimal inputs, inspect {topic} invariants, and verify edge-case state",
                    "Rewrite unrelated modules without reproducing the failure",
                    "Ignore the failure if it only occurs on boundary inputs",
                    "Disable logging and retry randomly",
                ],
                "correct_answer": f"Reproduce with minimal inputs, inspect {topic} invariants, and verify edge-case state",
                "explanation": "Systematic reproduction and invariant inspection resolve scenario failures reliably.",
            },
        ],
        "delayed_recall": [
            {
                "type": "delayed_recall",
                "concept": f"{topic} Long-Term Recall",
                "learning_objective": f"Verify unassisted delayed recall of {topic}.",
                "prompt": f"Memory Check: Without looking at notes, which statement accurately summarizes the key rule of {topic} in {subject}?",
                "choices": [
                    f"{topic} relies on clear invariants, explicit inputs/outputs, and verified edge conditions",
                    f"{topic} only works when no inputs are provided",
                    f"{topic} replaces every concept in {subject}",
                    f"{topic} cannot be tested independently",
                ],
                "correct_answer": f"{topic} relies on clear invariants, explicit inputs/outputs, and verified edge conditions",
                "explanation": "Delayed recall checks test whether core rules remain retrievable after a time gap.",
            },
        ],
    }

    cursors = {k: 0 for k in bank_by_type}
    out = []
    for i in range(count):
        qtype = types_list[i % len(types_list)]
        pool = bank_by_type.get(qtype, bank_by_type["mcq"])
        idx = cursors[qtype]
        item = dict(pool[idx % len(pool)])
        if idx >= len(pool):
            item["prompt"] = f"[Check #{idx + 1}] {item['prompt']}"
        cursors[qtype] += 1
        item["id"] = f"q_{i + 1}"
        item["difficulty"] = difficulty
        out.append(item)
    return out


def generate_quiz(
    *,
    subject: str,
    chapter: str,
    topic: str,
    difficulty: str = "medium",
    question_count: int = 5,
    question_types: Optional[list[str]] = None,
    pdf_context: str = "",
    assessment_purpose: str = "practice",
    user_id: Optional[str] = None,
) -> dict[str, Any]:
    count = max(1, min(15, int(question_count or 5)))
    allowed = question_types if question_types else ["mcq"]
    types_str = ", ".join(allowed)
    quoted_types = ", ".join(f'"{t}"' for t in allowed)

    system_instruction = (
        "You are an expert educational assessment designer for EduBridge AI.\n"
        'Return ONLY valid JSON: an object {"questions": [...]} where each question has:\n'
        '- "id": string\n'
        f'- "type": MUST be strictly one of [{quoted_types}]\n'
        f'- "difficulty": "{difficulty}"\n'
        '- "concept": short sub-concept name\n'
        '- "learning_objective": concise skill/concept objective tested\n'
        '- "prompt": clear, non-duplicate question text\n'
        '- "choices": array of 4 strings for mcq/conceptual/scenario/delayed_recall, ["True", "False"] for true_false, or [] for short_answer/application\n'
        '- "correct_answer": exact matching string when choices exist, or concise canonical answer for short_answer/application\n'
        '- "explanation": concise 1-2 sentence explanation of why the answer is right'
    )

    prompt = (
        f"Generate {count} distinct {difficulty}-difficulty questions for purpose '{assessment_purpose}':\n"
        f"Subject: {subject}\n"
        f"Chapter: {chapter or 'General'}\n"
        f"Topic: {topic}\n"
        f"STRICT RULE: ONLY generate questions with type in [{types_str}]. Do NOT repeat questions.\n"
        + (f"\nBase the questions strictly on this study material:\n{pdf_context[:6000]}" if pdf_context else "")
    )

    res = generate_text_with_gemini(
        system_instruction=system_instruction,
        prompt=prompt,
        json_mode=True,
        feature=f"quiz_{assessment_purpose}",
        user_id=user_id,
    )
    fallback_reason = res.get("fallbackReason")

    if res.get("text"):
        try:
            parsed = _parse_json_safe(res["text"])
            raw_list = parsed.get("questions", parsed) if isinstance(parsed, dict) else parsed
            validated = validate_quiz_questions(raw_list, difficulty, allowed)
            if validated:
                return {
                    "questions": validated[:count],
                    "aiProvider": res["provider"],
                    "isLiveGemini": True,
                    "fallbackReason": None,
                }
            fallback_reason = "validation_failed"
        except Exception as exc:
            fallback_reason = "parse_error"
            print(f"Gemini JSON quiz parse failed, falling back: {exc}")

    fallback = _build_deterministic_quiz(
        subject=subject,
        chapter=chapter,
        topic=topic,
        difficulty=difficulty,
        count=count,
        question_types=allowed,
        pdf_context=pdf_context,
    )
    return {
        "questions": validate_quiz_questions(fallback, difficulty, allowed),
        "aiProvider": "local-pdf-grounded-fallback" if pdf_context else "local-curriculum-fallback",
        "isLiveGemini": False,
        "fallbackReason": fallback_reason or "not_configured",
    }


def generate_personalized_revision_advice(
    *,
    topic_title: str,
    subject_name: str,
    retention_pct: float,
    risk_category: str,
    days_since: float,
    difficulty: str,
    notes: str = "",
    user_id: Optional[str] = None,
) -> dict[str, Any]:
    fallback = (
        f"Spend 15m doing unassisted active recall on {topic_title} ({subject_name}), "
        f"then test 2 edge-case questions to raise estimated retention from {round(retention_pct)}% above 75%."
    )
    res = generate_text_with_gemini(
        system_instruction=(
            "You are EduBridge AI's spaced-repetition coach. Give ONE specific, actionable 1-2 sentence study tactic "
            "tailored to the topic, difficulty, forgetting risk, and learner notes."
        ),
        prompt=(
            f"Topic: {topic_title} ({subject_name}) | Difficulty: {difficulty} | "
            f"Estimated Retention: {retention_pct}% ({risk_category}) | Days Since Study: {days_since:.1f} | "
            f"Learner Notes: {notes[:300] or 'None'}."
        ),
        feature="revision_advice",
        user_id=user_id,
    )
    if res.get("text"):
        return {"advice": res["text"].strip(), "aiProvider": res["provider"], "isLiveGemini": True}
    return {"advice": fallback, "aiProvider": "local-spaced-coach", "isLiveGemini": False}


def generate_learning_gap_roadmap(
    *,
    weak_topics: list[dict[str, Any]],
    user_id: Optional[str] = None,
) -> dict[str, Any]:
    if not weak_topics:
        return {
            "roadmap": "All tracked topics are currently above risk thresholds. Continue periodic delayed-recall checks.",
            "aiProvider": "local-gap-analyzer",
            "isLiveGemini": False,
        }
    fallback = (
        f"Priority 1: Revisit '{weak_topics[0]['topic_title']}' ({weak_topics[0]['retention_pct']}% est. retention) "
        "with a 20m active-recall review + targeted quiz before moving to advanced chapters."
    )
    summary = "; ".join(
        f"{w['topic_title']} ({w['subject_name']}, ret={w['retention_pct']}%, tier={w['gap_tier']})"
        for w in weak_topics[:5]
    )
    res = generate_text_with_gemini(
        system_instruction="Create a concise 3-step personalized improvement roadmap (bullet points) for the student's weak/at-risk topics.",
        prompt=f"Weak & Critical Topics: {summary}",
        feature="learning_gap_roadmap",
        user_id=user_id,
    )
    if res.get("text"):
        return {"roadmap": res["text"].strip(), "aiProvider": res["provider"], "isLiveGemini": True}
    return {"roadmap": fallback, "aiProvider": "local-gap-analyzer", "isLiveGemini": False}


def generate_flashcards_from_content(
    *,
    title: str,
    summary: str,
    key_concepts: Optional[list[str]] = None,
    chunks: Optional[list[dict[str, Any]]] = None,
) -> dict[str, Any]:
    key_concepts = key_concepts or []
    chunks = chunks or []
    if chunks:
        sample = "\n".join(f"[Page {c.get('page_number', 1)}] {c.get('content', '')}" for c in chunks[:8])
        res = generate_text_with_gemini(
            system_instruction=(
                "Generate 6 concise study flashcards from the provided PDF excerpts. "
                'Return ONLY JSON: {"flashcards": [{"front": "...", "back": "...", "difficulty": "easy|medium|hard"}]}'
            ),
            prompt=f"Document: {title}\nKey concepts: {', '.join(key_concepts)}\n\nExcerpts:\n{sample}",
            json_mode=True,
            feature="flashcards",
        )
        if res.get("text"):
            try:
                parsed = _parse_json_safe(res["text"])
                raw_cards = parsed.get("flashcards") if isinstance(parsed, dict) else None
                if isinstance(raw_cards, list) and raw_cards:
                    return {
                        "flashcards": [
                            {
                                "front": str(f.get("front", "")).strip(),
                                "back": str(f.get("back", "")).strip(),
                                "difficulty": f.get("difficulty") if f.get("difficulty") in ("easy", "medium", "hard") else "medium",
                            }
                            for f in raw_cards[:8]
                        ],
                        "aiProvider": res["provider"],
                        "isLiveGemini": True,
                    }
            except Exception as exc:
                print(f"Gemini flashcard parse failed: {exc}")

    cards = []
    limit = min(6, max(len(key_concepts), len(chunks)))
    for i in range(limit):
        concept = key_concepts[i] if i < len(key_concepts) else f"Key Idea {i + 1} ({title})"
        chunk = chunks[i % len(chunks)] if chunks else None
        snippet = chunk.get("content", "")[:260] if chunk else (summary or "")[:260]
        page_note = f" (Page {chunk.get('page_number', 1)})" if chunk else ""
        cards.append(
            {
                "front": f'Explain "{concept}" from {title}{page_note}.',
                "back": snippet,
                "difficulty": "easy" if i < 2 else ("medium" if i < 4 else "hard"),
            }
        )
    return {
        "flashcards": cards,
        "aiProvider": "local-extractive-fallback",
        "isLiveGemini": False,
    }


def analyze_all_concepts(
    *,
    title: str,
    chunks: Optional[list[dict[str, Any]]] = None,
    fallback_concepts: Optional[list[dict[str, Any]]] = None,
) -> dict[str, Any]:
    chunks = chunks or []
    fallback_concepts = fallback_concepts or []
    if chunks:
        sample = "\n\n".join(
            f"[Page {c.get('page_number', 1)}] {c.get('content', '')}" for c in chunks[:12]
        )[:9000]
        res = generate_text_with_gemini(
            system_instruction=(
                "Analyze ALL key concepts present in the study document. Return ONLY valid JSON:\n"
                '{"concepts": [{"name": "...", "explanation": "2-3 sentence clear explanation grounded in the document", '
                '"page": 1, "importance": "Core|Supporting|Advanced", "exam_tip": "one concise takeaway or practice tip"}]}\n'
                "Extract 5 to 12 distinct concepts covering the full material."
            ),
            prompt=f"Document: {title}\n\nContent:\n{sample}",
            json_mode=True,
            feature="concept_analysis",
        )
        if res.get("text"):
            try:
                parsed = _parse_json_safe(res["text"])
                raw_concepts = parsed.get("concepts") if isinstance(parsed, dict) else None
                if isinstance(raw_concepts, list) and raw_concepts:
                    return {
                        "concepts": [
                            {
                                "name": str(c.get("name") or "Concept").strip(),
                                "explanation": str(c.get("explanation") or "").strip(),
                                "page": int(c.get("page") or 1),
                                "importance": c.get("importance") if c.get("importance") in ("Core", "Supporting", "Advanced") else "Core",
                                "exam_tip": str(c.get("exam_tip") or "").strip(),
                            }
                            for c in raw_concepts[:12]
                        ],
                        "aiProvider": res["provider"],
                        "isLiveGemini": True,
                        "fallbackReason": None,
                    }
            except Exception as exc:
                print(f"Gemini concept analysis parse failed: {exc}")

    _, reason = is_gemini_available_now()
    return {
        "concepts": fallback_concepts,
        "aiProvider": "local-tfidf-concept-extractor",
        "isLiveGemini": False,
        "fallbackReason": reason or "fallback",
    }


def generate_weekly_insight_with_gemini(
    *,
    total_study_minutes: int,
    sessions_count: int,
    completed_revisions: int,
    pending_revisions: int,
    avg_quiz_score: int,
    weak_topics: list[dict[str, Any]],
) -> dict[str, Any]:
    if weak_topics:
        fallback_text = (
            f"You studied {total_study_minutes} minutes across {sessions_count} sessions with "
            f"{completed_revisions} completed revisions. Priority focus: "
            f'"{weak_topics[0]["title"]}" ({weak_topics[0]["retentionPct"]}% estimated retention).'
        )
    else:
        fallback_text = (
            f"Great momentum! You logged {total_study_minutes} minutes across {sessions_count} sessions "
            f"with {completed_revisions} completed revisions and zero critical forgetting risks."
        )

    weak_str = ", ".join(f"{w['title']} ({w['retentionPct']}%)" for w in weak_topics[:3]) or "None"
    res = generate_text_with_gemini(
        system_instruction=(
            "You are EduBridge AI's study coach. Write a concise, encouraging 2-sentence weekly progress "
            "insight grounded strictly in the numbers provided. Do not invent metrics."
        ),
        prompt=(
            f"Study Minutes: {total_study_minutes}, Sessions: {sessions_count}, "
            f"Completed Revisions: {completed_revisions}, Pending Revisions: {pending_revisions}, "
            f"Avg Quiz Score: {avg_quiz_score}%, Weak Topics: {weak_str}."
        ),
        feature="weekly_insight",
    )

    if res.get("text"):
        return {
            "summaryText": res["text"].strip(),
            "aiProvider": res["provider"],
            "isLiveGemini": True,
            "fallbackReason": None,
        }
    return {
        "summaryText": fallback_text,
        "aiProvider": "local-analytics-summary",
        "isLiveGemini": False,
        "fallbackReason": res.get("fallbackReason"),
    }


def _deterministic_short_answer_rubric(
    *,
    canonical_answer: str,
    student_answer: str,
    concept: str = "",
) -> dict[str, Any]:
    student_clean = (student_answer or "").strip()
    canonical_clean = (canonical_answer or "").strip()
    if not student_clean:
        return {
            "score": 0,
            "max_score": 10,
            "correctness": "incorrect",
            "concepts_covered": [],
            "missing_concepts": [concept or "core answer"],
            "feedback": "No answer was submitted.",
            "improvement_suggestion": "Write a concise explanation covering the main mechanism and an example.",
            "confidence": 1.0,
            "grading_method": "deterministic_rubric_fallback",
            "is_automated_estimate": True,
        }

    stopwords = {
        "this", "that", "with", "from", "they", "have", "what", "when", "where", "which",
        "your", "about", "there", "their", "would", "could", "should", "into", "only",
        "very", "much", "more", "most", "such", "also", "then", "than", "been", "being",
    }
    c_tokens = list(dict.fromkeys(w for w in re.split(r"\W+", canonical_clean.lower()) if len(w) > 3 and w not in stopwords))
    s_tokens_list = [w for w in re.split(r"\W+", student_clean.lower()) if len(w) > 2]
    unique_ratio = (len(set(s_tokens_list)) / len(s_tokens_list)) if s_tokens_list else 0.0

    # Reject obvious keyword-stuffing / copy-spam (low lexical diversity)
    if len(s_tokens_list) >= 8 and unique_ratio < 0.35:
        return {
            "score": 1,
            "max_score": 10,
            "correctness": "incorrect",
            "concepts_covered": [],
            "missing_concepts": c_tokens[:4] or [concept or "coherent explanation"],
            "feedback": "Answer repeats isolated words instead of explaining the concept clearly.",
            "improvement_suggestion": "Write complete sentences explaining cause, effect, and boundary conditions.",
            "confidence": 0.72,
            "grading_method": "deterministic_rubric_fallback",
            "is_automated_estimate": True,
        }

    s_lower = student_clean.lower()
    covered = [tok for tok in c_tokens if tok in s_lower]
    missing = [tok for tok in c_tokens if tok not in s_lower]

    if not c_tokens:
        score = 8 if len(s_tokens_list) >= 5 else 4
    else:
        ratio = len(covered) / len(c_tokens)
        length_bonus = 1 if len(s_tokens_list) >= 6 else 0
        score = min(10, round(ratio * 9.0) + (length_bonus if ratio >= 0.4 else 0))

    if score >= 7:
        correctness = "correct"
    elif score >= 4:
        correctness = "partially_correct"
    else:
        correctness = "incorrect"

    return {
        "score": int(score),
        "max_score": 10,
        "correctness": correctness,
        "concepts_covered": covered[:5],
        "missing_concepts": missing[:5],
        "feedback": (
            f"Deterministic rubric matched {len(covered)}/{max(1, len(c_tokens))} key concept terms."
            if c_tokens
            else "Evaluated with local length and coherence rubric."
        ),
        "improvement_suggestion": (
            f"Elaborate on: {', '.join(missing[:3])}."
            if missing
            else "Consider adding a concrete edge case or example to strengthen mastery."
        ),
        "confidence": 0.65,
        "grading_method": "deterministic_rubric_fallback",
        "is_automated_estimate": True,
    }


def grade_short_answer_semantic(
    *,
    topic: str,
    question_prompt: str,
    canonical_answer: str,
    student_answer: str,
    concept: str = "",
    allow_ai: bool = True,
    user_id: Optional[str] = None,
) -> dict[str, Any]:
    """
    Grades short-answer and application responses semantically via Gemini when consented & available,
    with strict JSON validation and a deterministic rubric fallback.
    """
    fallback = _deterministic_short_answer_rubric(
        canonical_answer=canonical_answer,
        student_answer=student_answer,
        concept=concept,
    )
    if not allow_ai or not (student_answer or "").strip():
        return fallback

    system_instruction = (
        "You are a fair educational assessment grader for EduBridge AI. "
        "Grade the student's response by meaning and conceptual accuracy against the marking criteria, "
        "do NOT reward irrelevant keyword stuffing, and return ONLY valid JSON with exact keys:\n"
        '{"score": 0, "max_score": 10, "correctness": "correct|partially_correct|incorrect", '
        '"concepts_covered": [], "missing_concepts": [], "feedback": "", "improvement_suggestion": "", "confidence": 0.0}'
    )
    prompt = (
        f"Topic: {topic}\nConcept: {concept or topic}\n"
        f"Question: {question_prompt}\n"
        f"Reference Answer / Marking Criteria: {canonical_answer}\n"
        f"Student Answer: {student_answer[:1200]}"
    )

    res = generate_text_with_gemini(
        system_instruction=system_instruction,
        prompt=prompt,
        json_mode=True,
        feature="short_answer_semantic_grading",
        user_id=user_id,
    )
    if res.get("text"):
        try:
            parsed = _parse_json_safe(res["text"])
            if isinstance(parsed, dict) and "score" in parsed:
                score_val = max(0, min(10, int(round(float(parsed.get("score", 0))))))
                corr = str(parsed.get("correctness") or "").lower().strip()
                if corr not in ("correct", "partially_correct", "incorrect"):
                    corr = "correct" if score_val >= 7 else ("partially_correct" if score_val >= 4 else "incorrect")
                conf_val = max(0.0, min(1.0, float(parsed.get("confidence", 0.75) or 0.75)))
                covered = [str(x).strip() for x in (parsed.get("concepts_covered") or []) if str(x).strip()][:8]
                missing = [str(x).strip() for x in (parsed.get("missing_concepts") or []) if str(x).strip()][:8]
                return {
                    "score": score_val,
                    "max_score": 10,
                    "correctness": corr,
                    "concepts_covered": covered,
                    "missing_concepts": missing,
                    "feedback": str(parsed.get("feedback") or "").strip()[:500] or fallback["feedback"],
                    "improvement_suggestion": str(parsed.get("improvement_suggestion") or "").strip()[:400]
                    or fallback["improvement_suggestion"],
                    "confidence": round(conf_val, 2),
                    "grading_method": "gemini_semantic",
                    "is_automated_estimate": True,
                }
        except Exception as exc:
            print(f"Semantic grading parse fallback: {exc}")

    return fallback
