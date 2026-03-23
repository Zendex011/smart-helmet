from nearest_finder import load_locations, find_nearest
from router import load_graph, get_route, print_route
from voice import speak

def main():
    # TEST GPS COORDINATES (Chengalpattu)
    user_lat = 12.796593427205098
    user_lon = 80.20120535483527

    import os
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    locations = load_locations(os.path.join(BASE_DIR, "locations.json"))

    hospital, dist = find_nearest(user_lat, user_lon, locations, "hospital")

    if hospital:
        speak(f"Nearest hospital is {hospital['name']} at {int(dist)} meters")

        G = load_graph()
        route = get_route(
            G,
            user_lat,
            user_lon,
            hospital["lat"],
            hospital["lon"]
        )

        total = print_route(G, route)
        speak(f"Total distance is {int(total)} meters")

    else:
        speak("No hospital found nearby.")

if __name__ == "__main__":
    main()
