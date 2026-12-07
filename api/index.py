"""Vercel serverless entry point.

Vercel runs this file as a Python function. Every request to /api/* is routed here
(see vercel.json), and the FastAPI app from backend/app is served under /api.
Locally the same entry point runs with:  uv run --project backend uvicorn api.index:app --port 8000
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from fastapi import FastAPI  # noqa: E402

from app.main import app as api  # noqa: E402

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/api", api)
