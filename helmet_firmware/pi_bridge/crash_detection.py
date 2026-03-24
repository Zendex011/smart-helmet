import math

# If total acceleration deviates heavily from 1g, it's a crash
CRASH_THRESHOLD = 2.5  # in g units

def detect_crash(sensor_data):
    ax = sensor_data["accel_x"]
    ay = sensor_data["accel_y"]
    az = sensor_data["accel_z"]

    # Total acceleration magnitude
    total_accel = math.sqrt(ax**2 + ay**2 + az**2)

    # Normal riding = ~1g. Crash = sudden spike (>2.5g)
    if total_accel > CRASH_THRESHOLD:
        return True
    return False