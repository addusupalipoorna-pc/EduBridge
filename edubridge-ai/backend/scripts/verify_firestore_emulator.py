"""
Automated Firebase Emulator Security Rules Verification (Auth + Firestore Emulators).
Runs locally against `firestore.rules` with zero cloud mutation and zero SQLite migration.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import requests

PROJECT_ID = "edu-bridge-ai-180e3"
AUTH_EMU = os.getenv("FIREBASE_AUTH_EMULATOR_HOST", "127.0.0.1:9099")
FS_EMU = os.getenv("FIRESTORE_EMULATOR_HOST", "127.0.0.1:8080")


def _signup_emu_user(email: str, password: str = "Password123!") -> tuple[str, str]:
    r = requests.post(
        f"http://{AUTH_EMU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key",
        json={"email": email, "password": password, "returnSecureToken": True},
        timeout=10,
    )
    r.raise_for_status()
    data = r.json()
    return data["localId"], data["idToken"]


def _fs_rest_url(doc_path: str) -> str:
    return f"http://{FS_EMU}/v1/projects/{PROJECT_ID}/databases/(default)/documents/{doc_path}"


def _fs_write(doc_path: str, fields: dict, id_token: str | None = None) -> requests.Response:
    headers = {"Authorization": f"Bearer {id_token}"} if id_token else {}
    return requests.patch(_fs_rest_url(doc_path), json={"fields": fields}, headers=headers, timeout=10)


def _fs_read(doc_path: str, id_token: str | None = None) -> requests.Response:
    headers = {"Authorization": f"Bearer {id_token}"} if id_token else {}
    return requests.get(_fs_rest_url(doc_path), headers=headers, timeout=10)


def _fs_list(collection: str, id_token: str | None = None) -> requests.Response:
    headers = {"Authorization": f"Bearer {id_token}"} if id_token else {}
    return requests.get(_fs_rest_url(collection), headers=headers, timeout=10)


def _fs_delete(doc_path: str, id_token: str | None = None) -> requests.Response:
    headers = {"Authorization": f"Bearer {id_token}"} if id_token else {}
    return requests.delete(_fs_rest_url(doc_path), headers=headers, timeout=10)


def run_security_suite() -> dict:
    uid_a, tok_a = _signup_emu_user("student_a_emu@test.local")
    uid_b, tok_b = _signup_emu_user("student_b_emu@test.local")

    # Also test Firebase Auth custom claim token minted via Admin Emulator or unsigned test check
    cases: list[dict] = []

    def check(name: str, condition: bool, detail: str = ""):
        cases.append({"test": name, "passed": bool(condition), "detail": detail})
        if not condition:
            raise AssertionError(f"FAILED security test [{name}]: {detail}")

    # 1. Default deny & Unauthenticated denial
    r_unauth_user = _fs_read(f"users/{uid_a}", None)
    r_unauth_write = _fs_write("learning_progress/unauth_1", {"user_id": {"stringValue": uid_a}}, None)
    r_unauth_unknown = _fs_write("arbitrary_collection/doc1", {"foo": {"stringValue": "bar"}}, tok_a)
    check("1. Unauthenticated read on users denied", r_unauth_user.status_code == 403, f"HTTP {r_unauth_user.status_code}")
    check("2. Unauthenticated write on learning_progress denied", r_unauth_write.status_code == 403, f"HTTP {r_unauth_write.status_code}")
    check("3. Default-deny blocks unknown collections for signed-in users", r_unauth_unknown.status_code == 403, f"HTTP {r_unauth_unknown.status_code}")

    # 2. Prevent ADMIN escalation, UID spoofing, and forged XP on user create
    r_admin = _fs_write(
        f"users/{uid_a}",
        {"uid": {"stringValue": uid_a}, "email": {"stringValue": "student_a_emu@test.local"}, "role": {"stringValue": "ADMIN"}},
        tok_a,
    )
    r_uid_spoof = _fs_write(
        f"users/{uid_a}",
        {"uid": {"stringValue": uid_b}, "email": {"stringValue": "student_a_emu@test.local"}, "role": {"stringValue": "student"}},
        tok_a,
    )
    r_xp_forge = _fs_write(
        f"users/{uid_a}",
        {"uid": {"stringValue": uid_a}, "email": {"stringValue": "student_a_emu@test.local"}, "role": {"stringValue": "student"}, "xp": {"integerValue": "5000"}},
        tok_a,
    )
    check("4. Student cannot create profile with role='ADMIN'", r_admin.status_code == 403, f"HTTP {r_admin.status_code}")
    check("5. Student cannot create profile with spoofed uid", r_uid_spoof.status_code == 403, f"HTTP {r_uid_spoof.status_code}")
    check("6. Student cannot forge XP on profile create", r_xp_forge.status_code == 403, f"HTTP {r_xp_forge.status_code}")

    # 3. Valid student profile create, read, permitted update, list prevention, delete prevention
    r_ok_create = _fs_write(
        f"users/{uid_a}",
        {
            "uid": {"stringValue": uid_a},
            "email": {"stringValue": "student_a_emu@test.local"},
            "role": {"stringValue": "student"},
            "name": {"stringValue": "Student A"},
            "daily_time_minutes": {"integerValue": "30"},
        },
        tok_a,
    )
    r_ok_get = _fs_read(f"users/{uid_a}", tok_a)
    r_list_users = _fs_list("users", tok_a)
    r_ok_update = _fs_write(
        f"users/{uid_a}",
        {
            "uid": {"stringValue": uid_a},
            "email": {"stringValue": "student_a_emu@test.local"},
            "role": {"stringValue": "student"},
            "name": {"stringValue": "Student A Updated"},
            "daily_time_minutes": {"integerValue": "45"},
        },
        tok_a,
    )
    r_self_del = _fs_delete(f"users/{uid_a}", tok_a)
    check("7. Owner can create valid student profile", r_ok_create.status_code == 200, r_ok_create.text)
    check("8. Owner can read own profile", r_ok_get.status_code == 200, f"HTTP {r_ok_get.status_code}")
    check("9. Student cannot list all users", r_list_users.status_code == 403, f"HTTP {r_list_users.status_code}")
    check("10. Owner can update permitted profile fields", r_ok_update.status_code == 200, r_ok_update.text)
    check("11. Student cannot delete user profile doc directly", r_self_del.status_code == 403, f"HTTP {r_self_del.status_code}")

    # 4. Tampering blocked on update: role, email_verified, xp, out-of-range bounds
    r_esc = _fs_write(
        f"users/{uid_a}",
        {"uid": {"stringValue": uid_a}, "email": {"stringValue": "student_a_emu@test.local"}, "role": {"stringValue": "ADMIN"}, "name": {"stringValue": "Student A"}},
        tok_a,
    )
    r_ev = _fs_write(
        f"users/{uid_a}",
        {"uid": {"stringValue": uid_a}, "email": {"stringValue": "student_a_emu@test.local"}, "role": {"stringValue": "student"}, "email_verified": {"booleanValue": True}},
        tok_a,
    )
    r_bad_mins = _fs_write(
        f"users/{uid_a}",
        {"uid": {"stringValue": uid_a}, "email": {"stringValue": "student_a_emu@test.local"}, "role": {"stringValue": "student"}, "daily_time_minutes": {"integerValue": "9999"}},
        tok_a,
    )
    check("12. Student cannot escalate own role to ADMIN on update", r_esc.status_code == 403, f"HTTP {r_esc.status_code}")
    check("13. Student cannot modify email_verified on update", r_ev.status_code == 403, f"HTTP {r_ev.status_code}")
    check("14. Profile update validates daily_time_minutes bounds [10..480]", r_bad_mins.status_code == 403, f"HTTP {r_bad_mins.status_code}")

    # 5. Courses, Learning Progress, Retention Records, Revision Schedules, Quizzes, Quiz Attempts, Learning Gaps, Notification Preferences
    r_cat_bad = _fs_write(
        "courses/cat_1",
        {"user_id": {"stringValue": uid_a}, "kind": {"stringValue": "catalog_topic"}, "name": {"stringValue": "Fake Catalog"}},
        tok_a,
    )
    r_sub_ok = _fs_write(
        "courses/sub_a_1",
        {"user_id": {"stringValue": uid_a}, "kind": {"stringValue": "subject"}, "name": {"stringValue": "Algorithms"}},
        tok_a,
    )
    r_lp_ok = _fs_write(
        "learning_progress/lp_a_1",
        {"user_id": {"stringValue": uid_a}, "kind": {"stringValue": "study_topic"}, "confidence_level": {"integerValue": "4"}},
        tok_a,
    )
    r_ret_ok = _fs_write(
        "retention_records/ret_a_1",
        {"user_id": {"stringValue": uid_a}, "kind": {"stringValue": "prediction"}, "blended_retention_pct": {"doubleValue": 78.5}},
        tok_a,
    )
    r_rev_ok = _fs_write(
        "revision_schedules/rev_a_1",
        {"user_id": {"stringValue": uid_a}, "title": {"stringValue": "Binary Search"}, "status": {"stringValue": "pending"}, "estimated_minutes": {"integerValue": "25"}},
        tok_a,
    )
    r_qz_pub_bad = _fs_write(
        "quizzes/qz_bad",
        {"user_id": {"stringValue": uid_a}, "topic": {"stringValue": "Trees"}, "is_public": {"booleanValue": True}},
        tok_a,
    )
    r_qz_ok = _fs_write(
        "quizzes/qz_a_1",
        {"user_id": {"stringValue": uid_a}, "topic": {"stringValue": "Trees"}, "difficulty": {"stringValue": "medium"}, "question_count": {"integerValue": "5"}, "is_public": {"booleanValue": False}},
        tok_a,
    )
    r_qa_bad = _fs_write(
        "quiz_attempts/qa_bad",
        {"user_id": {"stringValue": uid_a}, "quiz_id": {"stringValue": "qz_a_1"}, "score_pct": {"integerValue": "150"}},
        tok_a,
    )
    r_qa_ok = _fs_write(
        "quiz_attempts/qa_a_1",
        {"user_id": {"stringValue": uid_a}, "quiz_id": {"stringValue": "qz_a_1"}, "score_pct": {"integerValue": "85"}},
        tok_a,
    )
    r_gap_ok = _fs_write(
        "learning_gaps/gap_a_1",
        {"user_id": {"stringValue": uid_a}, "severity": {"stringValue": "high"}, "status": {"stringValue": "active"}},
        tok_a,
    )
    r_np_ok = _fs_write(
        f"notification_preferences/{uid_a}",
        {"user_id": {"stringValue": uid_a}, "daily_reminders": {"booleanValue": True}, "preferred_hour": {"integerValue": "19"}},
        tok_a,
    )
    check("15. Student cannot create shared catalog_topic in courses", r_cat_bad.status_code == 403, f"HTTP {r_cat_bad.status_code}")
    check("16. Owner can create personal subject in courses", r_sub_ok.status_code == 200, r_sub_ok.text)
    check("17. Owner can write learning_progress", r_lp_ok.status_code == 200, r_lp_ok.text)
    check("18. Owner can write retention_records", r_ret_ok.status_code == 200, r_ret_ok.text)
    check("19. Owner can write revision_schedules", r_rev_ok.status_code == 200, r_rev_ok.text)
    check("20. Student cannot mark generated quiz is_public=true", r_qz_pub_bad.status_code == 403, f"HTTP {r_qz_pub_bad.status_code}")
    check("21. Owner can write private quiz", r_qz_ok.status_code == 200, r_qz_ok.text)
    check("22. Out-of-range quiz_attempts score_pct=150 rejected", r_qa_bad.status_code == 403, f"HTTP {r_qa_bad.status_code}")
    check("23. Owner can write valid quiz_attempts", r_qa_ok.status_code == 200, r_qa_ok.text)
    check("24. Owner can write learning_gaps", r_gap_ok.status_code == 200, r_gap_ok.text)
    check("25. Owner can write notification_preferences", r_np_ok.status_code == 200, r_np_ok.text)

    # 6. Cross-student isolation across all private collections (Student B vs Student A)
    cross_targets = [
        ("users", f"users/{uid_a}"),
        ("courses", "courses/sub_a_1"),
        ("learning_progress", "learning_progress/lp_a_1"),
        ("retention_records", "retention_records/ret_a_1"),
        ("revision_schedules", "revision_schedules/rev_a_1"),
        ("quizzes", "quizzes/qz_a_1"),
        ("quiz_attempts", "quiz_attempts/qa_a_1"),
        ("learning_gaps", "learning_gaps/gap_a_1"),
        ("notification_preferences", f"notification_preferences/{uid_a}"),
    ]
    for col, path in cross_targets:
        r_cross = _fs_read(path, tok_b)
        check(f"26.{col}: Cross-student read denied", r_cross.status_code == 403, f"{path} -> HTTP {r_cross.status_code}")

    r_cross_write = _fs_write(
        "quiz_attempts/qa_b_spoof",
        {"user_id": {"stringValue": uid_a}, "quiz_id": {"stringValue": "qz_a_1"}, "score_pct": {"integerValue": "100"}},
        tok_b,
    )
    r_cross_np_write = _fs_write(
        f"notification_preferences/{uid_a}",
        {"user_id": {"stringValue": uid_a}, "daily_reminders": {"booleanValue": False}},
        tok_b,
    )
    check("27. Cross-student quiz_attempt spoof write denied", r_cross_write.status_code == 403, f"HTTP {r_cross_write.status_code}")
    check("28. Cross-student notification_preferences write denied", r_cross_np_write.status_code == 403, f"HTTP {r_cross_np_write.status_code}")

    summary = {
        "totalTests": len(cases),
        "passed": sum(1 for c in cases if c["passed"]),
        "failed": sum(1 for c in cases if not c["passed"]),
        "results": cases,
    }
    print(json.dumps(summary, indent=2))
    return summary


if __name__ == "__main__":
    run_security_suite()
