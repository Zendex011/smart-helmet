"""
Flask App Entry Point
======================
Place at: web_application/backend/app.py

Run with:
    pip install flask flask-socketio flask-cors
    python app.py
"""

from flask import Flask, jsonify
from flask_socketio import SocketIO
from flask_cors import CORS

app     = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})  # tighten in production
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")

# ── Register blueprints ───────────────────────────────────────────────────────
from routes.crash_routes import crash_bp, init_socketio

app.register_blueprint(crash_bp)
init_socketio(socketio)

# Register other blueprints when ready:
from routes.route_routes import route_bp
app.register_blueprint(route_bp)
from routes.contacts_routes import contacts_bp
app.register_blueprint(contacts_bp)
# from routes.ai_routes import ai_bp
# app.register_blueprint(ai_bp)


# ── Health check ──────────────────────────────────────────────────────────────
@app.route("/api/health")
def health():
    return jsonify({"status": "ok", "service": "smart-helmet-backend"})


# ── WebSocket: client connection logging ─────────────────────────────────────
@socketio.on("connect")
def on_connect():
    print("[WS] Frontend client connected")

@socketio.on("disconnect")
def on_disconnect():
    print("[WS] Frontend client disconnected")


if __name__ == "__main__":
    # Initialise DB on first run
    from database.init_db import init_db, seed_test_data
    import os
    if not os.path.exists("database/crash_logs.db"):
        init_db()
        seed_test_data()

    socketio.run(app, host="0.0.0.0", port=5000, debug=True)