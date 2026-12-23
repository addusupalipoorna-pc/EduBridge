from __future__ import annotations

import json
import logging
import os
import threading
import time
from datetime import datetime, timezone
from typing import Any, Optional

from .gcp_service import _classify_gcp_exception, get_gcp_config

_LOG_SENSITIVE_FRAGMENTS = (
    "key",
    "secret",
    "token",
    "password",
    "authorization",
    "cookie",
    "note",
    "answer",
    "prompt",
    "credential",
)

_TELEMETRY_LOCK = threading.Lock()
_TELEMETRY_COUNTERS: dict[str, Any] = {
    "api_request_count": 0,
    "api_error_count": 0,
    "gemini_request_count": 0,
    "gemini_error_count": 0,
    "db_failure_count": 0,
    "ml_prediction_count": 0,
    "token_usage_est": 0,
    "last_cloud_metric_write": None,
    "last_cloud_metric_status": "NOT TESTED",
    "last_cloud_log_status": "NOT TESTED",
}

_logger = logging.getLogger("edubridge.cloud")
if not _logger.handlers:
    _handler = logging.StreamHandler()
    _logger.addHandler(_handler)
    _logger.setLevel(logging.INFO)


def _sanitize_payload(payload: dict[str, Any]) -> dict[str, Any]:
    clean: dict[str, Any] = {}
    for k, v in (payload or {}).items():
        kl = str(k).lower()
        if any(frag in kl for frag in _LOG_SENSITIVE_FRAGMENTS):
            clean[k] = "[REDACTED]"
        elif isinstance(v, dict):
            clean[k] = _sanitize_payload(v)
        elif isinstance(v, (int, float, bool)) or v is None:
            clean[k] = v
        else:
            clean[k] = str(v)[:200]
    return clean


def emit_structured_log(
    *,
    event_name: str,
    payload: Optional[dict[str, Any]] = None,
    severity: str = "INFO",
    correlation_id: Optional[str] = None,
    error_category: Optional[str] = None,
    latency_ms: Optional[float] = None,
) -> dict[str, Any]:
    cfg = get_gcp_config()
    safe_fields = _sanitize_payload(payload or {})
    record = {
        "ts": datetime.now(timezone.utc).isoformat(),
        "service": "edubridge-flask-backend",
        "version": os.getenv("SERVICE_VERSION", "2.2.0"),
        "severity": severity.upper(),
        "event": event_name,
        "correlation_id": correlation_id or "-",
        **({"error_category": error_category} if error_category else {}),
        **({"latency_ms": round(float(latency_ms), 2)} if latency_ms is not None else {}),
        **safe_fields,
    }

    if os.getenv("STRUCTURED_LOGS", "false").lower() in ("1", "true", "yes"):
        _logger.info(json.dumps(record))

    if not cfg["cloudLoggingEnabled"] or not cfg["projectId"]:
        status = "CONFIGURATION MISSING" if cfg["cloudLoggingRequested"] and not cfg["projectConfigured"] else (
            "NOT CONNECTED" if cfg["cloudLoggingRequested"] else "NOT TESTED"
        )
        with _TELEMETRY_LOCK:
            _TELEMETRY_COUNTERS["last_cloud_log_status"] = status
        return {"loggedToCloud": False, "status": status}

    try:
        from google.cloud import logging as cloud_logging

        client = cloud_logging.Client(project=cfg["projectId"])
        logger = client.logger("edubridge-ai-backend")
        logger.log_struct(record, severity=severity.upper())
        with _TELEMETRY_LOCK:
            _TELEMETRY_COUNTERS["last_cloud_log_status"] = "CONNECTED"
        return {"loggedToCloud": True, "status": "CONNECTED"}
    except Exception as exc:
        st = _classify_gcp_exception(exc)
        with _TELEMETRY_LOCK:
            _TELEMETRY_COUNTERS["last_cloud_log_status"] = st
        return {"loggedToCloud": False, "status": st}


def record_custom_metric(
    metric_name: str,
    value: float = 1.0,
    *,
    labels: Optional[dict[str, Any]] = None,
    push_to_gcp: bool = False,
) -> dict[str, Any]:
    with _TELEMETRY_LOCK:
        if metric_name in _TELEMETRY_COUNTERS and isinstance(_TELEMETRY_COUNTERS[metric_name], (int, float)):
            _TELEMETRY_COUNTERS[metric_name] += value

    cfg = get_gcp_config()
    if not push_to_gcp or not cfg["cloudMonitoringEnabled"] or not cfg["projectId"]:
        status = "NOT CONNECTED" if cfg["cloudMonitoringRequested"] and not cfg["connected"] else (
            "CONFIGURATION MISSING" if not cfg["projectConfigured"] and cfg["cloudMonitoringRequested"] else _TELEMETRY_COUNTERS["last_cloud_metric_status"]
        )
        return {"written": False, "status": status}

    try:
        from google.cloud import monitoring_v3

        client = monitoring_v3.MetricServiceClient()
        project_name = f"projects/{cfg['projectId']}"
        series = monitoring_v3.TimeSeries()
        series.metric.type = f"custom.googleapis.com/edubridge/{metric_name}"
        if labels:
            for k, v in _sanitize_payload(labels).items():
                series.metric.labels[str(k)] = str(v)[:64]

        series.resource.type = "global"
        series.resource.labels["project_id"] = cfg["projectId"]

        now = time.time()
        seconds = int(now)
        nanos = int((now - seconds) * 10**9)
        interval = monitoring_v3.TimeInterval(end_time={"seconds": seconds, "nanos": nanos})
        point = monitoring_v3.Point(interval=interval, value={"double_value": float(value)})
        series.points = [point]

        client.create_time_series(name=project_name, time_series=[series])
        with _TELEMETRY_LOCK:
            _TELEMETRY_COUNTERS["last_cloud_metric_write"] = datetime.now(timezone.utc).isoformat()
            _TELEMETRY_COUNTERS["last_cloud_metric_status"] = "CONNECTED"
        return {"written": True, "status": "CONNECTED", "metric": series.metric.type}
    except Exception as exc:
        st = _classify_gcp_exception(exc)
        with _TELEMETRY_LOCK:
            _TELEMETRY_COUNTERS["last_cloud_metric_status"] = st
        return {"written": False, "status": st, "reason": str(exc)[:160]}


def get_observability_snapshot() -> dict[str, Any]:
    cfg = get_gcp_config()
    with _TELEMETRY_LOCK:
        snap = dict(_TELEMETRY_COUNTERS)

    log_status = (
        snap["last_cloud_log_status"]
        if snap["last_cloud_log_status"] != "NOT TESTED"
        else ("NOT CONNECTED" if not cfg["cloudLoggingEnabled"] else "NOT TESTED")
    )
    mon_status = (
        snap["last_cloud_metric_status"]
        if snap["last_cloud_metric_status"] != "NOT TESTED"
        else ("NOT CONNECTED" if not cfg["cloudMonitoringEnabled"] else "NOT TESTED")
    )
    return {
        "counters": {k: v for k, v in snap.items() if k not in ("last_cloud_metric_status", "last_cloud_log_status")},
        "cloudLoggingStatus": log_status,
        "cloudMonitoringStatus": mon_status,
    }
