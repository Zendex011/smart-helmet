from flask import Blueprint, request, jsonify
from services.crash_handler import get_db, get_crash_event, update_crash_event
from datetime import datetime, timezone

contacts_bp = Blueprint("contacts", __name__)


def get_contacts(device_id):
    conn = get_db()
    rows = conn.execute("""
        SELECT id, device_id, priority, name, phone, relation, created_at
        FROM emergency_contacts
        WHERE device_id = ?
        ORDER BY priority ASC
    """, (device_id,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


@contacts_bp.route("/api/contacts/<device_id>", methods=["GET"])
def list_contacts(device_id):
    contacts = get_contacts(device_id)
    return jsonify({"success": True, "device_id": device_id, "contacts": contacts})


@contacts_bp.route("/api/contacts/<device_id>", methods=["POST"])
def upsert_contact(device_id):
    body = request.get_json(silent=True)
    if not body:
        return jsonify({"success": False, "error": "Missing JSON body"}), 400

    priority = body.get("priority")
    name     = body.get("name", "").strip()
    phone    = body.get("phone", "").strip()
    relation = body.get("relation", "").strip()

    if priority not in (1, 2, 3):
        return jsonify({"success": False, "error": "priority must be 1, 2, or 3"}), 400
    if not name:
        return jsonify({"success": False, "error": "name is required"}), 400
    if not phone:
        return jsonify({"success": False, "error": "phone is required"}), 400

    conn = get_db()
    conn.execute("""
        INSERT INTO emergency_contacts (device_id, priority, name, phone, relation)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(device_id, priority) DO UPDATE SET
            name     = excluded.name,
            phone    = excluded.phone,
            relation = excluded.relation
    """, (device_id, priority, name, phone, relation))
    conn.commit()
    conn.close()

    return jsonify({
        "success":   True,
        "message":   f"Contact saved at priority {priority}",
        "device_id": device_id,
        "priority":  priority,
        "name":      name,
        "phone":     phone,
        "relation":  relation,
    })


@contacts_bp.route("/api/contacts/<device_id>/<int:priority>", methods=["DELETE"])
def delete_contact(device_id, priority):
    if priority not in (1, 2, 3):
        return jsonify({"success": False, "error": "priority must be 1, 2, or 3"}), 400

    conn = get_db()
    conn.execute("""
        DELETE FROM emergency_contacts
        WHERE device_id = ? AND priority = ?
    """, (device_id, priority))
    conn.commit()
    conn.close()

    return jsonify({"success": True, "message": f"Contact at priority {priority} removed"})


@contacts_bp.route("/api/crash/event/<int:event_id>/cancel", methods=["POST"])
def cancel_crash(event_id):
    body      = request.get_json(silent=True) or {}
    device_id = body.get("device_id")

    event = get_crash_event(event_id)
    if not event:
        return jsonify({"success": False, "error": "Event not found"}), 404

    if device_id and event["device_id"] != device_id:
        return jsonify({"success": False, "error": "Device mismatch"}), 403

    deadline = event.get("cancel_deadline")
    if deadline:
        now = datetime.now(timezone.utc)
        dl  = datetime.fromisoformat(deadline.replace("Z", "+00:00"))
        if now > dl:
            return jsonify({
                "success": False,
                "error":   "Cancel window expired — alert already sent"
            }), 410

    update_crash_event(event_id, {
        "status":             "FALSE_ALARM",
        "cancelled_by_rider": 1,
    })

    return jsonify({
        "success":  True,
        "event_id": event_id,
        "message":  "Crash cancelled by rider — marked as false alarm"
    })


@contacts_bp.route("/api/contacts/<device_id>/notify-test", methods=["GET"])
def notify_test(device_id):
    contacts = get_contacts(device_id)
    if not contacts:
        return jsonify({
            "success": False,
            "error":   f"No emergency contacts set for {device_id}"
        }), 404

    return jsonify({
        "success":  True,
        "message":  f"In a real crash, these {len(contacts)} contact(s) would be notified:",
        "contacts": contacts,
    })