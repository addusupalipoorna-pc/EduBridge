import os
import time
import warnings
from functools import wraps
from typing import Any

import jwt
from flask import g, jsonify, request

from ..db import query_one
from ..services.firebase_service import verify_firebase_id_token
from ..services.firestore_sync import find_or_link_firebase_user
from ..services.gcp_service import get_runtime_secret

warnings.filterwarnings("ignore", message=".*HMAC key is.*")

JWT_SECRET = get_runtime_secret("JWT_SECRET", "edubridge-jwt-secret", "edubridge-dev-secret-change-me")


def validate_jwt_configuration() -> dict[str, Any]:
    raw = get_runtime_secret("JWT_SECRET", "edubridge-jwt-secret", "")
    is_prod = os.getenv("FLASK_ENV", "").lower() == "production" or os.getenv("CLOUD_MODE", "").lower() == "true"
    byte_len = len(raw.encode("utf-8")) if raw else 0
    is_default = (not raw) or (raw == "edubridge-dev-secret-change-me")
    strong = (not is_default) and byte_len >= 32

    if is_prod and not strong:
        raise RuntimeError(
            "JWT_SECRET must be set to at least 32 cryptographically random bytes in production/cloud mode."
        )
    if not strong:
        print(
            f"[SECURITY NOTICE] JWT_SECRET length is {byte_len} bytes (< 32-byte RFC 7518 recommendation). "
            "Set a 32+ byte secret when rotating keys in production."
        )
    return {"configured": bool(raw), "strongLength": strong, "minRecommendedBytes": 32}


def sign_token(user: dict[str, Any]) -> str:
    payload = {
        "id": user["id"],
        "email": user["email"],
        "role": user["role"],
        "name": user["name"],
        "exp": int(time.time()) + 7 * 24 * 3600,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


def _authenticate_firebase_token(token: str) -> dict[str, Any]:
    decoded = verify_firebase_id_token(token)
    fb_uid = str(decoded.get("uid") or decoded.get("sub") or "").strip()
    if not fb_uid:
        raise ValueError("Missing Firebase UID.")
    email = decoded.get("email")
    user = query_one("SELECT * FROM users WHERE firebase_uid = ?", (fb_uid,))
    if not user and email:
        user = query_one("SELECT * FROM users WHERE email = ?", (str(email).lower().strip(),))
    if not user:
        sign_in_prov = (decoded.get("firebase") or {}).get("sign_in_provider") or "firebase"
        user = find_or_link_firebase_user(
            firebase_uid=fb_uid,
            email=email,
            display_name=decoded.get("name"),
            avatar_url=decoded.get("picture"),
            provider=sign_in_prov,
        )
    return {
        "id": user["id"],
        "firebase_uid": fb_uid,
        "email": user["email"],
        "role": user["role"],  # Always read role from trusted server DB record, never browser claims
        "name": user["name"],
        "auth_provider": "firebase",
    }


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        token = header[7:] if header.startswith("Bearer ") else None
        if not token:
            return jsonify({"error": "Not authenticated. Please log in."}), 401
        try:
            unverified_header = jwt.get_unverified_header(token)
        except Exception:
            return jsonify({"error": "Session expired or invalid. Please log in again."}), 401

        alg = unverified_header.get("alg", "")
        # Firebase ID tokens use RS256 (or 'none' strictly under Firebase Auth Emulator)
        if alg == "RS256" or (alg == "none" and os.getenv("FIREBASE_AUTH_EMULATOR_HOST")):
            try:
                g.user = _authenticate_firebase_token(token)
                return fn(*args, **kwargs)
            except Exception:
                return jsonify({"error": "Firebase session expired or invalid. Please log in again."}), 401

        try:
            payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
            db_user = query_one("SELECT id, email, role, name, firebase_uid FROM users WHERE id = ?", (payload.get("id"),))
            if not db_user:
                return jsonify({"error": "Account no longer exists. Please log in again."}), 401
            g.user = {
                "id": db_user["id"],
                "firebase_uid": db_user.get("firebase_uid"),
                "email": db_user["email"],
                "role": db_user["role"],
                "name": db_user["name"],
                "auth_provider": "local_jwt",
            }
        except Exception:
            return jsonify({"error": "Session expired or invalid. Please log in again."}), 401
        return fn(*args, **kwargs)

    return wrapper


def require_role(role: str):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = getattr(g, "user", None) or {}
            if user.get("role") != role:
                return jsonify({"error": f"This action requires a {role} account."}), 403
            return fn(*args, **kwargs)

        return wrapper

    return decorator
