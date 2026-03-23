from flask import Blueprint, request, jsonify
from services.crash_handler import (
    handle_crash_event,
    get_crash_event,
    get_recent_crashes,
    update_crash_event,
    get_db,
)
import threading
import os

crash_bp = Blueprint("crash", __name__, url_prefix="/api/crash")

_socketio = None

def init_socketio(sio):
    global _socketio
    _socketio = sio

LOCATIONS_FILE = os.path.join(os.path.dirname(__file__), "../services/locations.json")

@crash_bp.route("/alert", methods=["POST"])
def receive_crash_alert():
    payload = request.get_json(silent=True)
    if not payload:
        return jsonify({"success": False, "error": "Invalid or missing JSON body"}), 400

    result = handle_crash_event(payload, socketio=_socketio)

    if not result["success"]:
        return jsonify(result), 422

    event_id = result["event_id"]
    severity = result["severity"]
    lat      = payload.get("latitude")
    lon      = payload.get("longitude")

    def post_processing():
        try:
            import sys, os
            sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../services"))
            from nearest_finder import load_locations, find_nearest
            locations     = load_locations(LOCATIONS_FILE)
            hospital_name = None
            police_name   = None
            if lat and lon:
                hospital, _ = find_nearest(lat, lon, locations, place_type="hospital")
                police,   _ = find_nearest(lat, lon, locations, place_type="police")
                hospital_name = hospital["name"] if hospital else None
                police_name   = police["name"]   if police   else None
            update_crash_event(event_id, {
                "nearest_hospital": hospital_name,
                "nearest_police":   police_name,
                "status":           "ALERTED",
                "alert_sent":       1,
            })
            if _socketio:
                _socketio.emit("crash_update", {
                    "event_id":         event_id,
                    "nearest_hospital": hospital_name,
                    "nearest_police":   police_name,
                })
        except Exception as e:
            print(f"[post_processing] Error for event {event_id}: {e}")

    threading.Thread(target=post_processing, daemon=True).start()

    return jsonify({
        "success":  True,
        "event_id": event_id,
        "severity": severity,
        "message":  result["message"],
    }), 201


@crash_bp.route("/events", methods=["GET"])
def list_crash_events():
    limit  = min(int(request.args.get("limit", 20)), 100)
    events = get_recent_crashes(limit)
    return jsonify({"success": True, "count": len(events), "events": events})


@crash_bp.route("/event/<int:event_id>", methods=["GET"])
def get_event(event_id):
    event = get_crash_event(event_id)
    if not event:
        return jsonify({"success": False, "error": "Event not found"}), 404
    return jsonify({"success": True, "event": event})


@crash_bp.route("/event/<int:event_id>/resolve", methods=["POST"])
def resolve_event(event_id):
    body   = request.get_json(silent=True) or {}
    status = body.get("status", "RESOLVED")
    if status not in ("RESOLVED", "FALSE_ALARM"):
        return jsonify({"success": False,
                        "error": "status must be RESOLVED or FALSE_ALARM"}), 400
    event = get_crash_event(event_id)
    if not event:
        return jsonify({"success": False, "error": "Event not found"}), 404
    update_crash_event(event_id, {"status": status})
    if _socketio:
        _socketio.emit("crash_resolved", {"event_id": event_id, "status": status})
    return jsonify({"success": True, "event_id": event_id, "status": status})


@crash_bp.route("/stats", methods=["GET"])
def crash_stats():
    conn = get_db()
    row  = conn.execute("""
        SELECT
            COUNT(*)                                          AS total,
            SUM(CASE WHEN status = 'PENDING'     THEN 1 END) AS pending,
            SUM(CASE WHEN status = 'ALERTED'     THEN 1 END) AS alerted,
            SUM(CASE WHEN status = 'RESOLVED'    THEN 1 END) AS resolved,
            SUM(CASE WHEN status = 'FALSE_ALARM' THEN 1 END) AS false_alarms,
            SUM(CASE WHEN severity = 'HIGH'      THEN 1 END) AS high,
            SUM(CASE WHEN severity = 'MEDIUM'    THEN 1 END) AS medium,
            SUM(CASE WHEN severity = 'LOW'       THEN 1 END) AS low
        FROM crash_events
    """).fetchone()
    conn.close()
    return jsonify({"success": True, "stats": dict(row)})