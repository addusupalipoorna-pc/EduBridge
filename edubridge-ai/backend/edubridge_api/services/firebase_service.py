from __future__ import annotations

import json
import os
import re
import threading
import time
from pathlib import Path
from typing import Any, Optional

import jwt
import requests
from cryptography.x509 import load_pem_x509_certificate

_FIREBASE_LOCK = threading.Lock()
_FIREBASE_APP = None
_CERTS_CACHE: dict[str, Any] = {"certs": {}, "expires_at": 0.0}
_SECURE_TOKEN_CERTS_URL = (
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
)


def get_firebase_project_id() -> str:
    return (
        os.getenv("FIREBASE_PROJECT_ID")
        or os.getenv("GOOGLE_CLOUD_PROJECT")
        or os.getenv("GCP_PROJECT_ID")
        or "edu-bridge-ai-180e3"
    ).strip()


def _find_service_account_credentials():
    import firebase_admin
    from firebase_admin import credentials

    raw_json = (os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON") or "").strip()
    if raw_json:
        try:
            return credentials.Certificate(json.loads(raw_json)), "service_account_json"
        except Exception as exc:
            raise RuntimeError(f"Invalid FIREBASE_SERVICE_ACCOUNT_JSON: {exc}") from exc

    cred_path = (
        os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH")
        or os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
        or ""
    ).strip()
    if cred_path:
        p = Path(cred_path)
        if p.exists() and p.is_file():
            return credentials.Certificate(str(p)), "service_account_file"
    return None, None


def get_firebase_app():
    global _FIREBASE_APP
    if _FIREBASE_APP is not None:
        return _FIREBASE_APP

    with _FIREBASE_LOCK:
        if _FIREBASE_APP is not None:
            return _FIREBASE_APP
        try:
            import firebase_admin
        except ImportError:
            return None

        project_id = get_firebase_project_id()
        try:
            _FIREBASE_APP = firebase_admin.get_app()
            return _FIREBASE_APP
        except ValueError:
            pass

        cred, cred_source = _find_service_account_credentials()
        if cred is not None:
            _FIREBASE_APP = firebase_admin.initialize_app(cred, {"projectId": project_id})
            return _FIREBASE_APP

        if os.getenv("FIRESTORE_EMULATOR_HOST") or os.getenv("FIREBASE_AUTH_EMULATOR_HOST"):
            _FIREBASE_APP = firebase_admin.initialize_app(options={"projectId": project_id})
            return _FIREBASE_APP

        if os.getenv("CLOUD_MODE", "").lower() == "true":
            try:
                _FIREBASE_APP = firebase_admin.initialize_app(options={"projectId": project_id})
                return _FIREBASE_APP
            except Exception:
                return None
    return None


def reset_firebase_app_for_tests() -> None:
    global _FIREBASE_APP
    _FIREBASE_APP = None


def get_firestore_client():
    app = get_firebase_app()
    if app is None:
        return None
    has_creds_or_emu = bool(
        os.getenv("FIRESTORE_EMULATOR_HOST")
        or os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")
        or (
            (os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH") or os.getenv("GOOGLE_APPLICATION_CREDENTIALS"))
            and Path(
                (os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH") or os.getenv("GOOGLE_APPLICATION_CREDENTIALS") or "")
            ).exists()
        )
    )
    if not has_creds_or_emu and os.getenv("CLOUD_MODE", "").lower() != "true":
        return None
    try:
        from firebase_admin import firestore

        return firestore.client(app=app)
    except Exception:
        return None


def _get_google_securetoken_certs() -> dict[str, str]:
    now = time.time()
    if _CERTS_CACHE["certs"] and now < _CERTS_CACHE["expires_at"]:
        return _CERTS_CACHE["certs"]
    resp = requests.get(_SECURE_TOKEN_CERTS_URL, timeout=10)
    resp.raise_for_status()
    certs = resp.json()
    cc = resp.headers.get("Cache-Control", "")
    m = re.search(r"max-age=(\d+)", cc)
    ttl = int(m.group(1)) if m else 3600
    _CERTS_CACHE["certs"] = certs
    _CERTS_CACHE["expires_at"] = now + max(60, min(ttl, 21600))
    return certs


def verify_firebase_id_token(id_token: str) -> dict[str, Any]:
    """
    Verifies a Firebase ID token strictly:
    - Uses Firebase Admin SDK `auth.verify_id_token` when Admin credentials or Auth Emulator are configured.
    - Otherwise performs strict cryptographic RS256 verification against Google's official
      Firebase SecureToken X.509 certificates (`aud`, `iss`, `exp`, `iat`, `sub` checked).
    """
    token = (id_token or "").strip()
    if not token:
        raise ValueError("Missing Firebase ID token.")

    project_id = get_firebase_project_id()
    app = get_firebase_app()
    has_admin_creds_or_emu = bool(
        app is not None
        and (
            os.getenv("FIREBASE_AUTH_EMULATOR_HOST")
            or os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")
            or os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH")
            or os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
        )
    )

    if has_admin_creds_or_emu and app is not None:
        from firebase_admin import auth as fb_auth

        decoded = fb_auth.verify_id_token(token, app=app)
        if not decoded.get("uid") and not decoded.get("sub"):
            raise ValueError("Firebase token missing uid/sub.")
        return decoded

    # Cryptographic RS256 verification via official Firebase public X.509 certificates
    header = jwt.get_unverified_header(token)
    if header.get("alg") != "RS256":
        raise ValueError(f"Unsupported Firebase token algorithm: {header.get('alg')}")
    kid = header.get("kid")
    if not kid:
        raise ValueError("Firebase token header missing key id (kid).")

    certs = _get_google_securetoken_certs()
    pem = certs.get(kid)
    if not pem:
        # Force refresh once in case of key rotation
        _CERTS_CACHE["expires_at"] = 0.0
        certs = _get_google_securetoken_certs()
        pem = certs.get(kid)
    if not pem:
        raise ValueError("Unknown Firebase signing key id.")

    public_key = load_pem_x509_certificate(pem.encode("utf-8")).public_key()
    expected_issuer = f"https://securetoken.google.com/{project_id}"
    decoded = jwt.decode(
        token,
        public_key,
        algorithms=["RS256"],
        audience=project_id,
        issuer=expected_issuer,
        options={"require": ["exp", "iat", "sub", "aud", "iss"]},
    )
    now = int(time.time())
    auth_time = int(decoded.get("auth_time") or decoded.get("iat") or 0)
    if auth_time > now + 300:
        raise ValueError("Firebase token auth_time is in the future.")
    if not str(decoded.get("sub") or "").strip():
        raise ValueError("Firebase token subject (uid) is empty.")
    decoded["uid"] = decoded["sub"]
    return decoded


def send_fcm_push(
    tokens: list[str],
    title: str,
    body: str,
    data: Optional[dict[str, str]] = None,
) -> dict[str, Any]:
    clean_tokens = [t.strip() for t in tokens if isinstance(t, str) and t.strip()]
    if not clean_tokens:
        return {"sent": 0, "failed": 0, "status": "no_device_tokens"}

    app = get_firebase_app()
    has_cert = bool(
        os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")
        or (
            (os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH") or os.getenv("GOOGLE_APPLICATION_CREDENTIALS"))
            and Path(
                (os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH") or os.getenv("GOOGLE_APPLICATION_CREDENTIALS") or "")
            ).exists()
        )
    )
    if app is None or not has_cert:
        return {
            "sent": 0,
            "failed": 0,
            "status": "CONFIGURATION REQUIRED",
            "detail": "In-app notification stored; Admin service account needed for server-to-device FCM push.",
        }

    try:
        from firebase_admin import messaging

        msg = messaging.MulticastMessage(
            tokens=clean_tokens[:500],
            notification=messaging.Notification(title=title, body=body),
            data={str(k): str(v) for k, v in (data or {}).items()},
        )
        res = messaging.send_each_for_multicast(msg, app=app)
        return {
            "sent": int(res.success_count),
            "failed": int(res.failure_count),
            "status": "SENT" if res.success_count > 0 else "FAILED",
        }
    except Exception as exc:
        return {"sent": 0, "failed": len(clean_tokens), "status": "FAILED", "error": str(exc)[:180]}


def get_firebase_status(probe_firestore: bool = False) -> dict[str, Any]:
    project_id = get_firebase_project_id()
    cred_path = (
        os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH")
        or os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
        or ""
    ).strip()
    has_service_account = bool(
        os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON") or (cred_path and Path(cred_path).exists())
    )
    emulator_fs = bool(os.getenv("FIRESTORE_EMULATOR_HOST"))
    emulator_auth = bool(os.getenv("FIREBASE_AUTH_EMULATOR_HOST"))
    fs_client = get_firestore_client() if (has_service_account or emulator_fs) else None

    firestore_status = "CONFIGURATION REQUIRED"
    if emulator_fs and fs_client is not None:
        firestore_status = "EMULATOR"
    elif fs_client is not None and probe_firestore:
        try:
            list(fs_client.collections())
            firestore_status = "CONNECTED"
        except Exception as exc:
            msg = str(exc).lower()
            firestore_status = "PERMISSION DENIED" if "permission" in msg else "NOT CONNECTED"
    elif fs_client is not None:
        firestore_status = "IMPLEMENTED"

    return {
        "projectId": project_id,
        "sparkBudgetMode": True,
        "billingPlan": "Firebase Spark (₹0 — No Blaze / No Cloud Functions)",
        "adminSdkConfigured": has_service_account,
        "emulatorActive": emulator_fs or emulator_auth,
        "authVerificationMode": "firebase_admin" if (has_service_account or emulator_auth) else "x509_public_certs",
        "firestoreStatus": firestore_status,
        "fcmServerPushStatus": "IMPLEMENTED" if has_service_account else "CONFIGURATION REQUIRED",
    }
