import os
import re
import hmac
import time
import json
import base64
import secrets
import hashlib
from pathlib import Path
from typing import Optional, Dict, Any

BASE_DIR = Path(__file__).resolve().parent
SECRET_KEY_PATH = BASE_DIR / ".secret_key"
UPLOADS_DIR = BASE_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB

ALLOWED_EXTENSIONS = {
    ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
    ".txt", ".csv", ".png", ".jpg", ".jpeg", ".webp", ".zip"
}

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}

SAFE_MIME_MAP = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xls": "application/vnd.ms-excel",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".txt": "text/plain; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".zip": "application/zip",
}

def get_secret_key() -> bytes:
    env_key = os.environ.get("BUSPM_SECRET_KEY")
    if env_key:
        return env_key.encode("utf-8")
    if SECRET_KEY_PATH.exists():
        return SECRET_KEY_PATH.read_bytes().strip()
    key = secrets.token_hex(32).encode("utf-8")
    SECRET_KEY_PATH.write_bytes(key)
    try:
        os.chmod(SECRET_KEY_PATH, 0o600)
    except OSError:
        pass
    return key

SECRET_KEY = get_secret_key()

def hash_password(password: str, salt_hex: Optional[str] = None) -> tuple[str, str]:
    if not salt_hex:
        salt_hex = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        bytes.fromhex(salt_hex),
        100_000,
    )
    return dk.hex(), salt_hex

def verify_password(password: str, stored_hash: str, salt_hex: str) -> bool:
    if not password or not stored_hash or not salt_hex:
        return False
    computed_hash, _ = hash_password(password, salt_hex)
    return hmac.compare_digest(computed_hash, stored_hash)

def create_session_token(user_id: str, role: str, ttl_seconds: int = 86400 * 7) -> str:
    payload = {
        "uid": user_id,
        "role": role,
        "exp": int(time.time()) + ttl_seconds,
        "jti": secrets.token_hex(8),
    }
    payload_b64 = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("ascii")
    sig = hmac.new(SECRET_KEY, payload_b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{payload_b64}.{sig}"

def verify_session_token(token: str) -> Optional[Dict[str, Any]]:
    if not token or "." not in token:
        return None
    try:
        payload_b64, sig = token.split(".", 1)
        expected_sig = hmac.new(SECRET_KEY, payload_b64.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
        payload = json.loads(base64.urlsafe_b64decode(payload_b64.encode("ascii")).decode("utf-8"))
        if payload.get("exp", 0) < int(time.time()):
            return None
        return payload
    except Exception:
        return None

def sanitize_text(value: Optional[str], max_len: int = 2000) -> str:
    if value is None:
        return ""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", str(value))
    return cleaned.strip()[:max_len]

def normalize_nip(value: Optional[str]) -> str:
    if not value:
        return ""
    return re.sub(r"\s+", "", value).strip()

def sanitize_filename(filename: str) -> str:
    base = os.path.basename(filename or "lampiran")
    base = re.sub(r"[^a-zA-Z0-9._\-\s]", "_", base).strip()
    return base[:120] or "lampiran"

# In-memory rate limiter for login attempts (per IP + identifier)
_FAILED_ATTEMPTS: Dict[str, list[float]] = {}
_LOCKOUTS: Dict[str, float] = {}
RATE_LIMIT_MAX = 5
RATE_LIMIT_WINDOW = 120  # seconds
LOCKOUT_DURATION = 30    # seconds

def check_rate_limit(key: str) -> int:
    """Returns remaining lockout seconds, or 0 if allowed."""
    now = time.time()
    until = _LOCKOUTS.get(key, 0)
    if until > now:
        return int(until - now) + 1
    if key in _LOCKOUTS and until <= now:
        _LOCKOUTS.pop(key, None)
        _FAILED_ATTEMPTS.pop(key, None)
    return 0

def register_login_failure(key: str) -> int:
    """Registers a failed login attempt. Returns lockout seconds if triggered, else 0."""
    now = time.time()
    attempts = [t for t in _FAILED_ATTEMPTS.get(key, []) if now - t < RATE_LIMIT_WINDOW]
    attempts.append(now)
    _FAILED_ATTEMPTS[key] = attempts
    if len(attempts) >= RATE_LIMIT_MAX:
        _LOCKOUTS[key] = now + LOCKOUT_DURATION
        return LOCKOUT_DURATION
    return 0

def clear_login_failures(key: str) -> None:
    _FAILED_ATTEMPTS.pop(key, None)
    _LOCKOUTS.pop(key, None)
