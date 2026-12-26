"""
Vercel serverless entry point for AI Crisis Intelligence & Master Strategy.

Vercel's filesystem is read-only except for /tmp, so on cold start the bundled
SQLite demo database (when present) is copied into /tmp and the app is pointed
at that writable copy. If no bundled copy exists, db.py seeds a fresh demo
database in /tmp instead. A storage problem must never take the dashboard down.
"""

import os
import shutil
import sqlite3
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

# Serverless-safe defaults: SQLite storage in /tmp, rule-based AI when no Gemini key.
os.environ.setdefault("DB_BACKEND", "sqlite")
os.environ.setdefault("ALLOW_SQLITE_FALLBACK", "true")
os.environ.setdefault("FLASK_ENV", "production")

TMP_DB = os.path.join("/tmp", "crisis_demo.db")
os.environ["SQLITE_PATH"] = TMP_DB

BUNDLED_DB = os.path.join(ROOT_DIR, "crisis_demo.db")
try:
    if not os.path.exists(TMP_DB) and os.path.exists(BUNDLED_DB):
        shutil.copyfile(BUNDLED_DB, TMP_DB)
except OSError:
    pass

from flask import jsonify  # noqa: E402

from app import app  # noqa: E402  (imported after env + path setup)


@app.errorhandler(sqlite3.OperationalError)
def _storage_unavailable(err):
    """Keep the demo usable if a write ever hits an unwritable database."""
    app.logger.warning("SQLite storage error: %s", err)
    return jsonify({"error": "Storage is temporarily busy. Please retry.", "db_mode": "unavailable"}), 503
