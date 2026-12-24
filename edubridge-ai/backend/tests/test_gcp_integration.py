"""
Mocked Google Cloud Platform & Cloud SQL integration test suite (Phase 13).
NOTE: Tests in this file mock GCP SDKs (`google.auth`, `google.cloud.*`, `google.oauth2`)
so they do NOT prove live GCP deployment or billing connectivity. Live GCP checks remain
BLOCKED / NOT TESTED until project credentials and Cloud Run deployment exist.
"""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

_tmp_db = tempfile.NamedTemporaryFile(suffix=".sqlite", delete=False)
_tmp_db.close()
os.environ["DB_PATH"] = _tmp_db.name
os.environ["GEMINI_API_KEY"] = ""
os.environ["USE_VERTEX_AI"] = "false"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
ML_ROOT = BACKEND_ROOT.parent / "ml-service"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from edubridge_api import create_app
from edubridge_api.db import _translate_ddl_for_postgres, _translate_sql_for_postgres
from edubridge_api.services import cloud_observability, gcp_service, gemini_service, ml_client


@pytest.fixture(scope="module")
def app_client():
    app = create_app()
    app.config["TESTING"] = True
    with app.test_client() as c:
        yield c
    try:
        os.unlink(_tmp_db.name)
    except OSError:
        pass


def test_gcp_adc_failure_and_config_validation(monkeypatch):
    monkeypatch.setenv("GOOGLE_CLOUD_PROJECT", "edubridge-test-proj")
    monkeypatch.setenv("CLOUD_MODE", "true")
    monkeypatch.setenv("USE_VERTEX_AI", "true")

    with patch("google.auth.default", side_effect=RuntimeError("Could not automatically determine credentials")):
        cfg = gcp_service.get_gcp_config()
        assert cfg["connected"] is False
        assert cfg["gcpStatus"] == "NOT CONNECTED"
        assert cfg["vertexAiEnabled"] is False
        val = gcp_service.validate_cloud_config()
        assert any("ADC is not connected" in w for w in val["warnings"])


def test_vertex_ai_provider_selection_and_probe(monkeypatch):
    fake_client = MagicMock()
    fake_client.models.count_tokens.return_value = SimpleNamespace(total_tokens=4)

    monkeypatch.setattr(gemini_service, "AI_PROVIDER_CONFIG", "VERTEX_AI")
    monkeypatch.setattr(gemini_service, "_vertex_client", fake_client)
    monkeypatch.setattr(gemini_service, "_genai_client", None)
    monkeypatch.setattr(gemini_service, "ALLOW_STUDIO_FALLBACK", False)

    client, tag = gemini_service._resolve_active_client()
    assert client is fake_client
    assert tag == "vertex-ai"

    probe = gemini_service.probe_ai_connection()
    assert probe["connected"] is True
    assert probe["provider"] == "vertex-ai"
    assert probe["status"] == "CONNECTED"

    # Without Vertex client and fallback disabled, never silently switches to studio
    monkeypatch.setattr(gemini_service, "_vertex_client", None)
    monkeypatch.setattr(gemini_service, "_genai_client", MagicMock())
    c2, tag2 = gemini_service._resolve_active_client()
    assert c2 is None and tag2 == "vertex-ai-unconnected"


def test_postgres_sql_and_ddl_translation_plus_dry_run_migrator():
    pg_sql, params = _translate_sql_for_postgres(
        "SELECT * FROM study_sessions WHERE user_id = ? AND notes != '?' AND studied_at < datetime('now', '-30 days') AND created_at <= datetime('now')",
        ("u123",),
    )
    assert ":p_0" in pg_sql
    assert "notes != '?'" in pg_sql  # quoted literal preserved
    assert "INTERVAL '30 days'" in pg_sql
    assert "CURRENT_TIMESTAMP" in pg_sql
    assert params == {"p_0": "u123"}

    ddl_stmts = _translate_ddl_for_postgres(
        "CREATE TABLE IF NOT EXISTS x (score REAL, d TEXT DEFAULT (date('now')));"
    )
    assert "DOUBLE PRECISION" in ddl_stmts[0]
    assert "CURRENT_DATE" in ddl_stmts[0]

    sys.path.insert(0, str(BACKEND_ROOT / "scripts"))
    from migrate_sqlite_to_postgres import migrate_sqlite_to_postgres

    dry = migrate_sqlite_to_postgres(_tmp_db.name, "", dry_run=True)
    assert "users" in dry and dry["users"]["migrated_rows"] == 0


def test_secret_manager_cache_and_permission_denied(monkeypatch):
    gcp_service.clear_secret_cache()
    monkeypatch.setenv("GOOGLE_CLOUD_PROJECT", "edubridge-test-proj")
    monkeypatch.setenv("GOOGLE_SECRET_MANAGER_ENABLED", "true")

    fake_sm_client = MagicMock()
    fake_sm_client.access_secret_version.return_value = SimpleNamespace(
        payload=SimpleNamespace(data=b"mock-secret-value-123456")
    )

    with (
        patch("google.auth.default", return_value=(object(), "edubridge-test-proj")),
        patch("google.cloud.secretmanager.SecretManagerServiceClient", return_value=fake_sm_client),
    ):
        val1 = gcp_service.fetch_secret_from_gcp("edubridge-jwt-secret")
        val2 = gcp_service.fetch_secret_from_gcp("edubridge-jwt-secret")
        assert val1 == "mock-secret-value-123456"
        assert val2 == "mock-secret-value-123456"
        # TTL cache avoids duplicate RPC on 2nd call
        assert fake_sm_client.access_secret_version.call_count == 1

        # Refresh forces new RPC
        gcp_service.fetch_secret_from_gcp("edubridge-jwt-secret", force_refresh=True)
        assert fake_sm_client.access_secret_version.call_count == 2

    # Unavailable / permission error fails cleanly returning None
    fake_sm_client.access_secret_version.side_effect = PermissionError("403 Forbidden")
    with (
        patch("google.auth.default", return_value=(object(), "edubridge-test-proj")),
        patch("google.cloud.secretmanager.SecretManagerServiceClient", return_value=fake_sm_client),
    ):
        assert gcp_service.fetch_secret_from_gcp("missing-secret", force_refresh=True) is None


def test_gcs_upload_signed_url_and_delete(monkeypatch):
    monkeypatch.setenv("GOOGLE_CLOUD_PROJECT", "edubridge-test-proj")
    monkeypatch.setenv("GCS_BUCKET_NAME", "test-edubridge-bucket")

    fake_blob = MagicMock()
    fake_blob.exists.return_value = True
    fake_blob.generate_signed_url.return_value = "https://storage.googleapis.com/test-edubridge-bucket/doc.pdf?X-Goog-Signature=mock"
    fake_blob.download_as_bytes.return_value = b"%PDF-1.4 sample"

    fake_bucket = MagicMock()
    fake_bucket.blob.return_value = fake_blob
    fake_bucket.exists.return_value = True

    fake_storage = MagicMock()
    fake_storage.bucket.return_value = fake_bucket

    with (
        patch("google.auth.default", return_value=(object(), "edubridge-test-proj")),
        patch("google.cloud.storage.Client", return_value=fake_storage),
    ):
        up = gcp_service.upload_bytes_to_gcs(b"%PDF-1.4 sample", "users/u1/doc.pdf", content_type="application/pdf")
        assert up["uploaded"] is True and up["status"] == "CONNECTED"

        signed = gcp_service.generate_gcs_signed_url("users/u1/doc.pdf", expiration_minutes=15)
        assert signed["ok"] is True and "X-Goog-Signature" in signed["signedUrl"]

        dl, st = gcp_service.download_bytes_from_gcs("users/u1/doc.pdf")
        assert st == "CONNECTED" and dl == b"%PDF-1.4 sample"

        probe = gcp_service.probe_gcs_bucket()
        assert probe["connected"] is True

        dres = gcp_service.delete_gcs_object("users/u1/doc.pdf")
        assert dres["deleted"] is True


def test_cloud_logging_redaction_and_monitoring_metrics(monkeypatch):
    monkeypatch.setenv("GOOGLE_CLOUD_PROJECT", "edubridge-test-proj")
    monkeypatch.setenv("GOOGLE_CLOUD_LOGGING_ENABLED", "true")
    monkeypatch.setenv("GOOGLE_CLOUD_MONITORING_ENABLED", "true")

    fake_cloud_logger = MagicMock()
    fake_logging_client = MagicMock()
    fake_logging_client.logger.return_value = fake_cloud_logger
    fake_metric_client = MagicMock()

    with (
        patch("google.auth.default", return_value=(object(), "edubridge-test-proj")),
        patch("google.cloud.logging.Client", return_value=fake_logging_client),
        patch("google.cloud.monitoring_v3.MetricServiceClient", return_value=fake_metric_client),
    ):
        log_res = cloud_observability.emit_structured_log(
            event_name="test_event",
            payload={
                "api_key": "DO-NOT-LOG",
                "student_notes": "Private anxiety text",
                "quiz_answers": "Option A",
                "safe_count": 3,
            },
            correlation_id="req_test123",
        )
        assert log_res["loggedToCloud"] is True
        logged_record = fake_cloud_logger.log_struct.call_args[0][0]
        assert logged_record["api_key"] == "[REDACTED]"
        assert logged_record["student_notes"] == "[REDACTED]"
        assert logged_record["quiz_answers"] == "[REDACTED]"
        assert logged_record["safe_count"] == 3

        m_res = cloud_observability.record_custom_metric("api_request_count", 1.0, push_to_gcp=True)
        assert m_res["written"] is True and m_res["status"] == "CONNECTED"
        assert fake_metric_client.create_time_series.call_count == 1


def test_service_to_service_internal_token_and_oidc_headers(monkeypatch):
    monkeypatch.setenv("ML_INTERNAL_TOKEN", "internal-shared-token-xyz")
    monkeypatch.setattr(ml_client, "ML_SERVICE_URL", "https://edubridge-ml-service-xyz.a.run.app")

    with patch("edubridge_api.services.ml_client.fetch_cloud_run_id_token", return_value="mock.oidc.idtoken"):
        hdrs = ml_client._ml_auth_headers()
        assert hdrs["X-Internal-Token"] == "internal-shared-token-xyz"
        assert hdrs["Authorization"] == "Bearer mock.oidc.idtoken"

    # Verify FastAPI ML service enforces X-Internal-Token when configured while keeping /health open
    from app.main import app as ml_app

    tc = TestClient(ml_app)
    assert tc.get("/health").status_code == 200
    assert tc.get("/retention/models").status_code == 401
    assert tc.get("/retention/models", headers={"X-Internal-Token": "wrong"}).status_code == 401
    assert tc.get("/retention/models", headers={"X-Internal-Token": "internal-shared-token-xyz"}).status_code == 200


def test_health_and_cloud_status_endpoint_accuracy(app_client):
    h = app_client.get("/api/health")
    assert h.status_code == 200
    data = h.get_json()
    assert data["ok"] is True
    assert data["db"]["status"] == "CONNECTED"
    assert data["db"]["dialect"] == "sqlite"
    assert data["gcp"]["gcpStatus"] == "NOT CONNECTED"

    s = app_client.post(
        "/api/auth/signup",
        json={"name": "Cloud Inspector", "email": "cloud_insp@test.local", "password": "Password123!"},
    )
    tok = s.get_json()["token"]
    priv = app_client.get("/api/privacy/status?probe=1", headers={"Authorization": f"Bearer {tok}"})
    assert priv.status_code == 200
    cs = priv.get_json()["cloudServices"]
    assert cs["gcpProject"] == "NOT CONNECTED"
    assert cs["localDb"] == "CONNECTED"
    assert cs["secretManager"] in ("NOT CONNECTED", "NOT TESTED")


def test_environment_jwt_cors_and_oauth_redirect_validation(monkeypatch, app_client):
    from edubridge_api.middleware.auth import validate_jwt_configuration
    from edubridge_api.routes.auth import GOOGLE_REDIRECT_URI

    # Weak (<32 byte) / missing JWT_SECRET rejected in production or cloud mode
    monkeypatch.setenv("FLASK_ENV", "production")
    monkeypatch.setenv("CLOUD_MODE", "false")
    monkeypatch.setenv("JWT_SECRET", "x" * 30)
    with pytest.raises(RuntimeError):
        validate_jwt_configuration()

    monkeypatch.setenv("FLASK_ENV", "development")
    monkeypatch.setenv("CLOUD_MODE", "true")
    monkeypatch.setenv("JWT_SECRET", "")
    with pytest.raises(RuntimeError):
        validate_jwt_configuration()

    # In local dev mode, 30-byte secret warns with strongLength=False; >=32 passes prod
    monkeypatch.setenv("CLOUD_MODE", "false")
    monkeypatch.setenv("JWT_SECRET", "x" * 30)
    dev_res = validate_jwt_configuration()
    assert dev_res["configured"] is True and dev_res["strongLength"] is False

    monkeypatch.setenv("FLASK_ENV", "production")
    monkeypatch.setenv("JWT_SECRET", "y" * 40)
    prod_res = validate_jwt_configuration()
    assert prod_res["strongLength"] is True

    # CORS allows active :5174 origin and rejects :5173 when unconfigured
    ok_5174 = app_client.get("/api/health", headers={"Origin": "http://localhost:5174"})
    assert ok_5174.headers.get("Access-Control-Allow-Origin") == "http://localhost:5174"
    denied_5173 = app_client.get("/api/health", headers={"Origin": "http://localhost:5173"})
    assert denied_5173.headers.get("Access-Control-Allow-Origin") is None

    # OAuth redirect defaults to backend callback URL
    assert GOOGLE_REDIRECT_URI == "http://localhost:4000/api/auth/google/callback"
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "test-client-id.apps.googleusercontent.com")
    oauth_redir = app_client.get("/api/auth/google?role=student")
    assert oauth_redir.status_code == 302
    assert "redirect_uri=http%3A%2F%2Flocalhost%3A4000%2Fapi%2Fauth%2Fgoogle%2Fcallback" in oauth_redir.headers.get("Location", "")


def test_probe_vertex_ai_connection_honest_states(monkeypatch):
    # 1. Missing GCP project -> CONFIGURATION MISSING
    monkeypatch.delenv("GOOGLE_CLOUD_PROJECT", raising=False)
    monkeypatch.delenv("GCP_PROJECT_ID", raising=False)
    res_missing = gemini_service.probe_vertex_ai_connection()
    assert res_missing["connected"] is False and res_missing["status"] == "CONFIGURATION MISSING"

    # 2. Project set without ADC -> NOT CONNECTED
    monkeypatch.setenv("GOOGLE_CLOUD_PROJECT", "edu-bridge-ai-180e3")
    with patch("google.auth.default", side_effect=RuntimeError("Could not automatically determine credentials")):
        res_no_adc = gemini_service.probe_vertex_ai_connection()
        assert res_no_adc["connected"] is False and res_no_adc["status"] == "NOT CONNECTED"

    # 3. Valid ADC & Vertex client -> CONNECTED
    fake_client = MagicMock()
    fake_client.models.count_tokens.return_value = SimpleNamespace(total_tokens=2)
    with (
        patch("google.auth.default", return_value=(object(), "edu-bridge-ai-180e3")),
        patch.object(gemini_service.genai, "Client", return_value=fake_client),
    ):
        res_ok = gemini_service.probe_vertex_ai_connection()
        assert res_ok["connected"] is True and res_ok["status"] == "CONNECTED"
        assert res_ok["project"] == "edu-bridge-ai-180e3"

