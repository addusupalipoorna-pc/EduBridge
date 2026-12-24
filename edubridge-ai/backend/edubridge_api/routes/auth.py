import json
import os
import secrets
import time
from typing import Any, Optional
from urllib.parse import quote

import bcrypt
import jwt
import requests
from flask import Blueprint, g, jsonify, redirect, request

from ..db import execute_sql, new_id, query_one
from ..services.streak_service import sync_user_streak
from ..middleware.auth import JWT_SECRET, require_auth, sign_token
from ..middleware.security import clamp_int, sanitize_text
from ..services.firebase_service import verify_firebase_id_token
from ..services.firestore_sync import find_or_link_firebase_user, sync_user_document_to_firestore
from .topics import ensure_roadmap

auth_bp = Blueprint("auth", __name__)

FRONTEND_URL = os.getenv("FRONTEND_URL") or "http://localhost:5174"
BACKEND_URL = os.getenv("BACKEND_URL") or f"http://localhost:{os.getenv('PORT', '4000')}"
GOOGLE_REDIRECT_URI = os.getenv("GOOGLE_REDIRECT_URI") or f"{BACKEND_URL}/api/auth/google/callback"


def _sanitize_user(user: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in user.items() if k not in ("password_hash", "oauth_access_token")}


def _hash_password(raw: str) -> str:
    return bcrypt.hashpw(raw.encode("utf-8"), bcrypt.gensalt(rounds=10)).decode("utf-8")


def _verify_password(raw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(raw.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def _issue_oauth_state(role: str) -> str:
    safe_role = "teacher" if role == "teacher" else "student"
    nonce = secrets.token_urlsafe(24)
    exp = int(time.time()) + 300  # 5 minute expiration
    execute_sql("DELETE FROM oauth_states WHERE expires_at < ?", (int(time.time()),))
    execute_sql(
        "INSERT INTO oauth_states (nonce, role, expires_at) VALUES (?, ?, ?)",
        (nonce, safe_role, exp),
    )
    return jwt.encode({"nonce": nonce, "role": safe_role, "exp": exp}, JWT_SECRET, algorithm="HS256")


def _consume_oauth_state(state_token: Optional[str]) -> Optional[str]:
    if not state_token:
        return None
    try:
        payload = jwt.decode(state_token, JWT_SECRET, algorithms=["HS256"])
        nonce = payload.get("nonce")
        if not nonce:
            return None
        row = query_one("SELECT nonce, role, expires_at FROM oauth_states WHERE nonce = ?", (nonce,))
        if not row:
            return None
        # Single-use consumption prevents replay attacks
        changed = execute_sql("DELETE FROM oauth_states WHERE nonce = ?", (nonce,))
        if changed != 1 or int(row["expires_at"]) < int(time.time()):
            return None
        return "teacher" if row["role"] == "teacher" else "student"
    except Exception:
        return None


def _upsert_google_user(
    *,
    email: str,
    name: str,
    avatar_url: Optional[str],
    oauth_id: str,
    requested_role: str = "student",
) -> dict[str, Any]:
    clean_email = str(email).lower().strip()
    safe_role = "teacher" if requested_role == "teacher" else "student"
    user = query_one("SELECT * FROM users WHERE email = ?", (clean_email,))

    if not user:
        uid = new_id()
        pw_hash = _hash_password(new_id())
        execute_sql(
            """INSERT INTO users (id, name, email, password_hash, role, preferred_language, skill_level, career_goal, xp, streak, oauth_provider, oauth_id, oauth_access_token, avatar_url)
               VALUES (?, ?, ?, ?, ?, 'en', 'beginner', 'Python Developer', 60, 1, 'google', ?, NULL, ?)""",
            (uid, name, clean_email, pw_hash, safe_role, oauth_id, avatar_url),
        )
        user = query_one("SELECT * FROM users WHERE id = ?", (uid,))
    else:
        execute_sql(
            """UPDATE users
               SET name = COALESCE(?, name),
                   oauth_provider = 'google',
                   oauth_id = ?,
                   oauth_access_token = NULL,
                   avatar_url = COALESCE(?, avatar_url)
               WHERE id = ?""",
            (name, oauth_id, avatar_url, user["id"]),
        )
        user = query_one("SELECT * FROM users WHERE id = ?", (user["id"],))

    assert user is not None
    ensure_roadmap(user["id"])
    return user


@auth_bp.post("/signup")
def signup():
    body = request.get_json(silent=True) or {}
    name = sanitize_text(body.get("name"), 120)
    email = body.get("email")
    password = body.get("password")
    role = body.get("role")

    if not name or not email or not password:
        return jsonify({"error": "Name, email, and password are required."}), 400
    if len(str(password)) < 6:
        return jsonify({"error": "Password must be at least 6 characters."}), 400

    clean_email = str(email).lower().strip()
    if query_one("SELECT id FROM users WHERE email = ?", (clean_email,)):
        return jsonify({"error": "An account with this email already exists."}), 409

    pw_hash = _hash_password(str(password))
    uid = new_id()
    execute_sql(
        "INSERT INTO users (id, name, email, password_hash, role, oauth_provider) VALUES (?, ?, ?, ?, ?, 'local')",
        (uid, name, clean_email, pw_hash, "teacher" if role == "teacher" else "student"),
    )
    user = query_one("SELECT * FROM users WHERE id = ?", (uid,))
    assert user is not None
    ensure_roadmap(uid)
    return jsonify({"token": sign_token(user), "user": _sanitize_user(user)}), 201


@auth_bp.post("/login")
def login():
    body = request.get_json(silent=True) or {}
    email = body.get("email")
    password = body.get("password")
    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    user = query_one("SELECT * FROM users WHERE email = ?", (str(email).lower().strip(),))
    if not user:
        return jsonify({"error": "Invalid email or password."}), 401
    if not _verify_password(str(password), user["password_hash"]):
        if user.get("oauth_provider") in ("google", "github"):
            return jsonify(
                {
                    "error": "Incorrect password, or this account was created with Google/GitHub. Sign in with Google/GitHub or click 'Forgot password?' to set an email password."
                }
            ), 401
        return jsonify({"error": "Invalid email or password."}), 401
    return jsonify({"token": sign_token(user), "user": _sanitize_user(user)})


@auth_bp.get("/google")
def google_start():
    client_id = os.getenv("GOOGLE_CLIENT_ID")
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET")
    if not client_id or not client_secret:
        return redirect(f"{FRONTEND_URL}/login?error={quote('Google OAuth is not configured on the server.')}")

    role = "teacher" if request.args.get("role") == "teacher" else "student"
    signed_state = _issue_oauth_state(role)
    google_auth_url = (
        "https://accounts.google.com/o/oauth2/v2/auth"
        f"?client_id={quote(client_id)}"
        f"&redirect_uri={quote(GOOGLE_REDIRECT_URI, safe='')}"
        "&response_type=code"
        f"&scope={quote('openid profile email')}"
        "&access_type=offline&prompt=select_account"
        f"&state={quote(signed_state)}"
    )
    return redirect(google_auth_url)


@auth_bp.get("/google/callback")
def google_callback():
    code = request.args.get("code")
    error = request.args.get("error")
    error_desc = request.args.get("error_description")
    state = request.args.get("state")

    if error or not code:
        msg = error_desc or error or "Google authorization was canceled."
        return redirect(f"{FRONTEND_URL}/login?error={quote(msg)}")

    requested_role = _consume_oauth_state(state)
    if not requested_role:
        return redirect(f"{FRONTEND_URL}/login?error={quote('Invalid, expired, or replayed OAuth state.')}")

    try:
        token_res = requests.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": os.getenv("GOOGLE_CLIENT_ID", ""),
                "client_secret": os.getenv("GOOGLE_CLIENT_SECRET", ""),
                "redirect_uri": GOOGLE_REDIRECT_URI,
                "grant_type": "authorization_code",
            },
            timeout=15,
        )
        token_data = token_res.json()
        access_token = token_data.get("access_token")
        if not access_token:
            raise RuntimeError(token_data.get("error_description") or token_data.get("error") or "Failed to obtain Google access token")

        user_res = requests.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=15,
        )
        g_user = user_res.json()
        if not g_user.get("email"):
            raise RuntimeError("No verified email received from Google account.")

        user = _upsert_google_user(
            email=g_user["email"],
            name=g_user.get("name") or g_user.get("given_name") or g_user["email"].split("@")[0],
            avatar_url=g_user.get("picture"),
            oauth_id=str(g_user["sub"]),
            requested_role=requested_role,
        )
        token = sign_token(user)
        return redirect(f"{FRONTEND_URL}/auth/callback?token={token}&provider=google")
    except Exception as exc:
        print(f"Google OAuth Callback Error: {exc}")
        return redirect(f"{FRONTEND_URL}/login?error={quote(str(exc))}")


@auth_bp.post("/google/token")
def google_token_login():
    body = request.get_json(silent=True) or {}
    credential = body.get("credential")
    role = body.get("role")
    if not credential:
        return jsonify({"error": "Google credential token is required."}), 400
    client_id = os.getenv("GOOGLE_CLIENT_ID")
    if not client_id:
        return jsonify({"error": "Google OAuth client ID is not configured on the server."}), 503

    try:
        verify_res = requests.get(
            f"https://oauth2.googleapis.com/tokeninfo?id_token={quote(str(credential))}",
            timeout=15,
        )
        payload = verify_res.json()
        if not verify_res.ok or payload.get("error"):
            return jsonify({"error": payload.get("error_description") or "Invalid Google ID token."}), 401
        if payload.get("aud") != client_id:
            return jsonify({"error": "Google token audience mismatch."}), 401
        if str(payload.get("email_verified")) != "true" or not payload.get("email"):
            return jsonify({"error": "Google account email is not verified."}), 401

        user = _upsert_google_user(
            email=payload["email"],
            name=payload.get("name") or payload.get("given_name") or payload["email"].split("@")[0],
            avatar_url=payload.get("picture"),
            oauth_id=str(payload["sub"]),
            requested_role="teacher" if role == "teacher" else "student",
        )
        return jsonify({"token": sign_token(user), "user": _sanitize_user(user)})
    except Exception as exc:
        print(f"Google ID Token Verification Error: {exc}")
        return jsonify({"error": "Failed to verify Google Sign-In token."}), 500


@auth_bp.get("/github")
def github_start():
    client_id = os.getenv("GITHUB_CLIENT_ID")
    if not client_id:
        return redirect(f"{FRONTEND_URL}/login?error={quote('GitHub OAuth is not configured on this server.')}")
    role = "teacher" if request.args.get("role") == "teacher" else "student"
    redirect_uri = quote(f"{BACKEND_URL}/api/auth/github/callback", safe="")
    scope = quote("read:user user:email")
    signed_state = _issue_oauth_state(role)
    return redirect(f"https://github.com/login/oauth/authorize?client_id={client_id}&redirect_uri={redirect_uri}&scope={scope}&state={quote(signed_state)}")


@auth_bp.get("/github/callback")
def github_callback():
    code = request.args.get("code")
    error = request.args.get("error")
    error_desc = request.args.get("error_description")
    state = request.args.get("state")
    if error or not code:
        return redirect(f"{FRONTEND_URL}/login?error={quote(error_desc or error or 'GitHub authorization was canceled.')}")
    requested_role = _consume_oauth_state(state)
    if not requested_role:
        return redirect(f"{FRONTEND_URL}/login?error={quote('Invalid or expired GitHub OAuth state.')}")

    try:
        token_res = requests.post(
            "https://github.com/login/oauth/access_token",
            headers={"Content-Type": "application/json", "Accept": "application/json"},
            json={
                "client_id": os.getenv("GITHUB_CLIENT_ID", ""),
                "client_secret": os.getenv("GITHUB_CLIENT_SECRET", ""),
                "code": code,
                "redirect_uri": f"{BACKEND_URL}/api/auth/github/callback",
            },
            timeout=15,
        )
        token_data = token_res.json() if token_res.headers.get("content-type", "").startswith("application/json") else {}
        access_token = token_data.get("access_token")
        if not access_token:
            raise RuntimeError(token_data.get("error_description") or token_data.get("error") or "Failed to obtain GitHub access token")

        gh_headers = {"Authorization": f"Bearer {access_token}", "User-Agent": "EduBridge-AI-App"}
        user_res = requests.get("https://api.github.com/user", headers=gh_headers, timeout=15)
        gh_user = user_res.json()
        if not user_res.ok or not gh_user.get("id"):
            raise RuntimeError(gh_user.get("message") or "Failed to fetch GitHub user profile.")

        primary_email = gh_user.get("email")
        if not primary_email:
            emails_res = requests.get("https://api.github.com/user/emails", headers=gh_headers, timeout=15)
            emails = emails_res.json() if emails_res.ok else []
            if isinstance(emails, list) and emails:
                found = next((e for e in emails if e.get("primary") and e.get("verified")), None) or next(
                    (e for e in emails if e.get("verified")), emails[0]
                )
                primary_email = found.get("email")
        if not primary_email:
            primary_email = f"{gh_user.get('login', 'github')}@users.noreply.github.com"

        display_name = gh_user.get("name") or gh_user.get("login") or "GitHub Developer"
        avatar_url = gh_user.get("avatar_url")
        gh_username = gh_user.get("login")
        oauth_id = str(gh_user["id"])

        user = query_one("SELECT * FROM users WHERE oauth_provider = 'github' AND oauth_id = ?", (oauth_id,))
        if not user:
            user = query_one("SELECT * FROM users WHERE email = ?", (primary_email.lower().strip(),))
        if not user:
            uid = new_id()
            safe_role = "teacher" if requested_role == "teacher" else "student"
            execute_sql(
                """INSERT INTO users (id, name, email, password_hash, role, preferred_language, skill_level, career_goal, xp, streak, oauth_provider, oauth_id, oauth_access_token, avatar_url, github_username)
                   VALUES (?, ?, ?, ?, ?, 'en', 'beginner', 'Python Developer', 60, 1, 'github', ?, NULL, ?, ?)""",
                (uid, display_name, primary_email.lower().strip(), _hash_password(new_id()), safe_role, oauth_id, avatar_url, gh_username),
            )
            user = query_one("SELECT * FROM users WHERE id = ?", (uid,))
        else:
            execute_sql(
                """UPDATE users
                   SET name = COALESCE(?, name),
                       oauth_provider = CASE WHEN oauth_provider = 'local' THEN 'github' ELSE oauth_provider END,
                       oauth_id = COALESCE(oauth_id, ?),
                       oauth_access_token = NULL,
                       avatar_url = COALESCE(?, avatar_url),
                       github_username = COALESCE(?, github_username)
                   WHERE id = ?""",
                (display_name, oauth_id, avatar_url, gh_username, user["id"]),
            )
            user = query_one("SELECT * FROM users WHERE id = ?", (user["id"],))

        assert user is not None
        ensure_roadmap(user["id"])
        sync_user_document_to_firestore(user)
        return redirect(f"{FRONTEND_URL}/auth/callback?token={sign_token(user)}&provider=github")
    except Exception as exc:
        print(f"GitHub OAuth Callback Error: {exc}")
        return redirect(f"{FRONTEND_URL}/login?error={quote(str(exc))}")


@auth_bp.get("/me")
@require_auth
def me():
    sync_user_streak(g.user["id"])
    user = query_one("SELECT * FROM users WHERE id = ?", (g.user["id"],))
    if not user:
        return jsonify({"error": "User not found."}), 404
    return jsonify({"user": _sanitize_user(user)})


@auth_bp.post("/onboarding")
@require_auth
def onboarding():
    body = request.get_json(silent=True) or {}
    existing = query_one("SELECT * FROM users WHERE id = ?", (g.user["id"],))
    if not existing:
        return jsonify({"error": "User not found."}), 404

    raw_name = body.get("name")
    if raw_name is not None:
        clean_name = sanitize_text(raw_name, 100)
        if len(clean_name) < 2:
            return jsonify({"error": "Display name must be at least 2 characters."}), 400
    else:
        clean_name = existing["name"]

    raw_skill = body.get("skill_level") if body.get("skill_level") is not None else body.get("skillLevel")
    skill_level = raw_skill if raw_skill in ("beginner", "intermediate", "advanced") else existing["skill_level"]

    raw_lang = body.get("preferred_language") if body.get("preferred_language") is not None else body.get("preferredLanguage")
    preferred_language = raw_lang if raw_lang in ("en", "te", "hi", "ta") else existing["preferred_language"]

    raw_goal = body.get("career_goal") if body.get("career_goal") is not None else body.get("careerGoal")
    career_goal = sanitize_text(raw_goal, 120) if raw_goal is not None else existing.get("career_goal")

    raw_mins = body.get("daily_time_minutes") if body.get("daily_time_minutes") is not None else body.get("dailyTimeMinutes")
    if raw_mins is not None:
        try:
            mins_val = int(raw_mins)
        except (TypeError, ValueError):
            return jsonify({"error": "Daily study minutes must be a valid integer."}), 400
        if mins_val < 10 or mins_val > 480:
            return jsonify({"error": "Daily study minutes must be between 10 and 480."}), 400
        daily_time_minutes = mins_val
    else:
        daily_time_minutes = existing.get("daily_time_minutes") or 30

    execute_sql(
        """UPDATE users SET name = ?, skill_level = ?, preferred_language = ?, career_goal = ?, daily_time_minutes = ?
           WHERE id = ?""",
        (clean_name, skill_level, preferred_language, career_goal, daily_time_minutes, g.user["id"]),
    )
    user = query_one("SELECT * FROM users WHERE id = ?", (g.user["id"],))
    assert user is not None
    sync_user_document_to_firestore(user)
    return jsonify({"user": _sanitize_user(user)})


@auth_bp.post("/firebase/session")
@auth_bp.post("/firebase/sync")
def firebase_session_exchange():
    """
    Verifies a Firebase Authentication ID token, securely links or creates the corresponding
    learner account without duplicates, and preserves server-controlled role authorization.
    """
    header = request.headers.get("Authorization", "")
    token = header[7:].strip() if header.startswith("Bearer ") else None
    body = request.get_json(silent=True) or {}
    if not token:
        token = str(body.get("idToken") or "").strip()
    if not token:
        return jsonify({"error": "Firebase ID token is required."}), 400

    try:
        decoded = verify_firebase_id_token(token)
        fb_uid = str(decoded.get("uid") or decoded.get("sub") or "").strip()
        if not fb_uid:
            return jsonify({"error": "Firebase token missing UID."}), 401
        sign_in_prov = (decoded.get("firebase") or {}).get("sign_in_provider") or "firebase"
        user = find_or_link_firebase_user(
            firebase_uid=fb_uid,
            email=decoded.get("email"),
            display_name=sanitize_text(body.get("name") or decoded.get("name"), 120) or None,
            avatar_url=decoded.get("picture"),
            provider=sign_in_prov,
        )
        return jsonify(
            {
                "token": sign_token(user),
                "user": _sanitize_user(user),
                "authProvider": "firebase",
                "firebaseUid": fb_uid,
            }
        )
    except Exception as exc:
        return jsonify({"error": f"Invalid or expired Firebase ID token: {str(exc)[:120]}"}), 401
