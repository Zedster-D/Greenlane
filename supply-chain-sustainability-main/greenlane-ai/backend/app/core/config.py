"""
GreenLane AI — Core Configuration

Database connection, environment variables, application settings.
"""

from __future__ import annotations
import os
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = BASE_DIR.parent / "data"  # Original CSV data
if not DATA_DIR.exists():
    # Try the original project's data folder
    DATA_DIR = BASE_DIR.parent.parent / "data"


def _split_origins(raw: str) -> list[str]:
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


# Environment detection
IS_VERCEL = bool(os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV"))

# Database (on Vercel, filesystem is read-only except /tmp)
if IS_VERCEL:
    DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:////tmp/greenlane.db")
else:
    DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'greenlane.db'}")

# CORS — reads existing env names only; does not invent new variables
_DEFAULT_CORS = "http://localhost:5173,http://localhost:3000,https://greenlaneai.vercel.app"
CORS_ORIGINS = _split_origins(os.getenv("CORS_ORIGINS", _DEFAULT_CORS))

# Carbon pricing
DEFAULT_CARBON_PRICE = float(os.getenv("CARBON_PRICE", "50.0"))
DEFAULT_CURRENCY = os.getenv("DEFAULT_CURRENCY", "EUR")

# AI
AI_PROVIDER = os.getenv("AI_PROVIDER", "demo")  # demo | openai | gemini
AI_API_KEY = os.getenv("AI_API_KEY", "")
AI_MODEL = os.getenv("AI_MODEL", "gpt-4")

# App
APP_NAME = "GreenLane AI"
APP_VERSION = "1.0.0"
DEMO_MODE = os.getenv("DEMO_MODE", "true").lower() == "true"
