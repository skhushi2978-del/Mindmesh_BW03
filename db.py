"""
Database access layer for AI Crisis Intelligence & Master Strategy.

Primary database: MySQL (via mysql-connector-python, schema in schema.sql).
Dev fallback: If MySQL is unreachable AND ALLOW_SQLITE_FALLBACK=true in .env,
this module automatically creates and seeds a local SQLite database
(crisis_demo.db) with the exact same tables and Mumbai demo data so the app
runs immediately on any student laptop.
"""

import os
import sqlite3
import tempfile
from datetime import datetime, timedelta
from config import Config

try:
    import mysql.connector
except ImportError:  # pragma: no cover
    mysql = None


_ACTIVE_MODE = None  # "mysql" or "sqlite"
_SQLITE_PATH_RESOLVED = None


def _sqlite_path():
    """Active SQLite file path.

    Serverless hosts (e.g. Vercel) mount the project read-only and only /tmp is
    writable, so if the configured path cannot be written we transparently use a
    copy in the system temp directory instead of crashing the demo.
    """
    global _SQLITE_PATH_RESOLVED
    if _SQLITE_PATH_RESOLVED:
        return _SQLITE_PATH_RESOLVED
    path = Config.SQLITE_PATH
    directory = os.path.dirname(path) or "."
    try:
        os.makedirs(directory, exist_ok=True)
        probe = os.path.join(directory, ".write_probe")
        with open(probe, "w", encoding="utf-8"):
            pass
        os.remove(probe)
        _SQLITE_PATH_RESOLVED = path
    except OSError:
        _SQLITE_PATH_RESOLVED = os.path.join(tempfile.gettempdir(), "crisis_demo.db")
    return _SQLITE_PATH_RESOLVED


def _can_connect_mysql():
    if mysql is None or Config.DB_BACKEND != "mysql":
        return False
    try:
        conn = mysql.connector.connect(
            host=Config.MYSQL_HOST,
            port=Config.MYSQL_PORT,
            user=Config.MYSQL_USER,
            password=Config.MYSQL_PASSWORD,
            database=Config.MYSQL_DATABASE,
            connection_timeout=2,
        )
        conn.close()
        return True
    except Exception:
        return False


def _init_sqlite_db():
    """Creates tables and seeds Mumbai Demo/Simulated records on first run."""
    conn = sqlite3.connect(_sqlite_path())
    cur = conn.cursor()

    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS incidents (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          incident_type TEXT NOT NULL,
          area TEXT NOT NULL,
          description TEXT NOT NULL,
          people_affected INTEGER NOT NULL DEFAULT 0,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          severity TEXT NOT NULL DEFAULT 'Medium',
          risk_reason TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'Active',
          priority_score INTEGER NOT NULL DEFAULT 0,
          ai_summary TEXT,
          ai_source TEXT NOT NULL DEFAULT 'fallback',
          is_demo INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS resources (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          unit TEXT NOT NULL,
          total_quantity INTEGER NOT NULL,
          available_quantity INTEGER NOT NULL,
          low_stock_threshold INTEGER NOT NULL DEFAULT 10,
          location TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS action_plans (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          incident_id INTEGER NOT NULL,
          step_order INTEGER NOT NULL,
          action_title TEXT NOT NULL,
          action_detail TEXT NOT NULL,
          recommended_resource_id INTEGER NULL,
          recommended_quantity INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'Pending',
          approved_by TEXT NULL,
          approved_at TEXT NULL,
          created_at TEXT NOT NULL,
          FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
          FOREIGN KEY (recommended_resource_id) REFERENCES resources(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS allocations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          incident_id INTEGER NOT NULL,
          resource_id INTEGER NOT NULL,
          action_plan_id INTEGER NULL,
          quantity_allocated INTEGER NOT NULL,
          allocated_by TEXT NOT NULL,
          notes TEXT NULL,
          allocated_at TEXT NOT NULL,
          FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
          FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE CASCADE,
          FOREIGN KEY (action_plan_id) REFERENCES action_plans(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS activity_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          incident_id INTEGER NULL,
          event_type TEXT NOT NULL DEFAULT 'info',
          message TEXT NOT NULL,
          created_at TEXT NOT NULL,
          FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL
        );
        """
    )

    cur.execute("SELECT COUNT(*) FROM resources")
    if cur.fetchone()[0] == 0:
        now = datetime.utcnow()
        ts = lambda mins: (now - timedelta(minutes=mins)).strftime("%Y-%m-%d %H:%M:%S")

        cur.executemany(
            """INSERT INTO resources
               (id, name, category, unit, total_quantity, available_quantity, low_stock_threshold, location, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            [
                (1, "Emergency Food Packs", "Food", "packs", 2000, 1450, 500, "BMC Central Depot, Byculla", ts(60)),
                (2, "Drinking Water Reserves", "Water", "L", 12000, 6800, 3000, "Bhandup Filtration Hub", ts(55)),
                (3, "Emergency Medical Kits", "Medicines", "kits", 200, 38, 50, "KEM Hospital Reserve", ts(35)),
                (4, "NDRF / SDRF Rescue Teams", "Rescue Teams", "teams", 12, 7, 4, "Andheri & Kurla Staging", ts(40)),
                (5, "Emergency Response Vehicles", "Vehicles", "vehicles", 18, 4, 5, "Dadar Fleet Yard", ts(30)),
            ],
        )

        cur.executemany(
            """INSERT INTO incidents
               (id, title, incident_type, area, description, people_affected, latitude, longitude,
                severity, risk_reason, status, priority_score, ai_summary, ai_source, is_demo, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            [
                (
                    1,
                    "Severe Flood - Kurla East",
                    "Flood",
                    "Kurla",
                    "Mithi River overflowed after sustained heavy rainfall. Ground-floor homes near Kamani and Bail Bazaar are submerged up to 3.5 ft; arterial road traffic halted.",
                    850, 19.0728, 72.8826, "High",
                    "High affected population (850) with severe floodwater intrusion near river basin.",
                    "Active", 83,
                    "Critical urban flooding in Kurla East affecting ~850 residents along the Mithi corridor. Immediate priorities are boat-assisted evacuation, drinking water distribution, and medical triage.",
                    "fallback", 1, ts(18), ts(18),
                ),
                (
                    2,
                    "Waterlogging Surge - Sion Circle",
                    "Flood",
                    "Sion",
                    "Heavy tidal lock combined with intense rain caused 2.8 ft standing water across Sion Circle and Gandhi Market. Emergency ambulances facing detour delays.",
                    620, 19.0434, 72.8633, "High",
                    "Critical transport corridor blocked with 620 commuters and residents affected.",
                    "Active", 75,
                    "Sion Circle waterlogging is disrupting a primary north-south emergency corridor. Stage mobile pumps, clear drains, and maintain water/first-aid readiness.",
                    "fallback", 1, ts(42), ts(42),
                ),
                (
                    3,
                    "Commercial Building Fire - Lower Parel",
                    "Fire",
                    "Lower Parel",
                    "Smoke and active flame reported on the 4th floor of a mid-rise commercial wing. Occupants evacuating via north stairwell; adjacent lanes congested.",
                    150, 18.9977, 72.8376, "High",
                    "Active structural fire poses immediate life-safety and toxic smoke inhalation hazard.",
                    "Active", 58,
                    "Active commercial fire in Lower Parel requiring rapid containment, smoke-zone perimeter, and burn/respiratory triage readiness. Medical kit reserves are low.",
                    "fallback", 1, ts(12), ts(12),
                ),
                (
                    4,
                    "Subway Flood - Andheri West",
                    "Flood",
                    "Andheri",
                    "Andheri subway flooded to ~2 ft following cloudburst. East-West road movement diverted via Gokhale Bridge; nearby shops experiencing seepage.",
                    280, 19.1197, 72.8464, "Medium",
                    "Moderate localized flooding impacting 280 people with manageable diversion routes.",
                    "Active", 43,
                    "Localized flooding at Andheri Subway causing commuter congestion. Barricade submerged entry points, deploy support vehicles, and prepare aid if rain persists.",
                    "fallback", 1, ts(68), ts(68),
                ),
                (
                    5,
                    "Minor Slope Landslide - Bhandup Hills",
                    "Landslide",
                    "Bhandup",
                    "Loose boulders and mudslide shifted along a retaining wall edge near hillside homes. No casualties reported; precautionary evacuation advisory issued.",
                    45, 19.1456, 72.9378, "Low",
                    "Localized slope instability affecting 45 residents with no active entrapment.",
                    "Active", 20,
                    "Low-scale hillside landslide in Bhandup requiring visual slope monitoring, tarpaulin covering, and precautionary shelter readiness.",
                    "fallback", 1, ts(110), ts(110),
                ),
            ],
        )

        cur.executemany(
            """INSERT INTO action_plans
               (incident_id, step_order, action_title, action_detail, recommended_resource_id, recommended_quantity, status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            [
                (1, 1, "Deploy Rescue Teams to Bail Bazaar", "Prioritize elderly, children, and ground-floor residents trapped near river embankment.", 4, 2, "Pending", ts(18)),
                (1, 2, "Dispatch Drinking Water Tankers", "Establish two clean water points at Kurla Nehru Nagar municipal shelter.", 2, 1200, "Pending", ts(18)),
                (1, 3, "Release Emergency Food Packs", "Distribute ready-to-eat ration kits to evacuated households inside relief schools.", 1, 250, "Pending", ts(18)),
                (2, 1, "Route Emergency Vehicles & Pumps", "Deploy response vehicles with portable dewatering pumps around Gandhi Market.", 5, 2, "Pending", ts(40)),
                (2, 2, "Stage First-Aid & Medical Kits", "Position medical supplies near Sion Hospital approach road for stranded travelers.", 3, 12, "Pending", ts(40)),
                (3, 1, "Dispatch Fire & Rescue Team", "Support ladder evacuation and sweep upper floors for trapped personnel.", 4, 1, "Pending", ts(12)),
                (3, 2, "Allocate Trauma & Smoke-Care Kits", "Reserve burn dressings and oxygen-support kits at triage tent.", 3, 10, "Pending", ts(12)),
                (4, 1, "Assign Traffic & Relief Vehicle", "Assist barricading and shuttle elderly commuters around submerged subway.", 5, 1, "Pending", ts(65)),
                (5, 1, "Distribute Precautionary Food Packs", "Provide dry rations to households shifted temporarily to community hall.", 1, 60, "Pending", ts(105)),
            ],
        )

        cur.execute(
            """INSERT INTO allocations
               (incident_id, resource_id, action_plan_id, quantity_allocated, allocated_by, notes, allocated_at)
               VALUES (?, ?, NULL, ?, ?, ?, ?)""",
            (1, 2, 1000, "BMC Disaster Cell", "Initial emergency hydration dispatch (simulated)", ts(15)),
        )

        cur.executemany(
            """INSERT INTO activity_logs (incident_id, event_type, message, created_at)
               VALUES (?, ?, ?, ?)""",
            [
                (3, "incident", "High-severity building fire reported at Lower Parel commercial wing.", ts(12)),
                (1, "approval", "Approved 1,000 L Drinking Water dispatch to Severe Flood - Kurla East.", ts(15)),
                (None, "ai", "Rule-based risk analysis generated priority scores for 5 active Mumbai zones.", ts(18)),
                (None, "resource", "LOW STOCK WARNING: Emergency Medical Kits (38/50) and Response Vehicles (4/5).", ts(35)),
                (2, "incident", "Waterlogging alert raised at Sion Circle affecting 620 people.", ts(42)),
            ],
        )

    conn.commit()
    conn.close()


def init_db():
    """Selects MySQL if available, otherwise SQLite dev fallback if allowed."""
    global _ACTIVE_MODE, _SQLITE_PATH_RESOLVED
    if _can_connect_mysql():
        _ACTIVE_MODE = "mysql"
        return _ACTIVE_MODE

    if Config.ALLOW_SQLITE_FALLBACK or Config.DB_BACKEND == "sqlite":
        try:
            _init_sqlite_db()
        except (sqlite3.Error, OSError):
            # Last resort: a fresh demo database in the temp directory.
            _SQLITE_PATH_RESOLVED = os.path.join(tempfile.gettempdir(), "crisis_demo.db")
            _init_sqlite_db()
        _ACTIVE_MODE = "sqlite"
        return _ACTIVE_MODE

    raise RuntimeError(
        f"Cannot connect to MySQL at {Config.MYSQL_HOST}:{Config.MYSQL_PORT} "
        f"(database '{Config.MYSQL_DATABASE}'). Import schema.sql or set ALLOW_SQLITE_FALLBACK=true."
    )


def get_db_mode():
    if _ACTIVE_MODE is None:
        return init_db()
    return _ACTIVE_MODE


def get_connection():
    mode = get_db_mode()
    if mode == "mysql":
        return mysql.connector.connect(
            host=Config.MYSQL_HOST,
            port=Config.MYSQL_PORT,
            user=Config.MYSQL_USER,
            password=Config.MYSQL_PASSWORD,
            database=Config.MYSQL_DATABASE,
        )
    conn = sqlite3.connect(_sqlite_path())
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _adapt_sql(sql):
    """Converts %s placeholders to ? when running on SQLite dev fallback."""
    if get_db_mode() == "sqlite":
        return sql.replace("%s", "?")
    return sql


def _row_to_dict(row):
    if row is None:
        return None
    d = dict(row)
    for k, v in list(d.items()):
        if isinstance(v, datetime):
            d[k] = v.strftime("%Y-%m-%dT%H:%M:%SZ")
        elif k in ("created_at", "updated_at", "allocated_at", "approved_at") and isinstance(v, str) and " " in v:
            d[k] = v.replace(" ", "T") + "Z"
    return d


def fetch_all(sql, params=()):
    conn = get_connection()
    try:
        if get_db_mode() == "mysql":
            cur = conn.cursor(dictionary=True)
            cur.execute(_adapt_sql(sql), params)
            rows = cur.fetchall()
            cur.close()
        else:
            cur = conn.execute(_adapt_sql(sql), params)
            rows = cur.fetchall()
        return [_row_to_dict(r) for r in rows]
    finally:
        conn.close()


def fetch_one(sql, params=()):
    rows = fetch_all(sql, params)
    return rows[0] if rows else None


def execute(sql, params=()):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(_adapt_sql(sql), params)
        conn.commit()
        last_id = cur.lastrowid
        cur.close()
        return last_id
    finally:
        conn.close()


def log_activity(incident_id, event_type, message):
    now = datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S")
    execute(
        "INSERT INTO activity_logs (incident_id, event_type, message, created_at) VALUES (%s, %s, %s, %s)",
        (incident_id, event_type, message[:300], now),
    )


def now_str():
    return datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S")
