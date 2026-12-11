"""
Vercel Serverless Function — FastAPI ASGI Entrypoint

Routes all /api/* requests to the FastAPI application with /tmp/greenlane.db
configured for writable SQLite storage.
"""

import os
import sys

# Ensure backend package root is on sys.path
backend_dir = os.path.abspath(
    os.path.join(
        os.path.dirname(__file__),
        "..",
        "supply-chain-sustainability-main",
        "greenlane-ai",
        "backend",
    )
)
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

os.environ.setdefault("VERCEL", "1")
os.environ.setdefault("DATABASE_URL", "sqlite:////tmp/greenlane.db")
os.environ.setdefault("DEMO_MODE", "true")

from app.core.database import ensure_db_seeded  # noqa: E402
from app.main import app  # noqa: E402

ensure_db_seeded()
