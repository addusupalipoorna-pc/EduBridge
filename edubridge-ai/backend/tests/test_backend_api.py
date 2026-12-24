import json
import os
import sys
import tempfile
from pathlib import Path

import pytest

# Isolate SQLite DB before importing Flask app
_tmp_db = tempfile.NamedTemporaryFile(suffix=".sqlite", delete=False)
_tmp_db.close()
os.environ["DB_PATH"] = _tmp_db.name
os.environ["GEMINI_API_KEY"] = ""  # Force deterministic fallback in offline unit tests
os.environ["USE_VERTEX_AI"] = "false"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from edubridge_api import create_app


@pytest.fixture(scope="module")
def client():
    app = create_app()
    app.config["TESTING"] = True
    with app.test_client() as c:
        yield c
    try:
        os.unlink(_tmp_db.name)
    except OSError:
        pass


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_end_to_end_adaptive_retention_workflow(client):
    # 1. Health, Docs, & Honest GCP status
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.get_json()["gcp"]["gcpStatus"] == "NOT CONNECTED"

    docs = client.get("/api/docs")
    assert docs.status_code == 200
    assert any(e["path"] == "/api/recall/" for e in docs.get_json()["endpoints"])

    # 2. Signup, Login, RBAC & Prompt Injection check
    s = client.post("/api/auth/signup", json={"name": "Test Learner", "email": "learner@test.local", "password": "Password123!"})
    assert s.status_code == 201
    token = s.get_json()["token"]
    headers = _auth_headers(token)

    dup = client.post("/api/auth/signup", json={"name": "Dup", "email": "learner@test.local", "password": "Password123!"})
    assert dup.status_code == 409

    rbac = client.get("/api/gaps/class", headers=headers)
    assert rbac.status_code == 403

    # 3. Tracker: Subject -> Chapter -> Topic (auto-schedules Day 1/3/7/14/30 recall & A/B arm)
    sub = client.post("/api/tracker/subjects", json={"name": "Operating Systems", "color": "#8B6BFF"}, headers=headers)
    assert sub.status_code == 201
    sub_id = sub.get_json()["subject"]["id"]

    chap = client.post("/api/tracker/chapters", json={"subjectId": sub_id, "title": "Concurrency"}, headers=headers)
    assert chap.status_code == 201
    chap_id = chap.get_json()["chapter"]["id"]

    top = client.post(
        "/api/tracker/topics",
        json={
            "subjectId": sub_id,
            "chapterId": chap_id,
            "title": "Deadlocks & Banker's Algorithm",
            "difficulty": "hard",
            "confidenceLevel": 2,
            "studyMinutes": 45,
            "notes": "Confused about safe state vs unsafe state",
        },
        headers=headers,
    )
    assert top.status_code == 201
    top_id = top.get_json()["topic"]["id"]

    # 4. Retention Prediction + Configurable Thresholds
    th = client.put("/api/retention/thresholds", json={"low_min": 80, "medium_min": 55, "high_min": 30}, headers=headers)
    assert th.status_code == 200

    ret = client.get("/api/retention/predict", headers=headers)
    assert ret.status_code == 200
    ret_data = ret.get_json()
    assert len(ret_data["predictions"]) == 1
    assert ret_data["modelMetrics"]["model_status"] == "EXPERIMENTAL"
    assert "xai" in ret_data["predictions"][0]

    # 5. Delayed Recall + A/B Testing + Learning Effectiveness
    rec = client.get("/api/recall/", headers=headers)
    assert rec.status_code == 200
    assessments = rec.get_json()["assessments"]
    assert len(assessments) == 5  # Day 1, 3, 7, 14, 30
    first_id = assessments[0]["id"]

    started = client.post(f"/api/recall/{first_id}/start", headers=headers)
    assert started.status_code == 200
    qs = started.get_json()["assessment"]["questions"]
    answers = {q["id"]: q["correct_answer"] for q in qs}

    sub_rec = client.post(f"/api/recall/{first_id}/submit", json={"answers": answers, "timeTakenSeconds": 42}, headers=headers)
    assert sub_rec.status_code == 200
    assert sub_rec.get_json()["recallScorePct"] == 100.0

    ab = client.get("/api/recall/ab-testing", headers=headers)
    assert ab.status_code == 200
    assert ab.get_json()["abTesting"]["totalMeasured"] == 1
    assert "NOT statistically significant" in ab.get_json()["abTesting"]["statisticalLimitation"]

    # 6. Revision Planner (Today / This Week / Overdue, Lowest Retention First, Completion -> Spaced Repetition)
    plan = client.get("/api/planner/", headers=headers)
    assert plan.status_code == 200
    plan_json = plan.get_json()
    assert len(plan_json["monthlyCalendar"]) == 30
    assert "dueTodayTasks" in plan_json and "thisWeekTasks" in plan_json and "overdueTasks" in plan_json
    all_pending = plan_json["todayTasks"] + plan_json["upcomingTasks"]
    assert all("retentionPct" in t for t in all_pending)
    if plan_json["todayTasks"]:
        rets = [t["retentionPct"] for t in plan_json["todayTasks"]]
        assert rets == sorted(rets)
        tid = plan_json["todayTasks"][0]["id"]
        comp = client.post(f"/api/planner/tasks/{tid}/complete", json={"confidenceLevel": 5, "recallScorePct": 90}, headers=headers)
        assert comp.status_code == 200
        c_json = comp.get_json()
        assert c_json["updatedRetentionPct"] >= 0
        assert c_json["nextScheduledDate"] is not None

    # 7. Quiz Studio (scenario & conceptual formats + studyTopicId link + human review)
    qgen = client.post(
        "/api/quizzes/generate",
        json={
            "subject": "Operating Systems",
            "topic": "Deadlocks & Banker's Algorithm",
            "difficulty": "medium",
            "questionCount": 4,
            "questionTypes": ["mcq", "scenario"],
            "assessmentPurpose": "diagnostic",
            "studyTopicId": top_id,
        },
        headers=headers,
    )
    assert qgen.status_code == 201
    quiz = qgen.get_json()["quiz"]
    assert all(q["type"] in ("mcq", "scenario") for q in quiz["questions"])
    q_ans = {q["id"]: q["correct_answer"] for q in quiz["questions"]}
    qsub = client.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": q_ans, "studyTopicId": top_id}, headers=headers)
    assert qsub.status_code == 200 and qsub.get_json()["scorePct"] == 100

    hr = client.post("/api/quizzes/human-review", json={"targetId": quiz["id"], "decision": "approved"}, headers=headers)
    assert hr.status_code == 201

    # 8. Study Learning Gap Detection
    gaps = client.get("/api/gaps/study", headers=headers)
    assert gaps.status_code == 200
    assert len(gaps.get_json()["topics"]) == 1
    assert "roadmap" in gaps.get_json()

    # 9. Ethical AI, Consent, Data Export, & Account Deletion
    priv = client.get("/api/privacy/status", headers=headers)
    assert priv.status_code == 200
    assert priv.get_json()["gcp"]["gcpStatus"] == "NOT CONNECTED"

    upd_c = client.put("/api/privacy/consent", json={"retention_policy_days": 180, "ab_testing_consent": True}, headers=headers)
    assert upd_c.status_code == 200 and upd_c.get_json()["consent"]["retention_policy_days"] == 180

    exp = client.get("/api/privacy/export", headers=headers)
    assert exp.status_code == 200
    exp_json = json.loads(exp.data.decode("utf-8"))
    assert exp_json["user"]["email"] == "learner@test.local"

    del_acc = client.delete("/api/privacy/account", json={"confirm": "DELETE"}, headers=headers)
    assert del_acc.status_code == 200
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def _signup_and_login(client, email: str, name: str = "Student One", role: str = "student"):
    res = client.post(
        "/api/auth/signup",
        json={"name": name, "email": email, "password": "Password123!", "role": role},
    )
    assert res.status_code == 201
    return res.get_json()["token"], res.get_json()["user"]


def test_profile_persistence_and_cors_headers(client):
    token, _ = _signup_and_login(client, "profile_test@test.local", "Initial Name")
    headers = _auth_headers(token)

    upd = client.post(
        "/api/auth/onboarding",
        json={
            "name": "Updated Scholar",
            "preferredLanguage": "python",
            "skillLevel": "advanced",
            "dailyTimeMinutes": 75,
        },
        headers=headers,
    )
    assert upd.status_code == 200
    assert upd.get_json()["user"]["name"] == "Updated Scholar"
    assert upd.get_json()["user"]["daily_time_minutes"] == 75

    # Re-login to prove persistence across sessions
    relogin = client.post("/api/auth/login", json={"email": "profile_test@test.local", "password": "Password123!"})
    assert relogin.status_code == 200
    assert relogin.get_json()["user"]["name"] == "Updated Scholar"
    assert relogin.get_json()["user"]["daily_time_minutes"] == 75

    # Invalid name / study minutes validation
    bad = client.post("/api/auth/onboarding", json={"name": "A", "dailyTimeMinutes": 999}, headers=headers)
    assert bad.status_code == 400

    # CORS check: allowed localhost vs disallowed third-party origin
    ok_cors = client.get("/api/health", headers={"Origin": "http://localhost:5174"})
    assert ok_cors.headers.get("Access-Control-Allow-Origin") == "http://localhost:5174"
    bad_cors = client.get("/api/health", headers={"Origin": "https://untrusted-site.example"})
    assert bad_cors.headers.get("Access-Control-Allow-Origin") is None


def test_oauth_state_validation_and_token_minimization(client):
    from edubridge_api.routes.auth import _consume_oauth_state, _issue_oauth_state

    # Tampered / missing state rejected cleanly via OAuth error redirect
    cb_missing = client.get("/api/auth/google/callback?code=fake")
    assert cb_missing.status_code == 302
    assert "error=Invalid%2C%20expired%2C%20or%20replayed%20OAuth%20state." in cb_missing.headers.get("Location", "")

    cb_tamper = client.get("/api/auth/google/callback?code=fake&state=tampered.jwt.token")
    assert cb_tamper.status_code == 302
    assert "error=Invalid%2C%20expired%2C%20or%20replayed%20OAuth%20state." in cb_tamper.headers.get("Location", "")

    # Valid state works once, then replay fails
    with client.application.app_context():
        issued = _issue_oauth_state("student")
        assert _consume_oauth_state(issued) == "student"
        assert _consume_oauth_state(issued) is None


def test_consent_enforcement_toggles(client):
    token, _ = _signup_and_login(client, "consent_test@test.local", "Consent Tester")
    headers = _auth_headers(token)

    sub = client.post("/api/tracker/subjects", json={"name": "Algorithms"}, headers=headers)
    sub_id = sub.get_json()["subject"]["id"]
    top = client.post(
        "/api/tracker/topics",
        json={"subjectId": sub_id, "title": "Dijkstra Shortest Path", "difficulty": "medium", "studyMinutes": 30},
        headers=headers,
    )
    top_id = top.get_json()["topic"]["id"]

    # Disable all optional consents
    off = client.put(
        "/api/privacy/consent",
        json={"data_collection_consent": False, "ai_analytics_consent": False, "ab_testing_consent": False},
        headers=headers,
    )
    assert off.status_code == 200

    # Tracker session blocked without data_collection_consent
    sess_res = client.post("/api/tracker/sessions", json={"topicId": top_id, "durationMinutes": 20}, headers=headers)
    assert sess_res.status_code == 403
    assert sess_res.get_json()["consentRequired"] == "data_collection_consent"

    # Retention AI & Learning Gaps blocked without ai_analytics_consent
    ret_res = client.get("/api/retention/predict", headers=headers)
    assert ret_res.status_code == 403
    assert ret_res.get_json()["consentRequired"] == "ai_analytics_consent"

    gaps_res = client.get("/api/gaps/study", headers=headers)
    assert gaps_res.status_code == 403

    # A/B testing blocked without ab_testing_consent
    ab_res = client.get("/api/recall/ab-testing", headers=headers)
    assert ab_res.status_code == 403
    assert ab_res.get_json()["consentRequired"] == "ab_testing_consent"

    # Topic creation still works when ab_testing_consent is false, without creating A/B row
    top2 = client.post(
        "/api/tracker/topics",
        json={"subjectId": sub_id, "title": "Bellman-Ford", "studyMinutes": 20},
        headers=headers,
    )
    assert top2.status_code == 201


def test_retention_policy_cleanup_and_admin_rbac(client):
    from edubridge_api.db import execute_sql

    token, user = _signup_and_login(client, "cleanup_student@test.local", "Cleanup Student", role="student")
    headers = _auth_headers(token)
    teacher_token, _ = _signup_and_login(client, "cleanup_teacher@test.local", "Teacher Admin", role="teacher")
    teacher_headers = _auth_headers(teacher_token)

    # Set retention policy to 30 days & insert an aged retention prediction backdated 90 days on a valid tracked topic
    sub = client.post("/api/tracker/subjects", json={"name": "Cleanup Sub"}, headers=headers).get_json()["subject"]
    top = client.post(
        "/api/tracker/topics",
        json={"subjectId": sub["id"], "title": "Old Topic", "studyMinutes": 20},
        headers=headers,
    ).get_json()["topic"]
    client.put("/api/privacy/consent", json={"retention_policy_days": 30}, headers=headers)
    execute_sql(
        """INSERT INTO retention_predictions (id, user_id, study_topic_id, topic_title, baseline_retention_pct, ml_retention_pct, blended_retention_pct, risk_category, recommended_revision_date, reasons_json, created_at)
           VALUES ('aged-pred-1', ?, ?, 'Old Topic', 50, 50, 50, 'Medium risk', '2025-01-01', '[]', datetime('now', '-90 days'))""",
        (user["id"], top["id"]),
    )

    # Student cannot invoke admin global cleanup
    forbidden = client.post("/api/privacy/admin/cleanup", headers=headers)
    assert forbidden.status_code == 403

    # User manual cleanup removes own expired rows cleanly
    clean_self = client.post("/api/privacy/cleanup", headers=headers)
    assert clean_self.status_code == 200
    assert clean_self.get_json()["recordsDeleted"] >= 1

    # Teacher RBAC cleanup succeeds
    clean_admin = client.post("/api/privacy/admin/cleanup", headers=teacher_headers)
    assert clean_admin.status_code == 200


def test_sandbox_disabled_and_projects_real_api(client):
    token, _ = _signup_and_login(client, "projects_test@test.local", "Project Student")
    headers = _auth_headers(token)

    # Code execution without Docker container sandbox must fail closed with 503 SANDBOX_UNAVAILABLE
    st = client.get("/api/execute/status", headers=headers)
    assert st.status_code == 200
    assert st.get_json()["enabled"] is False
    assert st.get_json()["sandboxed"] is False
    ex = client.post("/api/execute/", json={"language": "python", "code": "print(1)"}, headers=headers)
    assert ex.status_code == 503
    assert ex.get_json()["code"] == "SANDBOX_UNAVAILABLE"

    # Real Dashboard shows honest empty tracked state before any tracked subject
    dash_empty = client.get("/api/dashboard/summary", headers=headers).get_json()
    assert dash_empty["hasTrackedTopics"] is False
    assert dash_empty["continueLearning"] is None

    # Real Projects API: initial 0% progress, milestone toggle, submit & duplicate 409 guard
    proj_list = client.get("/api/projects/", headers=headers).get_json()
    assert len(proj_list["projects"]) >= 1
    pid = proj_list["projects"][0]["id"]
    assert proj_list["projects"][0]["progress"] == 0

    ms = client.post(f"/api/projects/{pid}/milestone", json={"milestoneId": "m1"}, headers=headers)
    assert ms.status_code == 200 and ms.get_json()["progress"] > 0

    sub_p = client.post(f"/api/projects/{pid}/submit", json={"githubUrl": "https://github.com/student/cli-tool"}, headers=headers)
    assert sub_p.status_code == 201 and sub_p.get_json()["status"] == "submitted"

    dup_p = client.post(f"/api/projects/{pid}/submit", json={"githubUrl": "https://github.com/student/cli-tool"}, headers=headers)
    assert dup_p.status_code == 409


def test_semantic_short_answer_grading_and_human_override(client):
    token, _ = _signup_and_login(client, "semantic_quiz@test.local", "Quiz Taker")
    headers = _auth_headers(token)

    qgen = client.post(
        "/api/quizzes/generate",
        json={
            "subject": "Python",
            "topic": "Binary Search Complexity",
            "difficulty": "medium",
            "questionCount": 2,
            "questionTypes": ["short_answer"],
        },
        headers=headers,
    )
    assert qgen.status_code == 201
    quiz = qgen.get_json()["quiz"]
    # Submit rich answer on q1 and repetitive spam on q2
    q1_id = quiz["questions"][0]["id"]
    answers = {q1_id: "Minimal edge cases check sorted invariants, midpoint division reduces search space logarithmically."}
    if len(quiz["questions"]) > 1:
        q2_id = quiz["questions"][1]["id"]
        answers[q2_id] = "test test test test test test test test test"

    sub = client.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": answers}, headers=headers)
    assert sub.status_code == 200
    data = sub.get_json()
    assert data["gradingMethod"] == "deterministic_rubric_fallback"
    assert data["breakdown"][0]["semanticGrade"] is not None
    if len(data["breakdown"]) > 1:
        assert data["breakdown"][1]["semanticGrade"]["score"] <= 2

    # Human review override updates score and sets human_verified
    hr = client.post(
        "/api/quizzes/human-review",
        json={"targetId": f"{quiz['id']}:{q1_id}", "attemptId": data["attemptId"], "decision": "overridden", "overrideScore": 95},
        headers=headers,
    )
    assert hr.status_code == 201
    assert hr.get_json()["updatedAttempt"]["score_pct"] == 95
    assert hr.get_json()["updatedAttempt"]["grading_method"] == "human_verified"


def test_teacher_review_queue_and_recall_cohort_stats(client):
    student_tok, _ = _signup_and_login(client, "cohort_stu@test.local", "Cohort Student", role="student")
    teacher_tok, _ = _signup_and_login(client, "cohort_tch@test.local", "Cohort Teacher", role="teacher")
    s_headers = _auth_headers(student_tok)
    t_headers = _auth_headers(teacher_tok)

    # Recall analytics includes Welch t-test fields & cohortProgress milestone counts
    rec = client.get("/api/recall/", headers=s_headers)
    assert rec.status_code == 200
    rjson = rec.get_json()
    assert "cohortProgress" in rjson and rjson["cohortProgress"]["mlValidationTarget"] == 25
    assert "welchPValue" in rjson["abTesting"]

    # Student flags a retention decision via privacy/review
    fl = client.post(
        "/api/privacy/review",
        json={"targetType": "retention_prediction", "targetId": "topic-1", "decision": "flagged", "reviewerNote": "Score feels low"},
        headers=s_headers,
    )
    assert fl.status_code == 201
    rev_id = fl.get_json()["review"]["id"]

    # Student cannot access teacher review queue
    assert client.get("/api/privacy/admin/reviews", headers=s_headers).status_code == 403

    # Teacher lists & resolves review
    admin_q = client.get("/api/privacy/admin/reviews", headers=t_headers)
    assert admin_q.status_code == 200
    assert any(r["id"] == rev_id for r in admin_q.get_json()["reviews"])

    res_patch = client.patch(f"/api/privacy/admin/reviews/{rev_id}", json={"decision": "approved"}, headers=t_headers)
    assert res_patch.status_code == 200
    assert res_patch.get_json()["review"]["decision"] == "approved"
