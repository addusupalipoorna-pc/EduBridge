import os
import time

import requests
from flask import Flask, g, jsonify, request
from flask_cors import CORS

from .db import check_db_health, close_thread_db, init_db, new_id
from .middleware.auth import validate_jwt_configuration
from .middleware.consent import enforce_retention_cleanup
from .middleware.security import general_limiter
from .routes.analytics import analytics_bp
from .routes.auth import auth_bp
from .routes.badges import badges_bp
from .routes.dashboard import dashboard_bp
from .routes.execute import execute_bp, get_sandbox_status
from .routes.gaps import gaps_bp
from .routes.notifications import notifications_bp
from .routes.pdf import pdf_bp
from .routes.planner import planner_bp
from .routes.practice import practice_bp
from .routes.privacy import privacy_bp
from .routes.projects import projects_bp
from .routes.quizzes import quizzes_bp
from .routes.recall import recall_bp
from .routes.retention import retention_bp
from .routes.topics import topics_bp
from .routes.tracker import tracker_bp
from .routes.tutor import tutor_bp
from .services.cloud_observability import emit_structured_log, get_observability_snapshot, record_custom_metric
from .services.firebase_service import get_firebase_status
from .services.gcp_service import get_gcp_config, validate_cloud_config
from .services.gemini_service import get_ai_config_status, probe_ai_connection, probe_vertex_ai_connection


def _allowed_cors_origins() -> list[str]:
    origins: list[str] = []
    frontend_url = (os.getenv("FRONTEND_URL") or "http://localhost:5174").strip().rstrip("/")
    if frontend_url:
        origins.append(frontend_url)
    extra = os.getenv("CORS_ORIGINS", "http://localhost:5174,http://127.0.0.1:5174")
    for item in extra.split(","):
        cleaned = item.strip().rstrip("/")
        if cleaned and cleaned not in origins:
            origins.append(cleaned)
    return origins


def create_app() -> Flask:
    app = Flask(__name__)
    app.url_map.strict_slashes = False
    app.config["MAX_CONTENT_LENGTH"] = 15 * 1024 * 1024

    jwt_status = validate_jwt_configuration()
    cloud_validation = validate_cloud_config()
    for w in cloud_validation.get("warnings", []):
        print(f"[CLOUD CONFIG NOTICE] {w}")
    for err in cloud_validation.get("issues", []):
        print(f"[CLOUD CONFIG WARNING] {err}")

    allowed_origins = _allowed_cors_origins()
    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": allowed_origins,
                "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
                "allow_headers": ["Content-Type", "Authorization", "X-Request-Id"],
            }
        },
    )
    init_db()
    try:
        enforce_retention_cleanup(None)
    except Exception as exc:
        print(f"Startup retention cleanup warning: {exc}")

    @app.before_request
    def _enforce_general_rate_limit():
        g.req_start = time.time()
        g.correlation_id = request.headers.get("X-Request-Id") or new_id("req_")
        if request.path.startswith("/api/"):
            record_custom_metric("api_request_count", 1.0)
            client_ip = request.headers.get("X-Forwarded-For", request.remote_addr or "local").split(",")[0].strip()
            allowed, retry_after = general_limiter.check(client_ip)
            if not allowed:
                resp = jsonify({"error": general_limiter.message})
                resp.status_code = 429
                resp.headers["Retry-After"] = str(retry_after)
                return resp
        return None

    @app.after_request
    def _add_security_headers(resp):
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["X-Frame-Options"] = "SAMEORIGIN"
        resp.headers["Referrer-Policy"] = "no-referrer-when-downgrade"
        if getattr(g, "correlation_id", None):
            resp.headers["X-Correlation-Id"] = g.correlation_id
        if request.path.startswith("/api/") and resp.status_code >= 500:
            record_custom_metric("api_error_count", 1.0)
            latency = (time.time() - getattr(g, "req_start", time.time())) * 1000.0
            emit_structured_log(
                event_name="api_server_error",
                payload={"path": request.path, "status_code": resp.status_code},
                severity="ERROR",
                correlation_id=getattr(g, "correlation_id", None),
                error_category="http_5xx",
                latency_ms=latency,
            )
        return resp

    @app.get("/api/health")
    def health():
        probe = request.args.get("probe") in ("1", "true", "yes")
        ai_cfg = get_ai_config_status()
        gcp_cfg = get_gcp_config()
        db_health = check_db_health()
        obs = get_observability_snapshot()
        return jsonify(
            {
                "ok": bool(db_health.get("healthy", True)),
                "service": "edubridge-ai-flask-backend",
                "aiConfig": ai_cfg,
                "aiProbe": probe_ai_connection() if probe else None,
                "vertexProbe": probe_vertex_ai_connection() if probe else None,
                "gcp": gcp_cfg,
                "cloudConfigValid": cloud_validation["valid"],
                "db": db_health,
                "observability": obs,
                "sandbox": get_sandbox_status(),
                "jwt": jwt_status,
                "firebase": get_firebase_status(probe_firestore=probe),
            }
        )

    @app.get("/api/system/status")
    def system_status():
        ml_url = os.getenv("ML_SERVICE_URL", "http://127.0.0.1:8001").rstrip("/")
        ml_ok = False
        ml_models = None
        ml_status_label = "NOT CONNECTED"
        try:
            r = requests.get(f"{ml_url}/health", timeout=2.5)
            ml_ok = r.ok
            ml_status_label = "CONNECTED" if ml_ok else "SERVICE UNAVAILABLE"
            if ml_ok:
                m = requests.get(f"{ml_url}/retention/models", timeout=2.0)
                if m.ok:
                    ml_models = m.json()
        except Exception:
            ml_ok = False
            ml_status_label = "SERVICE UNAVAILABLE"
        return jsonify(
            {
                "backend": "ok",
                "backendFramework": "python-flask",
                "mlService": "connected" if ml_ok else "fallback",
                "mlServiceStatus": ml_status_label,
                "mlServiceUrl": ml_url,
                "mlModels": ml_models,
                "aiConfig": get_ai_config_status(),
                "gcp": get_gcp_config(),
                "db": check_db_health(),
                "observability": get_observability_snapshot(),
                "sandbox": get_sandbox_status(),
                "corsAllowedOrigins": allowed_origins,
                "firebase": get_firebase_status(probe_firestore=False),
            }
        )

    @app.get("/api/docs")
    def api_docs():
        endpoints = []
        for rule in sorted(app.url_map.iter_rules(), key=lambda r: r.rule):
            if rule.rule.startswith("/api/"):
                methods = sorted(m for m in rule.methods if m not in ("HEAD", "OPTIONS"))
                endpoints.append({"path": rule.rule, "methods": methods, "endpoint": rule.endpoint})
        return jsonify({"service": "EduBridge AI Flask API", "version": "2.1.0", "endpoints": endpoints})

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(topics_bp, url_prefix="/api/topics")
    app.register_blueprint(practice_bp, url_prefix="/api/practice")
    app.register_blueprint(gaps_bp, url_prefix="/api/gaps")
    app.register_blueprint(tutor_bp, url_prefix="/api/tutor")
    app.register_blueprint(dashboard_bp, url_prefix="/api/dashboard")
    app.register_blueprint(execute_bp, url_prefix="/api/execute")
    app.register_blueprint(badges_bp, url_prefix="/api/badges")
    app.register_blueprint(tracker_bp, url_prefix="/api/tracker")
    app.register_blueprint(retention_bp, url_prefix="/api/retention")
    app.register_blueprint(planner_bp, url_prefix="/api/planner")
    app.register_blueprint(quizzes_bp, url_prefix="/api/quizzes")
    app.register_blueprint(pdf_bp, url_prefix="/api/pdf")
    app.register_blueprint(analytics_bp, url_prefix="/api/analytics")
    app.register_blueprint(notifications_bp, url_prefix="/api/notifications")
    app.register_blueprint(recall_bp, url_prefix="/api/recall")
    app.register_blueprint(privacy_bp, url_prefix="/api/privacy")
    app.register_blueprint(projects_bp, url_prefix="/api/projects")

    @app.errorhandler(413)
    def handle_file_too_large(_err):
        return jsonify({"error": "Uploaded file exceeds 15 MB limit."}), 413

    @app.errorhandler(500)
    def handle_server_error(err):
        print(f"Unhandled Flask error: {err}")
        return jsonify({"error": "Something went wrong on the server."}), 500

    @app.teardown_appcontext
    def _cleanup_db(_exc=None):
        close_thread_db()

    from .routes.notifications import start_local_reminder_scheduler
    start_local_reminder_scheduler(app)

    return app
