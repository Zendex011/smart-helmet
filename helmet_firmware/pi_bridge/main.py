import time
from sensor_reader import init_mpu, read_sensor
from crash_detection import detect_crash
from data_sender import send_data

SEND_INTERVAL = 1.0  # send data every 1 second

def main():
    print("Initialising MPU6050...")
    init_mpu()
    print("Helmet firmware running.")

    while True:
        try:
            sensor_data = read_sensor()
            crash = detect_crash(sensor_data)

            if crash:
                print("CRASH DETECTED!")

            send_data(sensor_data, crash)
            time.sleep(SEND_INTERVAL)

        except KeyboardInterrupt:
            print("Stopped.")
            break
        except Exception as e:
            print(f"Error: {e}")
            time.sleep(2)

if __name__ == "__main__":
    main()