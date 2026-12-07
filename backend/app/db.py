"""Database connection.

- DATABASE_URL set (e.g. Neon Postgres on Vercel): use it. The data persists.
- On Vercel without DATABASE_URL: SQLite in /tmp. It works, but resets on every cold start.
- Locally: SQLite file backend/mafado.db.
The database is created and filled with the demo data the first time it is used.
"""
import os
import threading
from pathlib import Path

from contextlib import contextmanager

from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker


def _url() -> str:
    url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL")
    if url:
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://"):]
        return url
    if os.environ.get("VERCEL"):
        return "sqlite:////tmp/mafado.db"
    return f"sqlite:///{Path(__file__).resolve().parent.parent / 'mafado.db'}"


URL = _url()
IS_SQLITE = URL.startswith("sqlite")
engine = create_engine(
    URL,
    connect_args={"check_same_thread": False} if IS_SQLITE else {},
    pool_pre_ping=not IS_SQLITE,
    pool_size=1 if not IS_SQLITE else 5,
    max_overflow=2 if not IS_SQLITE else 10,
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


_ready = False
_lock = threading.Lock()


def ensure_db() -> None:
    """Create tables and seed the demo data once per process, if the database is empty."""
    global _ready
    if _ready:
        return
    with _lock:
        if _ready:
            return
        from .models import User  # noqa: F401  (registers all models)

        with seed_lock():
            Base.metadata.create_all(engine)
            with SessionLocal() as db:
                empty = db.scalar(select(User.id).limit(1)) is None
            if empty:
                from .seed import seed

                seed()
        _ready = True


@contextmanager
def seed_lock():
    """On Postgres, several Vercel instances may start at once: only one may create/seed at a time."""
    if IS_SQLITE:
        yield
        return
    with engine.connect() as conn:
        conn.execute(text("SELECT pg_advisory_lock(7310042)"))
        conn.commit()
        try:
            yield
        finally:
            conn.execute(text("SELECT pg_advisory_unlock(7310042)"))
            conn.commit()


def get_db():
    ensure_db()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
