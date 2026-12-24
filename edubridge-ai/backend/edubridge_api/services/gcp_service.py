from __future__ import annotations

import os
import threading
import time
from datetime import timedelta
from typing import Any, Optional

_SECRET_CACHE_LOCK = threading.Lock()
_SECRET_CACHE: dict[str, tuple[str, float]] = {}
_SECRET_CACHE_TTL_SECONDS = 300.0
_ADC_CACHE: dict[str, Any] = {"key": None, "ok": False, "err": None, "status": "NOT CONNECTED", "expires": 0.0}


def _env_bool(*keys: str, default: bool = False) -> bool:
    for key in keys:
        val = os.getenv(key)
        if val is not None:
            return val.strip().lower() in ("1", "true", "yes", "on")
    return default


def _classify_gcp_exception(exc: Exception) -> str:
    msg = str(exc or "").lower()
    if any(k in msg for k in ("permission", "403", "forbidden", "denied", "unauthorized")):
        return "PERMISSION DENIED"
    if any(k in msg for k in ("could not automatically determine credentials", "default credentials", "credentials")):
        return "NOT CONNECTED"
    if any(k in msg for k in ("not found", "404")):
        return "CONFIGURATION MISSING"
    return "SERVICE UNAVAILABLE"


def clear_secret_cache() -> None:
    with _SECRET_CACHE_LOCK:
        _SECRET_CACHE.clear()


def get_gcp_config() -> dict[str, Any]:
    project_id = (os.getenv("GOOGLE_CLOUD_PROJECT") or os.getenv("GCP_PROJECT_ID") or "").strip()
    location = (os.getenv("GOOGLE_CLOUD_LOCATION") or os.getenv("VERTEX_AI_LOCATION") or "us-central1").strip()
    bucket_name = (os.getenv("GCS_BUCKET_NAME") or "").strip()
    creds_path = (os.getenv("GOOGLE_APPLICATION_CREDENTIALS") or "").strip()
    ai_provider_env = (os.getenv("AI_PROVIDER") or "").strip().upper()
    use_vertex = _env_bool("USE_VERTEX_AI", default=(ai_provider_env == "VERTEX_AI"))
    use_secret_mgr = _env_bool("GOOGLE_SECRET_MANAGER_ENABLED", "USE_GCP_SECRET_MANAGER", default=False)
    use_cloud_logging = _env_bool("GOOGLE_CLOUD_LOGGING_ENABLED", "USE_GCP_CLOUD_LOGGING", default=False)
    use_cloud_monitoring = _env_bool("GOOGLE_CLOUD_MONITORING_ENABLED", "USE_GCP_CLOUD_MONITORING", default=False)
    cloud_sql_conn = (os.getenv("CLOUD_SQL_CONNECTION_NAME") or "").strip()
    database_url = (os.getenv("DATABASE_URL") or "").strip()
    cloud_mode = _env_bool("CLOUD_MODE", default=False)

    adc_ok = False
    adc_error: Optional[str] = None
    adc_status = "CONFIGURATION MISSING" if not project_id else "NOT CONNECTED"
    if project_id:
        import google.auth
        from pathlib import Path

        gcloud_adc = Path.home() / ("AppData/Roaming/gcloud/application_default_credentials.json" if os.name == "nt" else ".config/gcloud/application_default_credentials.json")
        has_local_creds = bool((creds_path and os.path.exists(creds_path)) or gcloud_adc.exists())
        in_cloud_runtime = bool(cloud_mode or os.getenv("K_SERVICE") or os.getenv("CLOUD_RUN_JOB") or os.getenv("GAE_ENV"))
        is_mocked = "mock" in getattr(google.auth.default, "__module__", "")

        if has_local_creds or in_cloud_runtime or is_mocked:
            cache_key = f"{project_id}:{creds_path}:{cloud_mode}"
            now = time.time()
            use_cache = (not os.getenv("PYTEST_CURRENT_TEST")) and (not is_mocked)
            if use_cache and _ADC_CACHE["key"] == cache_key and _ADC_CACHE["expires"] > now:
                adc_ok = _ADC_CACHE["ok"]
                adc_error = _ADC_CACHE["err"]
                adc_status = _ADC_CACHE["status"]
            else:
                try:
                    creds, detected_project = google.auth.default()
                    adc_ok = creds is not None and bool(project_id or detected_project)
                    adc_status = "CONNECTED" if adc_ok else "NOT CONNECTED"
                except Exception as exc:
                    adc_error = str(exc)[:180]
                    adc_status = _classify_gcp_exception(exc)
                if use_cache:
                    _ADC_CACHE.update({"key": cache_key, "ok": adc_ok, "err": adc_error, "status": adc_status, "expires": now + 60.0})
        else:
            adc_error = "Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS or gcloud ADC) not found locally."
            adc_status = "NOT CONNECTED"

    connected = bool(project_id and adc_ok)
    return {
        "gcpStatus": "CONNECTED" if connected else ("CONFIGURATION MISSING" if not project_id and (cloud_mode or use_vertex) else "NOT CONNECTED"),
        "adcStatus": adc_status,
        "connected": connected,
        "cloudMode": cloud_mode,
        "projectConfigured": bool(project_id),
        "projectId": project_id or None,
        "location": location,
        "vertexAiLocation": location,
        "vertexAiEnabled": bool(use_vertex and connected),
        "vertexAiRequested": use_vertex,
        "bucketName": bucket_name or None,
        "credentialsFileSet": bool(creds_path and os.path.exists(creds_path)),
        "secretManagerRequested": use_secret_mgr,
        "secretManagerEnabled": bool(use_secret_mgr and connected),
        "cloudLoggingRequested": use_cloud_logging,
        "cloudLoggingEnabled": bool(use_cloud_logging and connected),
        "cloudMonitoringRequested": use_cloud_monitoring,
        "cloudMonitoringEnabled": bool(use_cloud_monitoring and connected),
        "cloudSqlConfigured": bool(cloud_sql_conn or (database_url and "postgres" in database_url.lower())),
        "cloudSqlConnectionName": cloud_sql_conn or None,
        "adcError": adc_error if not connected else None,
        "mode": "cloud" if connected else "local",
    }


def validate_cloud_config() -> dict[str, Any]:
    cfg = get_gcp_config()
    issues: list[str] = []
    warnings: list[str] = []

    if cfg["cloudMode"] and not cfg["projectConfigured"]:
        issues.append("CLOUD_MODE is enabled but GOOGLE_CLOUD_PROJECT is not set.")
    if cfg["vertexAiRequested"] and not cfg["connected"]:
        warnings.append("Vertex AI requested (USE_VERTEX_AI/AI_PROVIDER=VERTEX_AI) but GCP ADC is not connected.")
    if cfg["secretManagerRequested"] and not cfg["connected"]:
        warnings.append("Secret Manager requested but GCP project/ADC is unavailable; falling back to local environment variables.")
    if cfg["cloudMonitoringRequested"] and not cfg["connected"]:
        warnings.append("Cloud Monitoring requested but GCP ADC is not connected; keeping in-memory telemetry only.")
    creds_env = (os.getenv("GOOGLE_APPLICATION_CREDENTIALS") or "").strip()
    if creds_env and not os.path.exists(creds_env):
        issues.append("GOOGLE_APPLICATION_CREDENTIALS points to a non-existent file path.")

    return {
        "valid": len(issues) == 0,
        "issues": issues,
        "warnings": warnings,
        "gcp": cfg,
    }


def fetch_secret_from_gcp(
    secret_id: str,
    version_id: str = "latest",
    *,
    force_refresh: bool = False,
) -> Optional[str]:
    cfg = get_gcp_config()
    if not cfg["secretManagerEnabled"] or not cfg["projectId"]:
        return None

    cache_key = f"{cfg['projectId']}:{secret_id}:{version_id}"
    now = time.time()
    if not force_refresh:
        with _SECRET_CACHE_LOCK:
            hit = _SECRET_CACHE.get(cache_key)
            if hit and hit[1] > now:
                return hit[0]

    try:
        from google.cloud import secretmanager

        client = secretmanager.SecretManagerServiceClient()
        name = f"projects/{cfg['projectId']}/secrets/{secret_id}/versions/{version_id}"
        response = client.access_secret_version(request={"name": name})
        secret_val = response.payload.data.decode("utf-8").strip()
        if secret_val:
            with _SECRET_CACHE_LOCK:
                _SECRET_CACHE[cache_key] = (secret_val, now + _SECRET_CACHE_TTL_SECONDS)
        return secret_val or None
    except Exception as exc:
        print(f"GCP Secret Manager lookup unavailable for '{secret_id}': {_classify_gcp_exception(exc)}")
        return None


def get_runtime_secret(env_key: str, gcp_secret_id: Optional[str] = None, default: str = "") -> str:
    """
    Reads secret from local environment first in dev mode, or resolves via Secret Manager
    when GOOGLE_SECRET_MANAGER_ENABLED=true and ADC is connected. Never logs secret values.
    """
    env_val = (os.getenv(env_key) or "").strip()
    if env_val:
        return env_val
    if gcp_secret_id:
        sm_val = fetch_secret_from_gcp(gcp_secret_id)
        if sm_val:
            return sm_val
    return default


def upload_bytes_to_gcs(
    data: bytes,
    object_name: str,
    *,
    content_type: str = "application/octet-stream",
    metadata: Optional[dict[str, str]] = None,
) -> dict[str, Any]:
    cfg = get_gcp_config()
    if not cfg["bucketName"]:
        return {"uploaded": False, "status": "CONFIGURATION MISSING", "reason": "GCS_BUCKET_NAME is not configured."}
    if not cfg["connected"]:
        return {"uploaded": False, "status": cfg["adcStatus"], "reason": "GCP credentials unavailable for Cloud Storage upload."}
    try:
        from google.cloud import storage

        client = storage.Client(project=cfg["projectId"])
        bucket = client.bucket(cfg["bucketName"])
        blob = bucket.blob(object_name)
        if metadata:
            # Store non-sensitive operational metadata only
            blob.metadata = {k: str(v)[:120] for k, v in metadata.items() if k not in ("email", "token", "secret")}
        blob.upload_from_string(data, content_type=content_type)
        return {
            "uploaded": True,
            "status": "CONNECTED",
            "bucket": cfg["bucketName"],
            "objectName": object_name,
            "uri": f"gs://{cfg['bucketName']}/{object_name}",
        }
    except Exception as exc:
        return {"uploaded": False, "status": _classify_gcp_exception(exc), "reason": str(exc)[:180]}


def upload_artifact_to_gcs(local_path: str, destination_blob_name: str) -> dict[str, Any]:
    try:
        with open(local_path, "rb") as fh:
            data = fh.read()
        return upload_bytes_to_gcs(data, destination_blob_name)
    except Exception as exc:
        return {"uploaded": False, "status": "SERVICE UNAVAILABLE", "reason": str(exc)[:180]}


def download_bytes_from_gcs(object_name: str) -> tuple[Optional[bytes], str]:
    cfg = get_gcp_config()
    if not cfg["bucketName"] or not cfg["connected"]:
        return None, "NOT CONNECTED" if cfg["bucketName"] else "CONFIGURATION MISSING"
    try:
        from google.cloud import storage

        client = storage.Client(project=cfg["projectId"])
        bucket = client.bucket(cfg["bucketName"])
        blob = bucket.blob(object_name)
        return blob.download_as_bytes(), "CONNECTED"
    except Exception as exc:
        return None, _classify_gcp_exception(exc)


def generate_gcs_signed_url(object_name: str, expiration_minutes: int = 15) -> dict[str, Any]:
    cfg = get_gcp_config()
    if not cfg["bucketName"]:
        return {"ok": False, "status": "CONFIGURATION MISSING", "reason": "GCS_BUCKET_NAME is not configured."}
    if not cfg["connected"]:
        return {"ok": False, "status": cfg["adcStatus"], "reason": "GCP credentials unavailable for signed URL generation."}
    try:
        from google.cloud import storage

        client = storage.Client(project=cfg["projectId"])
        bucket = client.bucket(cfg["bucketName"])
        blob = bucket.blob(object_name)
        url = blob.generate_signed_url(
            version="v4",
            expiration=timedelta(minutes=max(1, min(60, int(expiration_minutes)))),
            method="GET",
        )
        return {"ok": True, "status": "CONNECTED", "signedUrl": url, "expiresMinutes": expiration_minutes}
    except Exception as exc:
        return {"ok": False, "status": _classify_gcp_exception(exc), "reason": str(exc)[:180]}


def delete_gcs_object(object_name: str) -> dict[str, Any]:
    cfg = get_gcp_config()
    if not cfg["bucketName"] or not cfg["connected"] or not object_name:
        return {"deleted": False, "status": "NOT CONNECTED"}
    try:
        from google.cloud import storage

        client = storage.Client(project=cfg["projectId"])
        bucket = client.bucket(cfg["bucketName"])
        blob = bucket.blob(object_name)
        if blob.exists():
            blob.delete()
        return {"deleted": True, "status": "CONNECTED"}
    except Exception as exc:
        return {"deleted": False, "status": _classify_gcp_exception(exc), "reason": str(exc)[:180]}


def probe_gcs_bucket() -> dict[str, Any]:
    cfg = get_gcp_config()
    if not cfg["bucketName"]:
        return {"status": "CONFIGURATION MISSING", "connected": False}
    if not cfg["connected"]:
        return {"status": cfg["adcStatus"], "connected": False}
    try:
        from google.cloud import storage

        client = storage.Client(project=cfg["projectId"])
        bucket = client.bucket(cfg["bucketName"])
        exists = bucket.exists(timeout=4.0)
        return {
            "status": "CONNECTED" if exists else "CONFIGURATION MISSING",
            "connected": bool(exists),
            "bucket": cfg["bucketName"],
        }
    except Exception as exc:
        return {"status": _classify_gcp_exception(exc), "connected": False, "reason": str(exc)[:160]}


def fetch_cloud_run_id_token(audience_url: str) -> Optional[str]:
    """
    Fetches an OIDC ID token for private Cloud Run service-to-service invocation
    (Flask backend -> private ML FastAPI service) when running on GCP or with ADC.
    """
    if not audience_url or not audience_url.startswith("https://"):
        return None
    try:
        from google.auth.transport.requests import Request as GoogleAuthRequest
        from google.oauth2 import id_token

        return id_token.fetch_id_token(GoogleAuthRequest(), audience_url)
    except Exception:
        return None


def emit_cloud_log(event_name: str, payload: dict[str, Any], severity: str = "INFO") -> None:
    from .cloud_observability import emit_structured_log

    emit_structured_log(event_name=event_name, payload=payload, severity=severity)
