"""
Firebase Authentication, Account Migration, Firestore Mapping, and FCM Tests (Phase 11).
"""
from __future__ import annotations

import os
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import jwt
import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID

_tmp_db = tempfile.NamedTemporaryFile(suffix=".sqlite", delete=False)
_tmp_db.close()
os.environ["DB_PATH"] = _tmp_db.name
os.environ["GEMINI_API_KEY"] = ""
os.environ["FIREBASE_PROJECT_ID"] = "edu-bridge-ai-180e3"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from edubridge_api import create_app  # noqa: E402
from edubridge_api.db import execute_sql, new_id, query_all  # noqa: E402
from edubridge_api.services import firebase_service, firestore_sync  # noqa: E402


def _generate_test_rsa_cert():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = issuer = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "securetoken.google.com")])
    now = datetime.now(timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(minutes=5))
        .not_valid_after(now + timedelta(days=1))
        .sign(key, hashes.SHA256())
    )
    pem = cert.public_bytes(serialization.Encoding.PEM).decode("utf-8")
    priv_pem = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    return priv_pem, pem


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


def test_firebase_rs256_token_verification_and_account_linking(app_client):
    priv_pem, cert_pem = _generate_test_rsa_cert()
    kid = "test-kid-1"
    project_id = "edu-bridge-ai-180e3"
    now = int(time.time())

    # 1. Pre-existing legacy student account (must NOT be duplicated on Firebase login)
    s = app_client.post(
        "/api/auth/signup",
        json={"name": "Existing Scholar", "email": "migrate_user@test.local", "password": "Password123!"},
    )
    assert s.status_code == 201
    legacy_id = s.get_json()["user"]["id"]

    valid_token = jwt.encode(
        {
            "iss": f"https://securetoken.google.com/{project_id}",
            "aud": project_id,
            "sub": "fb_uid_migrated_001",
            "user_id": "fb_uid_migrated_001",
            "email": "migrate_user@test.local",
            "name": "Existing Scholar",
            "iat": now - 10,
            "auth_time": now - 10,
            "exp": now + 3600,
            "firebase": {"sign_in_provider": "password"},
        },
        priv_pem,
        algorithm="RS256",
        headers={"kid": kid},
    )

    wrong_aud_token = jwt.encode(
        {
            "iss": f"https://securetoken.google.com/{project_id}",
            "aud": "wrong-project",
            "sub": "fb_uid_migrated_001",
            "iat": now - 10,
            "exp": now + 3600,
        },
        priv_pem,
        algorithm="RS256",
        headers={"kid": kid},
    )

    expired_token = jwt.encode(
        {
            "iss": f"https://securetoken.google.com/{project_id}",
            "aud": project_id,
            "sub": "fb_uid_migrated_001",
            "iat": now - 7200,
            "exp": now - 60,
        },
        priv_pem,
        algorithm="RS256",
        headers={"kid": kid},
    )

    with patch.object(firebase_service, "_get_google_securetoken_certs", return_value={kid: cert_pem}):
        # Reject wrong audience & expired token
        with pytest.raises(Exception):
            firebase_service.verify_firebase_id_token(wrong_aud_token)
        with pytest.raises(Exception):
            firebase_service.verify_firebase_id_token(expired_token)

        # Exchange links existing account without creating duplicate and rejects browser role tampering
        exch = app_client.post(
            "/api/auth/firebase/session",
            json={"idToken": valid_token, "role": "ADMIN"},
        )
        assert exch.status_code == 200
        ex_data = exch.get_json()
        assert ex_data["user"]["id"] == legacy_id
        assert ex_data["user"]["firebase_uid"] == "fb_uid_migrated_001"
        assert ex_data["user"]["role"] == "student"  # Never trusts client role="ADMIN"

        with app_client.application.app_context():
            dups = query_all("SELECT id FROM users WHERE email = 'migrate_user@test.local'")
            assert len(dups) == 1

        # Protected API route accepts Firebase ID Token directly via Authorization Bearer
        me_res = app_client.get("/api/auth/me", headers={"Authorization": f"Bearer {valid_token}"})
        assert me_res.status_code == 200
        assert me_res.get_json()["user"]["id"] == legacy_id

        # Invalid Firebase Bearer rejected cleanly
        bad_res = app_client.get("/api/auth/me", headers={"Authorization": f"Bearer {wrong_aud_token}"})
        assert bad_res.status_code == 401


def test_sqlite_to_firestore_snapshot_mapping_and_fcm_preferences(app_client):
    s = app_client.post(
        "/api/auth/signup",
        json={"name": "FCM Scholar", "email": "fcm_user@test.local", "password": "Password123!"},
    )
    assert s.status_code == 201
    tok = s.get_json()["token"]
    uid = s.get_json()["user"]["id"]
    hdrs = {"Authorization": f"Bearer {tok}"}

    # Notification preferences + FCM device registration + reminder check
    pref_get = app_client.get("/api/notifications/preferences", headers=hdrs)
    assert pref_get.status_code == 200
    assert pref_get.get_json()["firebaseMessaging"]["sparkBudgetMode"] is True

    pref_put = app_client.put(
        "/api/notifications/preferences",
        json={"daily_reminders": True, "upcoming_revisions": True, "preferred_hour": 20},
        headers=hdrs,
    )
    assert pref_put.status_code == 200
    assert pref_put.get_json()["preferences"]["preferred_hour"] == 20

    bad_tok = app_client.post("/api/notifications/fcm-token", json={"token": "short"}, headers=hdrs)
    assert bad_tok.status_code == 400

    good_tok = app_client.post(
        "/api/notifications/fcm-token",
        json={"token": "fcm_device_registration_token_example_1234567890"},
        headers=hdrs,
    )
    assert good_tok.status_code == 200 and good_tok.get_json()["deviceCount"] == 1

    # Insert due pending revision task & run local reminder check
    with app_client.application.app_context():
        execute_sql(
            """INSERT INTO revision_tasks (id, user_id, title, subject_name, scheduled_date, estimated_minutes, priority, status)
               VALUES (?, ?, 'Graphs & BFS', 'DSA', '2020-01-01', 20, 'high', 'pending')""",
            (new_id(), uid),
        )
    chk = app_client.post("/api/notifications/check-reminders", headers=hdrs)
    assert chk.status_code == 200 and chk.get_json()["notificationsCreated"] >= 1

    notifs = app_client.get("/api/notifications/", headers=hdrs)
    assert notifs.status_code == 200 and notifs.get_json()["unreadCount"] >= 1

    # Verify all 9 Firestore collections export cleanly from active SQLite DB
    from edubridge_api.db import DB_PATH as ACTIVE_DB_PATH

    snap = firestore_sync.export_all_from_sqlite_path(ACTIVE_DB_PATH)
    assert set(snap.keys()) == set(firestore_sync.REQUIRED_COLLECTIONS)
    assert len(snap["users"]) >= 1
    assert len(snap["revision_schedules"]) >= 1
    assert len(snap["notification_preferences"]) >= 1

    # Spark status check remains honest
    fb_st = firebase_service.get_firebase_status(probe_firestore=False)
    assert fb_st["projectId"] == "edu-bridge-ai-180e3"
    assert fb_st["sparkBudgetMode"] is True


def test_firestore_rules_and_indexes_cover_all_nine_collections():
    import json

    repo_root = BACKEND_ROOT.parent
    rules_text = (repo_root / "firestore.rules").read_text(encoding="utf-8")
    indexes_obj = json.loads((repo_root / "firestore.indexes.json").read_text(encoding="utf-8"))

    # Default deny-all rule present and no open test-mode rules anywhere
    assert "allow read, write: if false;" in rules_text
    assert "allow read, write: if true" not in rules_text

    # Every required collection rule block exists and forbids role escalation / cross-UID access
    for col in firestore_sync.REQUIRED_COLLECTIONS:
        assert f"match /{col}/" in rules_text
    assert "request.resource.data.role == 'student'" in rules_text
    assert "request.resource.data.role == resource.data.role" in rules_text
    assert "request.resource.data.uid == resource.data.uid" in rules_text
    assert "email_verified" in rules_text

    indexed_collections = {idx["collectionGroup"] for idx in indexes_obj.get("indexes", [])}
    assert {
        "courses",
        "learning_progress",
        "retention_records",
        "revision_schedules",
        "quizzes",
        "quiz_attempts",
        "learning_gaps",
    }.issubset(indexed_collections)


def test_github_firebase_auth_new_returning_and_private_email(app_client):
    priv_pem, cert_pem = _generate_test_rsa_cert()
    kid = "gh-kid-1"
    project_id = "edu-bridge-ai-180e3"
    now = int(time.time())

    gh_token_with_email = jwt.encode(
        {
            "iss": f"https://securetoken.google.com/{project_id}",
            "aud": project_id,
            "sub": "fb_uid_github_101",
            "user_id": "fb_uid_github_101",
            "email": "octocat@example.org",
            "name": "Mona Octocat",
            "picture": "https://avatars.githubusercontent.com/u/583231?v=4",
            "iat": now - 10,
            "auth_time": now - 10,
            "exp": now + 3600,
            "firebase": {"sign_in_provider": "github.com"},
        },
        priv_pem,
        algorithm="RS256",
        headers={"kid": kid},
    )

    gh_token_no_email = jwt.encode(
        {
            "iss": f"https://securetoken.google.com/{project_id}",
            "aud": project_id,
            "sub": "fb_uid_github_private_202",
            "user_id": "fb_uid_github_private_202",
            "name": "Private Email Dev",
            "picture": "https://avatars.githubusercontent.com/u/1?v=4",
            "iat": now - 10,
            "auth_time": now - 10,
            "exp": now + 3600,
            "firebase": {"sign_in_provider": "github.com"},
        },
        priv_pem,
        algorithm="RS256",
        headers={"kid": kid},
    )

    with patch.object(firebase_service, "_get_google_securetoken_certs", return_value={kid: cert_pem}):
        # First GitHub login creates single student account with photo URL & provider
        r1 = app_client.post("/api/auth/firebase/session", json={"idToken": gh_token_with_email})
        assert r1.status_code == 200
        u1 = r1.get_json()["user"]
        assert u1["firebase_uid"] == "fb_uid_github_101"
        assert u1["oauth_provider"] == "github.com"
        assert u1["avatar_url"] == "https://avatars.githubusercontent.com/u/583231?v=4"
        assert u1["role"] == "student"

        # Returning GitHub login reuses same user row (no duplicates)
        r2 = app_client.post("/api/auth/firebase/session", json={"idToken": gh_token_with_email})
        assert r2.status_code == 200
        assert r2.get_json()["user"]["id"] == u1["id"]
        with app_client.application.app_context():
            assert len(query_all("SELECT id FROM users WHERE firebase_uid = 'fb_uid_github_101'")) == 1

        # GitHub user without public email still succeeds cleanly via firebase_uid
        r3 = app_client.post("/api/auth/firebase/session", json={"idToken": gh_token_no_email})
        assert r3.status_code == 200
        assert r3.get_json()["user"]["firebase_uid"] == "fb_uid_github_private_202"
        r4 = app_client.post("/api/auth/firebase/session", json={"idToken": gh_token_no_email})
        assert r4.status_code == 200
        assert r4.get_json()["user"]["id"] == r3.get_json()["user"]["id"]


def test_backend_direct_github_oauth_callback_and_state(app_client):
    from urllib.parse import parse_qs, urlparse

    class _FakeRes:
        def __init__(self, payload, ok=True):
            self._payload = payload
            self.ok = ok
            self.headers = {"content-type": "application/json"}

        def json(self):
            return self._payload

    with patch.dict(os.environ, {"GITHUB_CLIENT_ID": "test-gh-client", "GITHUB_CLIENT_SECRET": "test-gh-secret"}):
        start_res = app_client.get("/api/auth/github?role=teacher")
        assert start_res.status_code == 302
        loc = urlparse(start_res.headers["Location"])
        qs = parse_qs(loc.query)
        state = qs["state"][0]
        assert qs["client_id"][0] == "test-gh-client"

        def _fake_post(url, **kwargs):
            return _FakeRes({"access_token": "gho_mock_token"})

        def _fake_get(url, **kwargs):
            if url == "https://api.github.com/user":
                return _FakeRes({"id": 778899, "login": "gh-learner", "name": "GitHub Scholar", "email": None, "avatar_url": "https://example.com/a.png"})
            return _FakeRes([{"email": "gh_scholar@test.local", "primary": True, "verified": True}])

        with patch("edubridge_api.routes.auth.requests.post", side_effect=_fake_post), patch(
            "edubridge_api.routes.auth.requests.get", side_effect=_fake_get
        ):
            cb_res = app_client.get(f"/api/auth/github/callback?code=abc123&state={state}")
            assert cb_res.status_code == 302
            cb_loc = cb_res.headers["Location"]
            assert "/auth/callback?" in cb_loc
            assert "provider=github" in cb_loc

            # Replayed OAuth state must be rejected
            replay = app_client.get(f"/api/auth/github/callback?code=abc123&state={state}")
            assert replay.status_code == 302
            assert "Invalid" in replay.headers["Location"]
