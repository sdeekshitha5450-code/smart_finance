import os
import secrets


BASE_DIR = os.path.abspath(os.path.dirname(__file__))


def _resolve_database_uri() -> str:
    uri = os.environ.get("DATABASE_URL") or f"sqlite:///{os.path.join(BASE_DIR, 'homefinance.db')}"
    if uri.startswith("postgres://"):
        uri = uri.replace("postgres://", "postgresql://", 1)
    return uri


class Config:
    """Application configuration for HomeFinance Guide."""

    SECRET_KEY = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
    SQLALCHEMY_DATABASE_URI = _resolve_database_uri()
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    WTF_CSRF_ENABLED = True
    SCHEMES_JSON_PATH = os.path.join(BASE_DIR, "data", "schemes.json")
    SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
    SUPABASE_PUBLISHABLE_KEY = os.environ.get("SUPABASE_PUBLISHABLE_KEY", "")
    LLM_PROVIDER = os.environ.get("LLM_PROVIDER", "")
    LLM_API_KEY = os.environ.get("LLM_API_KEY", "")
