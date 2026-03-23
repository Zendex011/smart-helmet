"""
Crash Handler Service
======================
Place at: web_application/backend/services/crash_handler.py

Responsibilities:
  1. Validate incoming crash payload from LoRa gateway
  2. Compute severity from ML confidence + peak sensor values
  3. Write crash event to crash_logs.db
  4. Trigger emergency locator (async)
  5. Emit WebSocket event to frontend
  6. Return structured response to caller
"""

import sqlite3
import os
import json
import math
from datetime import datetime, timezone

DB_PATH = os.path.join(os.path.dirname(__file__), "../database/crash_logs.db")


# ══════════════════════════════════════════════════════════════════════════════
# SEVERITY CLASSIFIER
# Combines ML confidence score with raw IMU peak values
# ══════════════════════════════════════════════════════════════════════════════

def compute_severity(ml_confidence: float, ax: float, ay: float, az: float,
                     gx: float, gy: float, gz: float) -> str:
    """
    Severity logic:
      - ML confidence is primary signal
      - Peak acceleration magnitude is secondary
      - Rotational energy (gyro magnitude) is tertiary

    Returns: 'LOW' | 'MEDIUM' | 'HIGH'
    """
    acc_magnitude  = math.sqrt(ax**2 + ay**2 + az**2)
    gyro_magnitude = math.sqrt(gx**2 + gy**2 + gz**2)

    score = 0

    # ML confidence contribution (0–3 points)
    if ml_confidence >= 0.90:
        score += 3
    elif ml_confidence >= 0.75:
        score += 2
    elif ml_confidence >= 0.65:
        score += 1

    # Acceleration magnitude contribution (0–2 points)
    # Normal riding rarely exceeds 3g; crashes typically 6–15g
    if acc_magnitude >= 10.0:
        score += 2
    elif acc_magnitude >= 5.0:
        score += 1

    # Rotational energy contribution (0–1 point)
    # High gyro = tumble/roll (worse crash)
    if gyro_magnitude >= 200:
        score += 1

    if score >= 5:
        return "HIGH"
    elif score >= 3:
        return "MEDIUM"
    else:
        return "LOW"


# ══════════════════════════════════════════════════════════════════════════════
# DATABASE HELPERS
# ══════════════════════════════════════════════════════════════════════════════

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row   # rows behave like dicts
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def get_device(device_id: str) -> dict | None:
    conn = get_db()
    row  = conn.execute(
        "SELECT * FROM device_registry WHERE device_id = ?", (device_id,)
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def insert_crash_event(data: dict) -> int:
    """Insert a new crash event and return its ID."""
    conn = get_db()
    cur  = conn.cursor()
    cur.execute("""
        INSERT INTO crash_events (
            device_id, timestamp, latitude, longitude, speed_kmh,
            ml_confidence, severity,
            ax_peak, ay_peak, az_peak, gx_peak, gy_peak, gz_peak,
            status, alert_sent
        ) VALUES (
            :device_id, :timestamp, :latitude, :longitude, :speed_kmh,
            :ml_confidence, :severity,
            :ax_peak, :ay_peak, :az_peak, :gx_peak, :gy_peak, :gz_peak,
            'PENDING', 0
        )
    """, data)
    event_id = cur.lastrowid
    conn.commit()
    conn.close()
    return event_id


def update_crash_event(event_id: int, fields: dict):
    """Update arbitrary fields on a crash event."""
    if not fields:
        return
    set_clause = ", ".join(f"{k} = :{k}" for k in fields)
    fields["event_id"] = event_id
    conn = get_db()
    conn.execute(f"UPDATE crash_events SET {set_clause} WHERE id = :event_id", fields)
    conn.commit()
    conn.close()


def get_crash_event(event_id: int) -> dict | None:
    conn = get_db()
    row  = conn.execute(
        "SELECT * FROM crash_events WHERE id = ?", (event_id,)
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def get_recent_crashes(limit: int = 20) -> list[dict]:
    conn = get_db()
    rows = conn.execute("""
        SELECT ce.*, dr.rider_name, dr.emergency_contact, dr.blood_group
        FROM crash_events ce
        LEFT JOIN device_registry dr ON ce.device_id = dr.device_id
        ORDER BY ce.created_at DESC
        LIMIT ?
    """, (limit,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def log_alert(crash_event_id: int, alert_type: str,
              recipient: str, status: str, error_msg: str = None):
    conn = get_db()
    conn.execute("""
        INSERT INTO alert_log (crash_event_id, alert_type, recipient, status, sent_at, error_msg)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (crash_event_id, alert_type, recipient, status,
          datetime.now(timezone.utc).isoformat(), error_msg))
    conn.commit()
    conn.close()


# ══════════════════════════════════════════════════════════════════════════════
# PAYLOAD VALIDATOR
# ══════════════════════════════════════════════════════════════════════════════

REQUIRED_FIELDS = {"device_id", "ml_confidence", "ax_peak", "ay_peak", "az_peak",
                   "gx_peak", "gy_peak", "gz_peak"}

def validate_payload(payload: dict) -> tuple[bool, str]:
    """Returns (is_valid, error_message)."""
    missing = REQUIRED_FIELDS - set(payload.keys())
    if missing:
        return False, f"Missing required fields: {missing}"

    if not (0.0 <= float(payload["ml_confidence"]) <= 1.0):
        return False, "ml_confidence must be between 0.0 and 1.0"

    if float(payload["ml_confidence"]) < 0.65:
        return False, f"ml_confidence {payload['ml_confidence']} below threshold (0.65)"

    return True, ""


# ══════════════════════════════════════════════════════════════════════════════
# MAIN HANDLER
# ══════════════════════════════════════════════════════════════════════════════

def handle_crash_event(payload: dict, socketio=None) -> dict:
    """
    Main entry point called by crash_routes.py.

    payload (from LoRa gateway or test POST):
    {
        "device_id":     "HELMET_001",
        "timestamp":     "2025-01-01T10:30:00Z",   # optional, defaults to now
        "latitude":      12.9716,                   # optional
        "longitude":     77.5946,
        "speed_kmh":     45.2,
        "ml_confidence": 0.87,
        "ax_peak":       8.3,
        "ay_peak":       2.1,
        "az_peak":       1.4,
        "gx_peak":       120.0,
        "gy_peak":       45.0,
        "gz_peak":       200.0
    }

    Returns:
    {
        "success":    True,
        "event_id":   42,
        "severity":   "HIGH",
        "device":     { rider info },
        "message":    "Crash event recorded"
    }
    """

    # 1. Validate
    valid, err = validate_payload(payload)
    if not valid:
        return {"success": False, "error": err}

    # 2. Look up device
    device = get_device(payload["device_id"])
    if not device:
        # Unknown device — still record but flag it
        device = {
            "device_id": payload["device_id"],
            "rider_name": "Unknown Rider",
            "emergency_contact": None,
            "blood_group": None
        }

    # 3. Compute severity
    severity = compute_severity(
        ml_confidence = float(payload["ml_confidence"]),
        ax = float(payload["ax_peak"]),
        ay = float(payload["ay_peak"]),
        az = float(payload["az_peak"]),
        gx = float(payload["gx_peak"]),
        gy = float(payload["gy_peak"]),
        gz = float(payload["gz_peak"]),
    )

    # 4. Build DB record
    timestamp = payload.get("timestamp") or datetime.now(timezone.utc).isoformat()
    db_data = {
        "device_id":    payload["device_id"],
        "timestamp":    timestamp,
        "latitude":     payload.get("latitude"),
        "longitude":    payload.get("longitude"),
        "speed_kmh":    payload.get("speed_kmh"),
        "ml_confidence": float(payload["ml_confidence"]),
        "severity":     severity,
        "ax_peak":      float(payload["ax_peak"]),
        "ay_peak":      float(payload["ay_peak"]),
        "az_peak":      float(payload["az_peak"]),
        "gx_peak":      float(payload["gx_peak"]),
        "gy_peak":      float(payload["gy_peak"]),
        "gz_peak":      float(payload["gz_peak"]),
    }

    # 5. Write to DB
    event_id = insert_crash_event(db_data)

    # 6. Emit WebSocket event to frontend (if socketio passed in)
    if socketio:
        print(f"[crash] Emitting crash_alert to frontend for event {event_id}")
        socketio.emit("crash_alert", {
            "event_id":   event_id,
            "severity":   severity,
            "rider_name": device["rider_name"],
            "latitude":   payload.get("latitude"),
            "longitude":  payload.get("longitude"),
            "confidence": float(payload["ml_confidence"]),
            "timestamp":  timestamp,
        })

    # 7. Return result to route handler
    # (emergency_locator and genai_engine are called from the route, not here)
    return {
        "success":   True,
        "event_id":  event_id,
        "severity":  severity,
        "device":    device,
        "message":   f"Crash event recorded — severity: {severity}"
    }