"""
Central configuration loader for AI Crisis Intelligence & Master Strategy.
Reads values from a local .env file so secrets (like GEMINI_API_KEY and
MySQL password) never get hardcoded or exposed to the frontend.
"""

import os
from dotenv import load_dotenv

load_dotenv()


class Config:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    PORT = int(os.getenv("PORT", "5000"))
    DEBUG = os.getenv("FLASK_ENV", "development").lower() == "development"

    # Database settings (MySQL primary, optional SQLite dev fallback)
    DB_BACKEND = os.getenv("DB_BACKEND", "mysql").strip().lower()
    ALLOW_SQLITE_FALLBACK = os.getenv("ALLOW_SQLITE_FALLBACK", "true").strip().lower() == "true"

    MYSQL_HOST = os.getenv("MYSQL_HOST", "localhost")
    MYSQL_PORT = int(os.getenv("MYSQL_PORT", "3306"))
    MYSQL_USER = os.getenv("MYSQL_USER", "root")
    MYSQL_PASSWORD = os.getenv("MYSQL_PASSWORD", "")
    MYSQL_DATABASE = os.getenv("MYSQL_DATABASE", "ai_crisis_intelligence")

    # SQLITE_PATH can be overridden (e.g. serverless platforms mount the
    # project read-only and only /tmp is writable).
    SQLITE_PATH = os.getenv("SQLITE_PATH") or os.path.join(BASE_DIR, "crisis_demo.db")

    # Gemini API settings (called ONLY from backend)
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()
