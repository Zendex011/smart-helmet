"""
Route Routes — Flask Blueprint
================================
Place at: web_application/backend/routes/route_routes.py

Wraps your existing router.py WITHOUT modifying it.
Exposes one endpoint:

  POST /api/route/calculate
  Body: { "origin": [lat, lon], "destination": [lat, lon] }

  Response (success):
  {
    "success":    true,
    "polyline":   [[lat, lon], ...],
    "directions": ["Go via Anna Salai for 400 meters", ...],
    "distance_m": 4200,
    "duration_s": 720
  }

  Response (error):
  {
    "success": false,
    "error":   "No road path found between these two points."
  }

Graph is loaded ONCE at startup and reused for all requests.
Loading takes ~10-30 seconds depending on your .pbf file size.
"""

from flask import Blueprint, request, jsonify
import networkx as nx
import threading

route_bp = Blueprint("route", __name__, url_prefix="/api/route")

# ── Graph state ───────────────────────────────────────────────────────────────
# Loaded once in background thread so server starts instantly
_graph        = None
_graph_ready  = False
_graph_error  = None
_graph_lock   = threading.Lock()


def _load_graph_background():
    """Load the OSM graph in a background thread at startup."""
    global _graph, _graph_ready, _graph_error
    try:
        print("[route] Loading OSM graph — this may take 10–30 seconds...")
        import sys, os

        services_dir = os.path.abspath(
            os.path.join(os.path.dirname(__file__), "../services")
        )

        # Ensure services folder is in path for imports
        if services_dir not in sys.path:
            sys.path.insert(0, services_dir)

        from router import load_graph
        with _graph_lock:
            _graph       = load_graph()
            _graph_ready = True
        print(f"[route] Graph loaded — {_graph.number_of_nodes()} nodes, {_graph.number_of_edges()} edges")

    except Exception as e:
        _graph_error = str(e)
        print(f"[route] Graph load failed: {e}")


# Start loading immediately when this module is imported
threading.Thread(target=_load_graph_background, daemon=True).start()


# ── Helpers ───────────────────────────────────────────────────────────────────

def _route_to_polyline(G, route_nodes):
    """
    Convert list of OSM node IDs → list of [lat, lon] pairs.
    Uses the x (lon) and y (lat) stored on each node by router.py's load_graph().
    """
    coords = []
    for node in route_nodes:
        data = G.nodes[node]
        lat  = data.get("y")
        lon  = data.get("x")
        if lat is not None and lon is not None:
            coords.append([lat, lon])
    return coords


def _route_to_directions(G, route_nodes):
    """
    Extract turn-by-turn directions from edge data.
    Returns list of strings — same logic as router.py's print_route()
    but returns a list instead of printing.
    """
    directions  = []
    total_dist  = 0

    for i in range(len(route_nodes) - 1):
        edge = G.get_edge_data(route_nodes[i], route_nodes[i + 1])

        if isinstance(edge, dict) and edge:
            # If any value is a dict, it's a MultiDiGraph {key: {attrs}}
            # Otherwise it's a DiGraph {attrs}
            first_val = next(iter(edge.values()))
            if isinstance(first_val, dict):
                edge = first_val

        if not edge:
            continue

        dist = edge.get("length", 0)
        name = edge.get("name", "Unnamed road")

        # Collapse consecutive same-road segments into one instruction
        if directions:
            last = directions[-1]
            if last["name"] == name:
                last["dist"] += dist
                total_dist += dist
                continue

        directions.append({"name": name, "dist": dist})
        total_dist += dist

    # Format as human-readable strings
    formatted = []
    for d in directions:
        formatted.append(f"Go via {d['name']} for {int(d['dist'])} meters")

    return formatted, int(total_dist)


def _estimate_duration(distance_m, speed_kmh=30):
    """Rough duration estimate assuming average city speed."""
    return int((distance_m / 1000) / speed_kmh * 3600)


# ── Endpoint ──────────────────────────────────────────────────────────────────

@route_bp.route("/calculate", methods=["POST"])
def calculate_route():
    """
    POST /api/route/calculate
    Body: { "origin": [lat, lon], "destination": [lat, lon] }
    """
    # 1. Check graph is ready
    if not _graph_ready:
        if _graph_error:
            return jsonify({
                "success": False,
                "error":   f"Graph failed to load: {_graph_error}"
            }), 503
        return jsonify({
            "success": False,
            "error":   "Map graph is still loading, please try again in a few seconds."
        }), 503

    # 2. Parse body
    body = request.get_json(silent=True)
    if not body:
        return jsonify({"success": False, "error": "Missing JSON body"}), 400

    origin      = body.get("origin")
    destination = body.get("destination")

    if not origin or not destination:
        return jsonify({"success": False, "error": "origin and destination are required"}), 400

    try:
        start_lat, start_lon = float(origin[0]),      float(origin[1])
        end_lat,   end_lon   = float(destination[0]), float(destination[1])
    except (TypeError, IndexError, ValueError):
        return jsonify({"success": False,
                        "error": "origin and destination must be [lat, lon] arrays"}), 400

    # 3. Calculate route using your existing router.py functions
    try:
        import sys, os
        sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../services"))
        from router import get_route

        with _graph_lock:
            G = _graph

        route_nodes = get_route(G, start_lat, start_lon, end_lat, end_lon)

    except nx.NetworkXNoPath:
        # The error documented in your router.py comments
        return jsonify({
            "success": False,
            "error":   (
                "No road path found between these two points. "
                "This usually means the route crosses outside your downloaded map area. "
                "Try points that are closer together or within the same road network."
            )
        }), 422

    except nx.NodeNotFound:
        return jsonify({
            "success": False,
            "error":   "Could not find a nearby road node for one of the coordinates."
        }), 422

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

    # 4. Build response
    polyline              = _route_to_polyline(G, route_nodes)
    directions, dist_m    = _route_to_directions(G, route_nodes)
    duration_s            = _estimate_duration(dist_m)

    if not polyline:
        return jsonify({
            "success": False,
            "error":   "Route found but could not extract coordinates from graph nodes."
        }), 500

    return jsonify({
        "success":    True,
        "polyline":   polyline,       # [[lat,lon], ...] for Leaflet
        "directions": directions,     # ["Go via X for Y meters", ...]
        "distance_m": dist_m,
        "duration_s": duration_s,
        "node_count": len(route_nodes),
    })


# ── Graph status endpoint (useful for debugging) ──────────────────────────────

@route_bp.route("/status", methods=["GET"])
def graph_status():
    return jsonify({
        "ready":  _graph_ready,
        "error":  _graph_error,
        "nodes":  _graph.number_of_nodes() if _graph_ready else 0,
        "edges":  _graph.number_of_edges() if _graph_ready else 0,
    })