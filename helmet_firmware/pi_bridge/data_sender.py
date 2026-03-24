import requests
import datetime

# Change this to your server's IP or domain
SERVER_URL = "http://YOUR_SERVER_IP:5000/api/crash/alert"  # ← replace YOUR_SERVER_IP with your PC's local IP (e.g. 192.168.1.10)

def send_data(sensor_data, crash_detected):
    payload = {
        **sensor_data,
        "crash_detected": crash_detected,
        "timestamp": datetime.datetime.utcnow().isoformat() + "Z"
    }

    try:
        response = requests.post(SERVER_URL, json=payload, timeout=5)
        print(f"Sent OK: {response.status_code}")
    except requests.exceptions.ConnectionError:
        print("Server unreachable, skipping...")
    except requests.exceptions.Timeout:
        print("Request timed out")