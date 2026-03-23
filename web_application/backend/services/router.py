import os
from pyrosm import OSM
import networkx as nx

# Dynamically find the .osm.pbf relative to this script
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OSM_FILE = os.path.join(BASE_DIR, "planet_80.231_12.754_9764e241.osm.pbf")

def load_graph():
    osm = OSM(OSM_FILE)

    # Get nodes and edges
    nodes, edges = osm.get_network(network_type="driving", nodes=True)

    # Build NetworkX graph manually
    G = nx.DiGraph()

    # Add nodes
    for _, row in nodes.iterrows():
        G.add_node(
            row["id"],
            x=row["lon"],
            y=row["lat"]
        )

    # Add edges
    for _, row in edges.iterrows():
        G.add_edge(
            row["u"],
            row["v"],
            length=row.get("length", 1),
            name=row.get("name", "Unnamed road")
        )

    return G


def nearest_node(G, lat, lon):
    closest_node = None
    min_dist = float("inf")

    for node, data in G.nodes(data=True):
        dx = data["x"] - lon
        dy = data["y"] - lat
        dist = dx * dx + dy * dy

        if dist < min_dist:
            min_dist = dist
            closest_node = node

    return closest_node


def get_route(G, start_lat, start_lon, end_lat, end_lon):
    start = nearest_node(G, start_lat, start_lon)
    end = nearest_node(G, end_lat, end_lon)

    route = nx.shortest_path(G, start, end, weight="length")
    return route


def print_route(G, route):
    print("\n--- ROUTE DIRECTIONS ---")

    total_dist = 0
    for i in range(len(route) - 1):
        edge = G.get_edge_data(route[i], route[i + 1])
        if isinstance(edge, dict):
            edge = list(edge.values())[0]

        dist = edge.get("length", 0)
        name = edge.get("name", "Unnamed road")

        total_dist += dist
        print(f"Go via {name} for {int(dist)} meters")

    print(f"\nTotal distance: {int(total_dist)} meters")
    return total_dist



"""
urrent main problem in your project (simple explanation)

Right now, the core issue is this error:

networkx.exception.NetworkXNoPath:
No path between 6768825919 and 7764842211

What this error actually means

This error means:

The routing algorithm cannot find a road path between the start node and the destination node in the map graph.

In graph theory terms, this happens when:

Two nodes exist in the graph

But they are not connected by any sequence of roads

According to the NetworkX documentation, NetworkXNoPath is raised when an algorithm expects a path but no path exists between the nodes.

Why this is happening in your case

In OpenStreetMap-based routing, this usually happens because of one of these reasons:

1) Start and destination are in different disconnected road networks

Example:

Start point inside a private campus

Hospital inside another gated area

No connecting road in the data

So the graph looks like:

Cluster A: start node
Cluster B: hospital node
(No road between them)


Result → No path found

2) The map extract is too small

You are using a very small bounding box:

planet_79.748,12.659_80.259,13.044.osm.pbf


So:

The start location might be near the edge

The hospital might connect through a road outside the downloaded area

That road is missing → graph becomes disconnected

3) One-way or incomplete OSM data

Sometimes:

Roads are marked one-way

Some connections are missing

So routing may work in one direction but not the other.

Summary of the real situation

Your project pipeline is:

Download map

Build road graph

Find nearest hospital

Compute shortest path

And the only thing failing now is step 4.

Because:

The start node and hospital node are not connected in the road graph.

Everything else is already working.

Current project status (honest assessment)
Step	Status
Map download	Working
POI extraction	Working
Graph creation	Working
Nearest hospital search	Working
Route calculation	❌ Failing (no path)

So you are very close to a working system.

Most likely root cause (90% probability)

You are using a too-small map area, causing disconnected roads.

Quick mental model

Your system currently says:

“The hospital is 1.5 km away, but I cannot find any road to reach it.”

Which means:

Distance calculation = working

Road connectivity = broken

The correct fix (high-level)

You should:

Download a larger map area

Whole Chennai

Or at least 10–20 km around your start point

Rebuild the graph

Try routing again

If you want, I can:

Give you the exact map file to download

Provide a final clean working version of your routing code

Or help you turn this into a full working emergency routing system.

"""