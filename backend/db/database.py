from sqlalchemy import create_engine, event
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://user:password@localhost:5432/dailycare")

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=300,
)

def _resolve_neon_host(dialect, conn_rec, cargs, cparams):
    """Use public DNS only when the system resolver cannot find this Neon host."""
    import socket

    host = cparams.get("host", "")
    if not host.endswith(".neon.tech") or "," in host or "hostaddr" in cparams:
        return
    try:
        socket.getaddrinfo(host, None)
        return
    except socket.gaierror:
        pass

    import certifi
    import requests

    try:
        response = requests.get(
            "https://dns.google/resolve", params={"name": host, "type": "A"}, timeout=4
        )
        response.raise_for_status()
        addresses = [r["data"] for r in response.json().get("Answer", []) if r["type"] == 1]
    except (requests.RequestException, ValueError, KeyError, TypeError):
        return  # Let libpq retry normally and report any connection error.
    if addresses:
        # Keep host for TLS verification and Neon routing. Never persist an IP.
        cparams["hostaddr"] = addresses[0]
        cparams["sslmode"] = "verify-full"
        cparams.setdefault("sslrootcert", certifi.where())


if engine.driver == "psycopg2" and os.getenv("NEON_DNS_FALLBACK") == "1":
    event.listen(engine, "do_connect", _resolve_neon_host)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    """Dependency to get database session"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def init_db():
    """Initialize database tables"""
    Base.metadata.create_all(bind=engine)

