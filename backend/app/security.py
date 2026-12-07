import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .db import get_db
from .models import User

# Must be the same on every server instance (Vercel runs several), so it comes from the environment.
SECRET = os.environ.get("MAFADO_SECRET") or "local-dev-only-secret-change-me"
if os.environ.get("VERCEL") and SECRET.startswith("local-dev"):
    print("WARNING: MAFADO_SECRET is not set; set it in the Vercel project settings.")
bearer = HTTPBearer(auto_error=False)


def hash_password(pw: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(8)
    digest = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), 120_000).hex()
    return f"{salt}${digest}"


def verify_password(pw: str, stored: str) -> bool:
    salt, _ = stored.split("$", 1)
    return secrets.compare_digest(hash_password(pw, salt), stored)


def make_token(user: User) -> str:
    exp = datetime.now(timezone.utc) + timedelta(hours=12)
    return jwt.encode({"sub": str(user.id), "exp": exp}, SECRET, algorithm="HS256")


def current_user(
    cred: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)
) -> User:
    if not cred:
        raise HTTPException(401, "Not logged in")
    try:
        uid = int(jwt.decode(cred.credentials, SECRET, algorithms=["HS256"])["sub"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Session expired")
    user = db.get(User, uid)
    if not user:
        raise HTTPException(401, "Unknown user")
    return user


PERMISSIONS = {
    "director": {"dashboard", "projects", "approvals", "field", "purchasing", "purchasing_approve", "accounting", "inventory",
                 "workshop", "hr", "group", "admin"},
    "accountant": {"dashboard", "projects", "approvals", "purchasing", "purchasing_approve", "accounting", "hr", "group"},
    "supervisor": {"projects", "field", "purchasing"},
    "workshop": {"inventory", "workshop", "purchasing"},
}


def require(module: str):
    def dep(user: User = Depends(current_user)) -> User:
        if module not in PERMISSIONS.get(user.role, set()):
            raise HTTPException(403, f"Your role cannot access {module}")
        return user

    return dep
