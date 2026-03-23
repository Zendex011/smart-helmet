import serial

def get_gps_location(port="/dev/serial0", baudrate=9600):
    try:
        ser = serial.Serial(port, baudrate, timeout=1)

        while True:
            line = ser.readline().decode('utf-8', errors='ignore')

            if line.startswith("$GPGGA") or line.startswith("$GPRMC"):
                data = line.split(",")

                if data[2] and data[4]:
                    lat = convert_to_degrees(data[2])
                    lon = convert_to_degrees(data[4])

                    if data[3] == 'S':
                        lat = -lat
                    if data[5] == 'W':
                        lon = -lon

                    ser.close()
                    return lat, lon

    except Exception as e:
        print("GPS error:", e)
        return None, None


def convert_to_degrees(raw_value):
    if not raw_value:
        return None
    d = float(raw_value)
    degrees = int(d / 100)
    minutes = d - (degrees * 100)
    return degrees + (minutes / 60)
