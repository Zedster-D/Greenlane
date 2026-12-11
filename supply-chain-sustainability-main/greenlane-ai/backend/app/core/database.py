"""
GreenLane AI — Database Setup

SQLAlchemy engine + session for SQLite (local dev and Vercel /tmp serverless).
"""

from __future__ import annotations
import os
import threading
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from .config import DATABASE_URL, IS_VERCEL

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

_seed_lock = threading.Lock()
_initialized = False


def init_db():
    """Create all tables."""
    from app.models import tables  # noqa: F401 — triggers table registration
    Base.metadata.create_all(bind=engine)


def ensure_db_seeded():
    """
    Idempotently initialize tables and seed emission factors + VastraGlobal Demo
    if missing (critical for Vercel /tmp/greenlane.db cold starts).
    """
    global _initialized
    if IS_VERCEL and not os.path.exists("/tmp/greenlane.db"):
        _initialized = False

    if _initialized:
        return

    with _seed_lock:
        if IS_VERCEL and not os.path.exists("/tmp/greenlane.db"):
            _initialized = False
        if _initialized:
            return

        init_db()
        from app.models.tables import Shipment, EmissionFactorRecord
        from app.data.seed import seed_emission_factors, seed_vastraglobal_demo_dataset

        db = SessionLocal()
        try:
            if db.query(EmissionFactorRecord).count() == 0:
                seed_emission_factors(db)
            if db.query(Shipment).filter(Shipment.dataset == "demo").count() == 0:
                seed_vastraglobal_demo_dataset(db)
            _initialized = True
        finally:
            db.close()


def get_db():
    """FastAPI dependency for DB sessions."""
    ensure_db_seeded()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
