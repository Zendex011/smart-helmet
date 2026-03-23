import os
from pyrosm import OSM
import json

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
osm_file = os.path.join(BASE_DIR, "planet_80.231_12.754_9764e241.osm.pbf")
output_file = os.path.join(BASE_DIR, "locations.json")

osm = OSM(osm_file)

amenities = osm.get_pois(custom_filter={
    "amenity": ["hospital", "police"]
})

locations = []

for _, row in amenities.iterrows():
    name = row.get("name")
    amenity = row.get("amenity")

    if name is None or amenity is None:
        continue

    geom = row.geometry
    if geom.geom_type != "Point":
        geom = geom.centroid

    locations.append({
        "name": name,
        "type": amenity,
        "lat": geom.y,
        "lon": geom.x
    })

with open(output_file, "w", encoding="utf-8") as f:
    json.dump(locations, f, indent=2, ensure_ascii=False)

print(f"Saved {len(locations)} locations")
