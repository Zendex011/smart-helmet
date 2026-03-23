"""
Database Initialisation — crash_logs.db
========================================
Run once to create the database and tables.
Place this file in: web_application/backend/database/init_db.py

Run with:
    python init_db.py
"""

import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "crash_logs.db")


def init_db():
    conn = sqlite3.connect(DB_PATH)
    cur  = conn.cursor()

    # ── crash_events ──────────────────────────────────────────────────────────
    # One row per crash alert received from the helmet
    cur.execute("""
        CREATE TABLE IF NOT EXISTS crash_events (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            device_id       TEXT    NOT NULL,           -- helmet MAC or UUID
            timestamp       TEXT    NOT NULL,           -- ISO8601 UTC
            latitude        REAL,                       -- GPS lat at crash
            longitude       REAL,                       -- GPS lon at crash
            speed_kmh       REAL,                       -- speed at moment of crash
            ml_confidence   REAL    NOT NULL,           -- model output 0.0–1.0
            severity        TEXT    NOT NULL            -- LOW / MEDIUM / HIGH
                            CHECK(severity IN ('LOW','MEDIUM','HIGH')),
            ax_peak         REAL,                       -- peak accelerometer x (g)
            ay_peak         REAL,
            az_peak         REAL,
            gx_peak         REAL,                       -- peak gyroscope x (deg/s)
            gy_peak         REAL,
            gz_peak         REAL,
            status          TEXT    NOT NULL DEFAULT 'PENDING'
                            CHECK(status IN ('PENDING','ALERTED','RESOLVED','FALSE_ALARM')),
            alert_sent      INTEGER NOT NULL DEFAULT 0, -- boolean 0/1
            nearest_hospital TEXT,                      -- name from emergency_locator
            nearest_police   TEXT,
            created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
        )
    """)

    # ── alert_log ─────────────────────────────────────────────────────────────
    # Tracks every notification attempt (SMS, call, push) per crash event
    cur.execute("""
        CREATE TABLE IF NOT EXISTS alert_log (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            crash_event_id  INTEGER NOT NULL REFERENCES crash_events(id),
            alert_type      TEXT    NOT NULL,   -- SMS / CALL / PUSH / EMAIL
            recipient       TEXT    NOT NULL,   -- phone number or email
            status          TEXT    NOT NULL    -- SENT / FAILED / PENDING
                            CHECK(status IN ('SENT','FAILED','PENDING')),
            sent_at         TEXT,
            error_msg       TEXT
        )
    """)

    # ── device_registry ───────────────────────────────────────────────────────
    # Maps helmet device_id to rider info
    cur.execute("""
        CREATE TABLE IF NOT EXISTS device_registry (
            device_id       TEXT    PRIMARY KEY,
            rider_name      TEXT    NOT NULL,
            emergency_contact TEXT  NOT NULL,   -- phone number
            blood_group     TEXT,
            medical_notes   TEXT,
            registered_at   TEXT    NOT NULL DEFAULT (datetime('now'))
        )
    """)

    # ── Indexes for fast querying ──────────────────────────────────────────────
    cur.execute("CREATE INDEX IF NOT EXISTS idx_crash_device ON crash_events(device_id)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_crash_status ON crash_events(status)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_crash_time   ON crash_events(timestamp)")

    conn.commit()
    conn.close()
    print(f"Database initialised: {DB_PATH}")
    print("Tables created: crash_events, alert_log, device_registry")


# ── Seed a test device so you can hit the API immediately ─────────────────────
def seed_test_data():
    conn = sqlite3.connect(DB_PATH)
    cur  = conn.cursor()

    cur.execute("""
        INSERT OR IGNORE INTO device_registry
            (device_id, rider_name, emergency_contact, blood_group)
        VALUES
            ('HELMET_001', 'Test Rider', '+919999999999', 'O+')
    """)

    conn.commit()
    conn.close()
    print("Seeded test device: HELMET_001")


if __name__ == "__main__":
    init_db()
    seed_test_data()