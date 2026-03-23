"""
Emergency Contacts — DB Migration
===================================
Place at: web_application/backend/database/add_emergency_contacts.py

Run ONCE to add emergency contacts table to existing crash_logs.db:
    python database/add_emergency_contacts.py
"""

import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "crash_logs.db")


def migrate():
    conn = sqlite3.connect(DB_PATH)
    cur  = conn.cursor()

    # ── emergency_contacts ────────────────────────────────────────────────────
    # Up to 3 contacts per device, priority 1 = first to be notified
    cur.execute("""
        CREATE TABLE IF NOT EXISTS emergency_contacts (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            device_id   TEXT    NOT NULL REFERENCES device_registry(device_id),
            priority    INTEGER NOT NULL CHECK(priority IN (1, 2, 3)),
            name        TEXT    NOT NULL,
            phone       TEXT    NOT NULL,
            relation    TEXT,               -- e.g. "Mother", "Friend"
            created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
            UNIQUE(device_id, priority)     -- one contact per priority slot
        )
    """)

    # ── Add cancel_window column to crash_events ───────────────────────────
    # Tracks whether rider cancelled within 10 seconds
    try:
        cur.execute("ALTER TABLE crash_events ADD COLUMN cancelled_by_rider INTEGER DEFAULT 0")
        print("Added cancelled_by_rider column to crash_events")
    except sqlite3.OperationalError:
        print("cancelled_by_rider column already exists")

    try:
        cur.execute("ALTER TABLE crash_events ADD COLUMN cancel_deadline TEXT")
        print("Added cancel_deadline column to crash_events")
    except sqlite3.OperationalError:
        print("cancel_deadline column already exists")

    conn.commit()
    conn.close()
    print("Migration complete.")


if __name__ == "__main__":
    migrate()