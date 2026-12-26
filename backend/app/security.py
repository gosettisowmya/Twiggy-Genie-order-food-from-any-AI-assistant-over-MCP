from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Header, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import AuthToken, User, utcnow


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=2**14, r=8, p=1)
    return f"scrypt${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt, hex_digest = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=2**14, r=8, p=1)
        return hmac.compare_digest(dk.hex(), hex_digest)
    except Exception:
        return False


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(f"{settings.app_secret_key}:{raw_token}".encode("utf-8")).hexdigest()


def create_access_token(db: Session, user: User, *, is_eval: bool = False) -> tuple[str, datetime]:
    raw_token = f"twg_{'eval_' if is_eval else ''}{secrets.token_urlsafe(32)}"
    ttl_hours = settings.eval_token_ttl_hours if is_eval else settings.token_ttl_hours
    expires_at = utcnow() + timedelta(hours=ttl_hours)
    db_token = AuthToken(
        token_hash=hash_token(raw_token),
        user_id=user.id,
        is_eval=is_eval,
        expires_at=expires_at,
    )
    db.add(db_token)
    db.commit()
    return raw_token, expires_at


def revoke_token(db: Session, raw_token: str) -> bool:
    t_hash = hash_token(raw_token)
    db_token = db.query(AuthToken).filter(AuthToken.token_hash == t_hash, AuthToken.revoked_at.is_(None)).first()
    if not db_token:
        return False
    db_token.revoked_at = utcnow()
    db.commit()
    return True


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def resolve_user_from_token(db: Session, raw_token: str) -> User | None:
    if not raw_token:
        return None
    t_hash = hash_token(raw_token.strip())
    db_token = db.query(AuthToken).filter(AuthToken.token_hash == t_hash).first()
    if not db_token:
        return None
    if db_token.revoked_at is not None:
        return None
    if _ensure_utc(db_token.expires_at) <= utcnow():
        return None
    return db.query(User).filter(User.id == db_token.user_id).first()


def extract_bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    return token or None


def get_current_token(authorization: str | None = Header(default=None)) -> str:
    token = extract_bearer_token(authorization)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return token


def get_current_user(
    raw_token: str = Depends(get_current_token),
    db: Session = Depends(get_db),
) -> User:
    user = resolve_user_from_token(db, raw_token)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid, expired, or revoked bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user
