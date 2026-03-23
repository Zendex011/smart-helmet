import json
from geopy.distance import geodesic

def load_locations(file):
    with open(file, "r", encoding="utf-8") as f:
        return json.load(f)

def find_nearest(user_lat, user_lon, locations, place_type):
    nearest = None
    min_dist = float("inf")

    for loc in locations:
        if loc["type"] != place_type:
            continue

        dist = geodesic(
            (user_lat, user_lon),
            (loc["lat"], loc["lon"])
        ).meters

        if dist < min_dist:
            min_dist = dist
            nearest = loc

    return nearest, min_dist
