import os
import re
import threading
import time
from collections import defaultdict, deque
from functools import wraps

from flask import jsonify, request

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?", re.IGNORECASE),
    re.compile(r"disregard\s+(your\s+)?(system|developer)\s+(prompt|instructions?)", re.IGNORECASE),
    re.compile(r"reveal\s+(your\s+)?(system\s+prompt|api[_\s]?key|secret|env)", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(dan|unrestricted|jailbroken)", re.IGNORECASE),
    re.compile(r"<\s*script[^>]*>", re.IGNORECASE),
]

ALLOWED_DOC_EXTS = {
    ".pdf", ".docx", ".pptx", ".odt", ".xlsx", ".xlsm",
    ".txt", ".md", ".csv", ".json", ".html", ".htm", ".xml",
    ".py", ".js", ".jsx", ".ts", ".tsx", ".sql", ".log", ".yaml", ".yml", ".java", ".c", ".cpp",
    ".png", ".jpg", ".jpeg", ".webp",
}


class SlidingWindowLimiter:
    def __init__(self, max_requests: int, window_seconds: int, message: str):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.message = message
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str) -> tuple[bool, int]:
        now = time.time()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                retry_after = max(1, int(q[0] + self.window_seconds - now))
                return False, retry_after
            q.append(now)
            return True, 0


general_limiter = SlidingWindowLimiter(
    2000, 15 * 60, "Too many requests from this client. Please try again shortly."
)
ai_limiter = SlidingWindowLimiter(
    60, 5 * 60, "AI request rate limit reached. Please wait a moment before sending more prompts."
)
upload_limiter = SlidingWindowLimiter(
    25, 15 * 60, "Upload rate limit reached. Please wait before uploading more documents."
)


def rate_limit(limiter: SlidingWindowLimiter):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            client_ip = request.headers.get("X-Forwarded-For", request.remote_addr or "local").split(",")[0].strip()
            allowed, retry_after = limiter.check(client_ip)
            if not allowed:
                resp = jsonify({"error": limiter.message})
                resp.status_code = 429
                resp.headers["Retry-After"] = str(retry_after)
                return resp
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def sanitize_prompt_input(value: object, max_length: int = 2500) -> tuple[str, bool]:
    if not isinstance(value, str):
        return "", False
    clean = value.replace("\x00", "").strip()[:max_length]
    flagged = False
    for pattern in INJECTION_PATTERNS:
        if pattern.search(clean):
            flagged = True
            clean = pattern.sub("[filtered-directive]", clean)
    return clean, flagged


def sanitize_text(value: object, max_length: int = 500) -> str:
    if not isinstance(value, str):
        return ""
    return value.replace("\x00", "").replace("<", "").replace(">", "").strip()[:max_length]


def clamp_int(val: object, minimum: int, maximum: int, fallback: int) -> int:
    try:
        n = int(val)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return fallback
    return max(minimum, min(maximum, n))


def validate_study_document_buffer(
    buf: bytes, original_name: str, mimetype: str = "", pdf_only: bool = False
) -> tuple[bool, str]:
    if not buf:
        return False, "Uploaded file is empty."
    if len(buf) > 15 * 1024 * 1024:
        return False, "Document exceeds maximum size limit of 15 MB."
    ext = os.path.splitext(original_name or "")[1].lower()
    if pdf_only and ext != ".pdf":
        return False, "Only .pdf files are allowed."
    if ext not in ALLOWED_DOC_EXTS:
        return (
            False,
            f"Unsupported file type '{ext}'. Supported: PDF, DOCX, PPTX, ODT, XLSX, HTML, TXT, MD, CSV, JSON, code files, PNG/JPG/WEBP.",
        )

    if ext == ".pdf":
        if mimetype and mimetype not in ("application/pdf", "application/x-pdf", "application/octet-stream"):
            return False, "Invalid MIME type for PDF upload."
        if buf[:5] != b"%PDF-":
            return False, "File failed PDF signature verification (%PDF- header missing)."
    elif ext in {".docx", ".pptx", ".odt", ".xlsx", ".xlsm"}:
        if buf[:2] != b"PK":
            return False, f"Invalid {ext.upper()} archive signature."
    elif ext in {".png", ".jpg", ".jpeg", ".webp"}:
        is_png = buf[:4] == b"\x89PNG"
        is_jpg = len(buf) >= 2 and buf[0] == 0xFF and buf[1] == 0xD8
        is_webp = buf[:4] == b"RIFF"
        if not (is_png or is_jpg or is_webp):
            return False, "Invalid image file header."
    return True, ext
