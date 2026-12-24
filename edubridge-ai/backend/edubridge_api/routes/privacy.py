import json
from datetime import datetime, timezone

from flask import Blueprint, Response, g, jsonify, request

from ..db import check_db_health, execute_sql, new_id, query_all, query_one, transaction
from ..middleware.auth import require_auth, require_role
from ..middleware.consent import enforce_retention_cleanup, get_user_consents
from ..middleware.security import clamp_int, sanitize_text
from ..services.cloud_observability import get_observability_snapshot
from ..services.firebase_service import get_firebase_status
from ..services.gcp_service import get_gcp_config, probe_gcs_bucket
from ..services.gemini_service import get_ai_config_status, probe_ai_connection, probe_vertex_ai_connection

privacy_bp = Blueprint("privacy", __name__)


@privacy_bp.get("/status")
@require_auth
def privacy_status():
    consent = get_user_consents(g.user["id"])
    logs = query_all(
        "SELECT id, action, resource, status, detail, created_at FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 30",
        (g.user["id"],),
    )
    reviews = query_all(
        "SELECT * FROM ai_human_reviews WHERE user_id = ? ORDER BY created_at DESC LIMIT 25",
        (g.user["id"],),
    )
    token_stats = query_one(
        """SELECT COUNT(*) as calls, COALESCE(SUM(estimated_tokens), 0) as total_tokens,
                  COALESCE(AVG(latency_ms), 0) as avg_latency_ms
           FROM token_usage_logs WHERE user_id = ?""",
        (g.user["id"],),
    )
    gcp_cfg = get_gcp_config()
    ai_cfg = get_ai_config_status()
    obs = get_observability_snapshot()
    db_health = check_db_health()
    run_probe = request.args.get("probe") in ("1", "true", "yes")
    ai_probe = probe_ai_connection() if run_probe else None
    vertex_probe = probe_vertex_ai_connection() if run_probe else None
    gcs_probe = probe_gcs_bucket() if run_probe else None
    fb_status = get_firebase_status(probe_firestore=run_probe)

    cloud_services = {
        "firebaseAuth": fb_status["authVerificationMode"],
        "firestore": fb_status["firestoreStatus"],
        "fcmPush": fb_status["fcmServerPushStatus"],
        "gcpProject": gcp_cfg["gcpStatus"],
        "vertexAi": vertex_probe["status"] if vertex_probe else ai_cfg.get("vertexConnectionStatus", "NOT CONNECTED"),
        "geminiStudio": ai_probe["status"] if (ai_probe and ai_cfg.get("requestedProvider") != "VERTEX_AI") else ("CONNECTED" if ai_cfg.get("geminiConfigured") and ai_cfg.get("status") == "connected" else ("NOT CONNECTED" if not ai_cfg.get("geminiConfigured") else "SERVICE UNAVAILABLE")),
        "cloudSql": db_health["status"] if db_health.get("dialect") == "postgresql" else ("NOT TESTED" if not gcp_cfg.get("cloudSqlConfigured") else "NOT CONNECTED"),
        "localDb": db_health["status"],
        "cloudStorage": gcs_probe["status"] if gcs_probe else ("CONFIGURATION MISSING" if not gcp_cfg.get("bucketName") else gcp_cfg["gcpStatus"]),
        "secretManager": "CONNECTED" if gcp_cfg.get("secretManagerEnabled") else ("NOT CONNECTED" if gcp_cfg.get("secretManagerRequested") else "NOT TESTED"),
        "cloudLogging": obs["cloudLoggingStatus"],
        "cloudMonitoring": obs["cloudMonitoringStatus"],
    }

    return jsonify(
        {
            "consent": consent,
            "auditLogs": logs,
            "humanReviews": reviews,
            "tokenUsage": {
                "calls": token_stats["calls"] if token_stats else 0,
                "estimatedTokens": token_stats["total_tokens"] if token_stats else 0,
                "avgLatencyMs": round(token_stats["avg_latency_ms"]) if token_stats else 0,
            },
            "aiConfig": ai_cfg,
            "vertexProbe": vertex_probe,
            "gcp": gcp_cfg,
            "firebase": fb_status,
            "cloudServices": cloud_services,
            "observability": obs,
            "dbHealth": db_health,
            "disclaimers": [
                "Retention percentages and forgetting risks are statistical/ML estimates for study planning only — not medical, clinical, or psychological assessments.",
                "Quiz and recall scores measure retrieval under test conditions and are never used to make unsupported claims about intelligence or innate ability.",
                "You may export or permanently delete all your study, quiz, recall, and document data at any time.",
            ],
        }
    )


@privacy_bp.put("/consent")
@require_auth
def update_consent():
    get_user_consents(g.user["id"])
    body = request.get_json(silent=True) or {}
    data_col = 1 if body.get("data_collection_consent", True) else 0
    ai_ana = 1 if body.get("ai_analytics_consent", True) else 0
    ab_con = 1 if body.get("ab_testing_consent", True) else 0
    days = clamp_int(body.get("retention_policy_days"), 30, 1825, 365)

    execute_sql(
        """UPDATE user_consents
           SET data_collection_consent = ?, ai_analytics_consent = ?, ab_testing_consent = ?,
               retention_policy_days = ?, updated_at = datetime('now')
           WHERE user_id = ?""",
        (data_col, ai_ana, ab_con, days, g.user["id"]),
    )
    execute_sql(
        "INSERT INTO audit_logs (id, user_id, action, resource, status, detail) VALUES (?, ?, 'update_consent', 'user_consents', 'ok', ?)",
        (new_id(), g.user["id"], f"retention_days={days}, data_collection={data_col}, ai_analytics={ai_ana}, ab={ab_con}"),
    )
    return jsonify({"ok": True, "consent": get_user_consents(g.user["id"])})


@privacy_bp.post("/cleanup")
@require_auth
def cleanup_my_expired_data():
    res = enforce_retention_cleanup(g.user["id"])
    return jsonify({"ok": True, **res})


@privacy_bp.post("/admin/cleanup")
@require_auth
@require_role("teacher")
def admin_cleanup_all_expired():
    res = enforce_retention_cleanup(None)
    return jsonify({"ok": True, **res})


@privacy_bp.get("/admin/reviews")
@require_auth
@require_role("teacher")
def admin_list_reviews():
    reviews = query_all(
        """SELECT r.*, u.name as student_name, u.email as student_email
           FROM ai_human_reviews r
           JOIN users u ON u.id = r.user_id
           ORDER BY CASE r.decision WHEN 'flagged' THEN 0 ELSE 1 END, r.created_at DESC
           LIMIT 50"""
    )
    total_users = (query_one("SELECT COUNT(*) as n FROM users") or {"n": 0})["n"]
    total_recalls = (query_one("SELECT COUNT(*) as n FROM recall_assessments WHERE status = 'completed'") or {"n": 0})["n"]
    return jsonify(
        {
            "reviews": reviews,
            "cohort": {
                "totalUsers": total_users,
                "completedRecallObservations": total_recalls,
                "mlValidationTarget": 25,
                "mlReady": total_recalls >= 25,
            },
        }
    )


@privacy_bp.patch("/admin/reviews/<review_id>")
@require_auth
@require_role("teacher")
def admin_resolve_review(review_id: str):
    existing = query_one("SELECT * FROM ai_human_reviews WHERE id = ?", (review_id,))
    if not existing:
        return jsonify({"error": "Review record not found."}), 404

    body = request.get_json(silent=True) or {}
    decision = body.get("decision") if body.get("decision") in ("approved", "overridden", "flagged") else "approved"
    note = sanitize_text(body.get("reviewerNote") or existing.get("reviewer_note") or "", 500)
    override_score = body.get("overrideScore")

    execute_sql(
        "UPDATE ai_human_reviews SET decision = ?, reviewer_note = ?, override_score = ? WHERE id = ?",
        (decision, note, override_score, review_id),
    )
    execute_sql(
        "INSERT INTO audit_logs (id, user_id, action, resource, status, detail) VALUES (?, ?, 'admin_review_resolved', 'ai_human_reviews', 'ok', ?)",
        (new_id(), g.user["id"], f"review={review_id} decision={decision}"),
    )
    updated = query_one("SELECT * FROM ai_human_reviews WHERE id = ?", (review_id,))
    return jsonify({"ok": True, "review": updated})


@privacy_bp.post("/review")
@require_auth
def submit_human_review():
    body = request.get_json(silent=True) or {}
    target_type = body.get("targetType")
    if target_type not in ("quiz_question", "retention_prediction", "short_answer", "recommendation"):
        return jsonify({"error": "Invalid targetType."}), 400
    target_id = sanitize_text(body.get("targetId") or "unknown", 100)
    decision = body.get("decision") if body.get("decision") in ("flagged", "approved", "overridden") else "flagged"
    note = sanitize_text(body.get("reviewerNote") or "", 500)
    override_score = body.get("overrideScore")

    rid = new_id()
    execute_sql(
        """INSERT INTO ai_human_reviews (id, user_id, target_type, target_id, decision, reviewer_note, override_score)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (rid, g.user["id"], target_type, target_id, decision, note, override_score),
    )
    execute_sql(
        "INSERT INTO audit_logs (id, user_id, action, resource, status, detail) VALUES (?, ?, 'human_review', 'ai_human_reviews', 'ok', ?)",
        (new_id(), g.user["id"], f"{target_type}:{decision}"),
    )
    review = query_one("SELECT * FROM ai_human_reviews WHERE id = ?", (rid,))
    return jsonify({"review": review}), 201


@privacy_bp.get("/export")
@require_auth
def export_my_data():
    uid = g.user["id"]
    user = query_one(
        "SELECT id, name, email, role, preferred_language, skill_level, career_goal, daily_time_minutes, xp, streak, created_at FROM users WHERE id = ?",
        (uid,),
    )
    payload = {
        "exportedAt": datetime.now(timezone.utc).isoformat(),
        "user": user,
        "consent": get_user_consents(uid),
        "subjects": query_all("SELECT * FROM subjects WHERE user_id = ?", (uid,)),
        "chapters": query_all("SELECT * FROM chapters WHERE user_id = ?", (uid,)),
        "studyTopics": query_all("SELECT * FROM study_topics WHERE user_id = ?", (uid,)),
        "studySessions": query_all("SELECT * FROM study_sessions WHERE user_id = ?", (uid,)),
        "recallAssessments": query_all("SELECT * FROM recall_assessments WHERE user_id = ?", (uid,)),
        "revisionTasks": query_all("SELECT * FROM revision_tasks WHERE user_id = ?", (uid,)),
        "retentionPredictions": query_all("SELECT * FROM retention_predictions WHERE user_id = ?", (uid,)),
        "quizzes": query_all(
            "SELECT id, subject, chapter, topic, difficulty, question_count, source_type, ai_provider, created_at FROM ai_quizzes WHERE user_id = ?",
            (uid,),
        ),
        "quizAttempts": query_all("SELECT * FROM ai_quiz_attempts WHERE user_id = ?", (uid,)),
        "humanReviews": query_all("SELECT * FROM ai_human_reviews WHERE user_id = ?", (uid,)),
        "projectSubmissions": query_all("SELECT * FROM project_submissions WHERE user_id = ?", (uid,)),
    }
    execute_sql(
        "INSERT INTO audit_logs (id, user_id, action, resource, status, detail) VALUES (?, ?, 'data_export', 'all_user_data', 'ok', 'Exported user learning archive')",
        (new_id(), uid),
    )
    return Response(
        json.dumps(payload, indent=2),
        mimetype="application/json",
        headers={"Content-Disposition": 'attachment; filename="edubridge-my-data-export.json"'},
    )


@privacy_bp.delete("/account")
@require_auth
def delete_my_account():
    uid = g.user["id"]
    body = request.get_json(silent=True) or {}
    if body.get("confirm") != "DELETE":
        return jsonify({"error": 'Send {"confirm": "DELETE"} to permanently delete your account and learning data.'}), 400

    with transaction() as conn:
        for tbl in [
            "project_submissions",
            "token_usage_logs",
            "ab_experiments",
            "ai_human_reviews",
            "audit_logs",
            "user_consents",
            "ai_recommendations",
            "study_learning_gaps",
            "recall_assessments",
            "notification_preferences",
            "notifications",
            "ai_conversations",
            "ai_chat_sessions",
            "flashcards",
            "pdf_chunks",
            "pdf_documents",
            "ai_quiz_attempts",
            "ai_quizzes",
            "retention_predictions",
            "revision_tasks",
            "study_sessions",
            "study_topics",
            "chapters",
            "subjects",
            "user_badges",
            "roadmap_nodes",
            "learning_gaps",
            "mastery",
            "practice_attempts",
        ]:
            conn.execute(f"DELETE FROM {tbl} WHERE user_id = ?", (uid,))
        conn.execute("DELETE FROM users WHERE id = ?", (uid,))

    return jsonify({"ok": True, "deletedUserId": uid})
