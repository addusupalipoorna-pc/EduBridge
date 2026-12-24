import json
import re
from datetime import datetime, timedelta, timezone

from flask import Blueprint, g, jsonify, request

from ..db import execute_sql, new_id, query_all, query_one, transaction
from ..middleware.auth import require_auth
from ..middleware.consent import has_consent
from ..middleware.security import clamp_int, sanitize_text
from ..services.gemini_service import generate_personalized_revision_advice
from ..services.ml_client import predict_retention
from .retention import build_topic_features_for_user, get_user_thresholds

planner_bp = Blueprint("planner", __name__)


def _today_str() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def _add_days(date_str: str, days: int) -> str:
    d = datetime.fromisoformat(date_str).date()
    return (d + timedelta(days=days)).isoformat()


def _risk_to_priority(risk: str) -> str:
    return {
        "Critical risk": "critical",
        "High risk": "high",
        "Medium risk": "medium",
    }.get(risk, "low")


def _sort_by_lowest_retention(task: dict) -> tuple:
    prio_rank = {"critical": 0, "high": 1, "medium": 2, "low": 3}.get(task.get("priority"), 2)
    return (float(task.get("retentionPct", 100.0)), prio_rank, task.get("scheduled_date") or "")


def _estimate_revision_minutes(difficulty: str, risk: str) -> int:
    base = 30 if difficulty == "hard" else (15 if difficulty == "easy" else 20)
    return base + 10 if risk == "Critical risk" else base


def generate_schedule_for_user(user_id: str, with_ai_advice: bool = True) -> list[str]:
    user = query_one("SELECT daily_time_minutes FROM users WHERE id = ?", (user_id,))
    daily_limit = max(15, (user.get("daily_time_minutes") if user else None) or 45)
    today_str = _today_str()

    built = build_topic_features_for_user(user_id)
    study_topics = built["studyTopics"]
    feature_rows = built["featureRows"]
    historical_observations = built["historicalObservations"]
    if not feature_rows:
        return []

    thresholds = get_user_thresholds(user_id)
    ml_res = predict_retention(feature_rows, historical_observations, thresholds=thresholds)
    predictions = sorted(ml_res.get("predictions") or [], key=lambda p: p["blended_retention_pct"])

    existing_pending = query_all("SELECT * FROM revision_tasks WHERE user_id = ? AND status = 'pending'", (user_id,))
    day_minutes: dict[str, int] = {}
    for t in existing_pending:
        day_minutes[t["scheduled_date"]] = day_minutes.get(t["scheduled_date"], 0) + (t.get("estimated_minutes") or 20)

    created = []
    for idx, pred in enumerate(predictions):
        if any(t.get("study_topic_id") == pred["study_topic_id"] for t in existing_pending):
            continue

        topic_meta = next((s for s in study_topics if s["id"] == pred["study_topic_id"]), None)
        strategy = (topic_meta.get("revision_strategy") if topic_meta else None) or "adaptive_spaced"
        est_mins = _estimate_revision_minutes(topic_meta["difficulty"] if topic_meta else "medium", pred["risk_category"])
        priority = _risk_to_priority(pred["risk_category"])

        if strategy == "fixed_interval":
            # Fixed 3-day schedule for A/B comparison against adaptive SM-2/ML scheduling
            target_date = _add_days(today_str, 3 if pred["blended_retention_pct"] >= 60 else 1)
        else:
            target_date = today_str if pred["recommended_revision_date"] < today_str else pred["recommended_revision_date"]

        guard = 0
        while day_minutes.get(target_date, 0) + est_mins > daily_limit and guard < 14:
            target_date = _add_days(target_date, 1)
            guard += 1
        day_minutes[target_date] = day_minutes.get(target_date, 0) + est_mins

        tid = new_id()
        reasons = pred.get("reasons") or []
        reason = reasons[0] if reasons else f"Scheduled to maintain >75% retention ({pred['risk_category']})."

        # Generate Gemini personalized advice for top 3 urgent topics per planning run
        ai_tip = ""
        if with_ai_advice and idx < 3 and topic_meta:
            feat = next((f for f in feature_rows if f["study_topic_id"] == topic_meta["id"]), {})
            adv = generate_personalized_revision_advice(
                topic_title=pred["title"],
                subject_name=topic_meta["subject_name"],
                retention_pct=pred["blended_retention_pct"],
                risk_category=pred["risk_category"],
                days_since=float(feat.get("days_since_study", 0.0) or 0.0),
                difficulty=topic_meta.get("difficulty") or "medium",
                notes=topic_meta.get("notes") or "",
                user_id=user_id,
            )
            ai_tip = adv["advice"]
            execute_sql(
                """INSERT INTO ai_recommendations (id, user_id, study_topic_id, category, priority, title, recommendation_text, reason, ai_provider, is_live_ai)
                   VALUES (?, ?, ?, 'revision', ?, ?, ?, ?, ?, ?)""",
                (
                    new_id(),
                    user_id,
                    topic_meta["id"],
                    priority,
                    f"Revise {pred['title']}",
                    ai_tip,
                    reason,
                    adv["aiProvider"],
                    1 if adv["isLiveGemini"] else 0,
                ),
            )

        execute_sql(
            """INSERT INTO revision_tasks (id, user_id, study_topic_id, title, subject_name, scheduled_date, estimated_minutes, priority, status, interval_days, ease_factor, retention_at_schedule, reason, strategy_type, ai_strategy_tip)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 2.5, ?, ?, ?, ?)""",
            (
                tid,
                user_id,
                pred["study_topic_id"],
                f"Revise: {pred['title']}",
                topic_meta["subject_name"] if topic_meta else "General",
                target_date,
                est_mins,
                priority,
                3 if strategy == "fixed_interval" else max(1, ((topic_meta.get("revision_count") if topic_meta else 0) or 0) + 1),
                pred["blended_retention_pct"],
                reason,
                strategy,
                ai_tip,
            ),
        )
        created.append(tid)
    return created


@planner_bp.get("/")
@require_auth
def get_planner():
    try:
        cnt_row = query_one("SELECT COUNT(*) as n FROM revision_tasks WHERE user_id = ?", (g.user["id"],))
        if not cnt_row or cnt_row["n"] == 0:
            generate_schedule_for_user(g.user["id"], with_ai_advice=False)

        user = query_one("SELECT daily_time_minutes, preferred_study_time FROM users WHERE id = ?", (g.user["id"],))
        tasks = query_all(
            """SELECT * FROM revision_tasks
               WHERE user_id = ?
               ORDER BY
                 CASE status WHEN 'pending' THEN 0 ELSE 1 END,
                 scheduled_date ASC,
                 CASE priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END""",
            (g.user["id"],),
        )

        today_str = _today_str()
        week_end_str = _add_days(today_str, 7)

        latest_preds = {
            r["study_topic_id"]: float(r["blended_retention_pct"])
            for r in query_all(
                """SELECT rp.study_topic_id, rp.blended_retention_pct
                   FROM retention_predictions rp
                   INNER JOIN (
                     SELECT study_topic_id, MAX(created_at) as max_dt
                     FROM retention_predictions WHERE user_id = ? GROUP BY study_topic_id
                   ) l ON l.study_topic_id = rp.study_topic_id AND l.max_dt = rp.created_at
                   WHERE rp.user_id = ?""",
                (g.user["id"], g.user["id"]),
            )
        }
        topics_by_id = {
            st["id"]: st
            for st in query_all(
                "SELECT id, title, confidence_level, latest_recall_pct FROM study_topics WHERE user_id = ?",
                (g.user["id"],),
            )
        }

        today_dt = datetime.fromisoformat(today_str).date()
        for t in tasks:
            raw_title = str(t.get("title") or "")
            t["topicTitle"] = raw_title[8:].strip() if raw_title.startswith("Revise:") else raw_title
            t_id = t.get("study_topic_id")
            st_meta = topics_by_id.get(t_id) if t_id else None
            if t_id and t_id in latest_preds:
                ret_val = latest_preds[t_id]
            elif t.get("retention_at_schedule") is not None:
                ret_val = float(t["retention_at_schedule"])
            elif st_meta and st_meta.get("latest_recall_pct") is not None:
                ret_val = float(st_meta["latest_recall_pct"])
            elif st_meta:
                ret_val = float((st_meta.get("confidence_level") or 3) * 18)
            else:
                ret_val = 50.0
            t["retentionPct"] = round(max(0.0, min(100.0, ret_val)))
            t["isOverdue"] = bool(t["status"] == "pending" and t["scheduled_date"] < today_str)
            if t["isOverdue"]:
                try:
                    t["daysOverdue"] = max(1, (today_dt - datetime.fromisoformat(t["scheduled_date"]).date()).days)
                except Exception:
                    t["daysOverdue"] = 1
            else:
                t["daysOverdue"] = 0

        due_today_tasks = sorted(
            [t for t in tasks if t["status"] == "pending" and t["scheduled_date"] == today_str],
            key=_sort_by_lowest_retention,
        )
        overdue_tasks = sorted(
            [t for t in tasks if t["status"] == "pending" and t["scheduled_date"] < today_str],
            key=_sort_by_lowest_retention,
        )
        this_week_tasks = sorted(
            [t for t in tasks if t["status"] == "pending" and today_str <= t["scheduled_date"] <= week_end_str],
            key=_sort_by_lowest_retention,
        )
        today_tasks = sorted(
            [t for t in tasks if t["status"] == "pending" and t["scheduled_date"] <= today_str],
            key=_sort_by_lowest_retention,
        )
        upcoming_tasks = sorted(
            [t for t in tasks if t["status"] == "pending" and t["scheduled_date"] > today_str],
            key=_sort_by_lowest_retention,
        )
        completed_history = [t for t in tasks if t["status"] == "completed"][:25]

        weekly_calendar = []
        for i in range(7):
            dt_str = _add_days(today_str, i)
            dt_obj = datetime.fromisoformat(dt_str)
            day_tasks = [t for t in tasks if t["scheduled_date"] == dt_str]
            planned_minutes = sum(t["estimated_minutes"] for t in day_tasks if t["status"] == "pending")
            weekly_calendar.append(
                {
                    "date": dt_str,
                    "dayLabel": dt_obj.strftime("%a, %b %d").replace(" 0", " "),
                    "tasks": day_tasks,
                    "plannedMinutes": planned_minutes,
                }
            )

        monthly_calendar = []
        for i in range(30):
            dt_str = _add_days(today_str, i)
            dt_obj = datetime.fromisoformat(dt_str)
            day_tasks = [t for t in tasks if t["scheduled_date"] == dt_str]
            monthly_calendar.append(
                {
                    "date": dt_str,
                    "dayNum": dt_obj.day,
                    "monthLabel": dt_obj.strftime("%b"),
                    "pendingCount": sum(1 for t in day_tasks if t["status"] == "pending"),
                    "completedCount": sum(1 for t in day_tasks if t["status"] == "completed"),
                    "plannedMinutes": sum(t["estimated_minutes"] for t in day_tasks if t["status"] == "pending"),
                }
            )

        recent_recs = query_all(
            "SELECT * FROM ai_recommendations WHERE user_id = ? ORDER BY created_at DESC LIMIT 6",
            (g.user["id"],),
        )

        return jsonify(
            {
                "dailyLimitMinutes": (user.get("daily_time_minutes") if user else None) or 45,
                "preferredStudyTime": (user.get("preferred_study_time") if user else None) or "19:00",
                "dueTodayTasks": due_today_tasks,
                "thisWeekTasks": this_week_tasks,
                "overdueTasks": overdue_tasks,
                "todayTasks": today_tasks,
                "overdueCount": len(overdue_tasks),
                "upcomingTasks": upcoming_tasks,
                "completedHistory": completed_history,
                "weeklyCalendar": weekly_calendar,
                "monthlyCalendar": monthly_calendar,
                "aiRecommendations": recent_recs,
            }
        )
    except Exception as exc:
        print(f"Planner load error: {exc}")
        return jsonify({"error": "Failed to load personalized revision planner."}), 500


@planner_bp.post("/generate")
@require_auth
def generate_plan():
    try:
        body = request.get_json(silent=True) or {}
        if "dailyTimeMinutes" in body and body["dailyTimeMinutes"] is not None:
            limit = clamp_int(body["dailyTimeMinutes"], 15, 360, 45)
            execute_sql("UPDATE users SET daily_time_minutes = ? WHERE id = ?", (limit, g.user["id"]))
        created = generate_schedule_for_user(g.user["id"], with_ai_advice=has_consent(g.user["id"], "ai_analytics_consent"))
        return jsonify({"ok": True, "createdCount": len(created)})
    except Exception as exc:
        print(f"Planner generate error: {exc}")
        return jsonify({"error": "Failed to generate personalized schedule."}), 500


@planner_bp.post("/tasks")
@require_auth
def create_task():
    body = request.get_json(silent=True) or {}
    title = sanitize_text(body.get("title"), 160)
    if not title:
        return jsonify({"error": "Task title is required."}), 400
    raw_date = body.get("scheduledDate") or ""
    scheduled_date = raw_date if re.match(r"^\d{4}-\d{2}-\d{2}$", raw_date) else _today_str()
    est_mins = clamp_int(body.get("estimatedMinutes"), 5, 180, 25)
    priority = body.get("priority") if body.get("priority") in ("low", "medium", "high", "critical") else "medium"
    subject_name = sanitize_text(body.get("subjectName") or "Custom Study", 80)

    tid = new_id()
    execute_sql(
        """INSERT INTO revision_tasks (id, user_id, study_topic_id, title, subject_name, scheduled_date, estimated_minutes, priority, status, reason)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'User-scheduled revision task')""",
        (tid, g.user["id"], body.get("studyTopicId") or None, title, subject_name, scheduled_date, est_mins, priority),
    )
    task = query_one("SELECT * FROM revision_tasks WHERE id = ?", (tid,))
    return jsonify({"task": task}), 201


@planner_bp.post("/tasks/<task_id>/complete")
@require_auth
def complete_task(task_id: str):
    task = query_one("SELECT * FROM revision_tasks WHERE id = ? AND user_id = ?", (task_id, g.user["id"]))
    if not task:
        return jsonify({"error": "Revision task not found."}), 404

    body = request.get_json(silent=True) or {}
    confidence = clamp_int(body.get("confidenceLevel"), 1, 5, 4)
    recall_score = body.get("recallScorePct")
    recall_pct = float(max(0, min(100, float(recall_score)))) if recall_score is not None else float(confidence * 20)

    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    execute_sql(
        "UPDATE revision_tasks SET status='completed', completed_at=?, recall_score_pct=? WHERE id=?",
        (now_str, recall_pct, task["id"]),
    )

    next_scheduled_date = None
    next_interval_days = None
    updated_retention_pct = round(max(10.0, min(99.0, recall_pct)))

    if task.get("study_topic_id"):
        topic = query_one("SELECT * FROM study_topics WHERE id = ?", (task["study_topic_id"],))
        if topic:
            strategy = topic.get("revision_strategy") or task.get("strategy_type") or "adaptive_spaced"
            if strategy == "fixed_interval":
                next_interval = 3
                new_ease = task.get("ease_factor") or 2.5
                reason_txt = "Fixed-interval A/B schedule (+3 days)"
            else:
                q = confidence
                new_ease = max(1.3, (task.get("ease_factor") or 2.5) + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
                next_interval = 1 if q < 3 else max(2, round((task.get("interval_days") or 1) * new_ease))
                reason_txt = f"SM-2 adaptive cycle (+{next_interval} days after confidence {confidence}/5)"

            next_date = _add_days(_today_str(), next_interval)
            next_scheduled_date = next_date
            next_interval_days = next_interval
            baseline_r = topic.get("baseline_recall_pct") if topic.get("baseline_recall_pct") is not None else recall_pct

            execute_sql(
                """UPDATE study_topics
                   SET total_study_minutes = total_study_minutes + ?,
                       revision_count = revision_count + 1,
                       confidence_level = ?,
                       last_studied_at = ?,
                       next_revision_at = ?,
                       baseline_recall_pct = COALESCE(baseline_recall_pct, ?),
                       latest_recall_pct = ?,
                       status = CASE WHEN ? >= 4 AND revision_count >= 2 THEN 'mastered' ELSE status END,
                       updated_at = datetime('now')
                   WHERE id = ?""",
                (task["estimated_minutes"], confidence, now_str, next_date, baseline_r, recall_pct, confidence, topic["id"]),
            )
            if has_consent(g.user["id"], "data_collection_consent"):
                execute_sql(
                    """INSERT INTO study_sessions (id, user_id, study_topic_id, subject_id, duration_minutes, confidence_level, difficulty, session_type, notes)
                       VALUES (?, ?, ?, ?, ?, ?, ?, 'revision', ?)""",
                    (
                        new_id(),
                        g.user["id"],
                        topic["id"],
                        topic["subject_id"],
                        task["estimated_minutes"],
                        confidence,
                        topic["difficulty"],
                        f"Completed planned revision: {task['title']} (recall={recall_pct:.0f}%)",
                    ),
                )
            if has_consent(g.user["id"], "ab_testing_consent"):
                execute_sql(
                    """UPDATE ab_experiments
                       SET baseline_recall_pct = COALESCE(baseline_recall_pct, ?),
                           latest_recall_pct = ?,
                           recall_delta_pct = ? - COALESCE(baseline_recall_pct, ?),
                           completed_revisions = completed_revisions + 1
                       WHERE user_id = ? AND study_topic_id = ?""",
                    (baseline_r, recall_pct, recall_pct, baseline_r, g.user["id"], topic["id"]),
                )

            # Recompute and persist updated ML + Ebbinghaus retention score right after revision
            try:
                built = build_topic_features_for_user(g.user["id"])
                target_rows = [r for r in built["featureRows"] if r["study_topic_id"] == topic["id"]]
                if target_rows:
                    thresholds = get_user_thresholds(g.user["id"])
                    ml_res = predict_retention(target_rows, built["historicalObservations"], thresholds=thresholds)
                    pred_row = (ml_res.get("predictions") or [None])[0]
                    if pred_row:
                        updated_retention_pct = round(float(pred_row.get("blended_retention_pct", updated_retention_pct)), 1)
                        execute_sql(
                            """INSERT INTO retention_predictions
                               (id, user_id, study_topic_id, topic_title, baseline_retention_pct, ml_retention_pct, blended_retention_pct, risk_category, recommended_revision_date, reasons_json, model_version)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                            (
                                new_id(),
                                g.user["id"],
                                topic["id"],
                                pred_row.get("title") or topic["title"],
                                float(pred_row.get("baseline_retention_pct", updated_retention_pct)),
                                float(pred_row.get("ml_retention_pct", updated_retention_pct)),
                                float(updated_retention_pct),
                                pred_row.get("risk_category") or ("Low risk" if updated_retention_pct >= 75 else "Medium risk"),
                                next_date,
                                json.dumps(pred_row.get("reasons") or [reason_txt]),
                                str((ml_res.get("modelMetrics") or {}).get("version") or "ebbinghaus-sm2"),
                            ),
                        )
            except Exception:
                updated_retention_pct = round(max(15.0, min(98.0, (confidence * 14.0) + (recall_pct * 0.25))), 1)

            execute_sql(
                """INSERT INTO revision_tasks (id, user_id, study_topic_id, title, subject_name, scheduled_date, estimated_minutes, priority, status, interval_days, ease_factor, retention_at_schedule, reason, strategy_type)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)""",
                (
                    new_id(),
                    g.user["id"],
                    topic["id"],
                    task["title"],
                    task["subject_name"],
                    next_date,
                    max(15, task["estimated_minutes"] - 5),
                    "high" if confidence <= 2 else "low",
                    next_interval,
                    round(new_ease, 2),
                    updated_retention_pct,
                    reason_txt,
                    strategy,
                ),
            )

    execute_sql("UPDATE users SET xp = xp + 20 WHERE id = ?", (g.user["id"],))
    return jsonify(
        {
            "ok": True,
            "xpEarned": 20,
            "recallScorePct": recall_pct,
            "updatedRetentionPct": updated_retention_pct,
            "nextScheduledDate": next_scheduled_date,
            "nextIntervalDays": next_interval_days,
        }
    )


@planner_bp.post("/tasks/<task_id>/reschedule")
@require_auth
def reschedule_task(task_id: str):
    task = query_one("SELECT * FROM revision_tasks WHERE id = ? AND user_id = ?", (task_id, g.user["id"]))
    if not task:
        return jsonify({"error": "Revision task not found."}), 404

    body = request.get_json(silent=True) or {}
    raw_date = body.get("scheduledDate") or ""
    new_date = raw_date if re.match(r"^\d{4}-\d{2}-\d{2}$", raw_date) else _add_days(_today_str(), 1)
    execute_sql("UPDATE revision_tasks SET scheduled_date = ? WHERE id = ?", (new_date, task["id"]))
    return jsonify({"ok": True, "scheduledDate": new_date})


@planner_bp.post("/smart-reschedule")
@require_auth
def smart_reschedule():
    user = query_one("SELECT daily_time_minutes FROM users WHERE id = ?", (g.user["id"],))
    daily_limit = max(15, (user.get("daily_time_minutes") if user else None) or 45)
    today_str = _today_str()

    pending = query_all(
        """SELECT * FROM revision_tasks WHERE user_id = ? AND status = 'pending'
           ORDER BY CASE priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, scheduled_date ASC""",
        (g.user["id"],),
    )

    day_load: dict[str, int] = {}
    moved_count = 0
    with transaction() as conn:
        for t in pending:
            dt = today_str if t["scheduled_date"] < today_str else t["scheduled_date"]
            guard = 0
            while day_load.get(dt, 0) + t["estimated_minutes"] > daily_limit and guard < 21:
                dt = _add_days(dt, 1)
                guard += 1
            day_load[dt] = day_load.get(dt, 0) + t["estimated_minutes"]
            if dt != t["scheduled_date"]:
                conn.execute("UPDATE revision_tasks SET scheduled_date = ? WHERE id = ?", (dt, t["id"]))
                moved_count += 1

    return jsonify({"ok": True, "movedCount": moved_count, "dailyLimitMinutes": daily_limit})
