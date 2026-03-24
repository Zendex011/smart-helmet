import smbus2
import time

MPU_ADDR = 0x68
bus = smbus2.SMBus(1)

def init_mpu():
    # Wake up MPU6050 (exits sleep mode)
    bus.write_byte_data(MPU_ADDR, 0x6B, 0)
    time.sleep(0.1)

def read_raw_word(data, offset):
    val = (data[offset] << 8) | data[offset + 1]
    if val >= 0x8000:
        val -= 65536
    return val

def read_sensor():
    # Read 14 bytes from register 0x3B (accel + temp + gyro)
    data = bus.read_i2c_block_data(MPU_ADDR, 0x3B, 14)

    accel_x = read_raw_word(data, 0) / 16384.0  # in g
    accel_y = read_raw_word(data, 2) / 16384.0
    accel_z = read_raw_word(data, 4) / 16384.0

    gyro_x = read_raw_word(data, 8) / 131.0     # in deg/s
    gyro_y = read_raw_word(data, 10) / 131.0
    gyro_z = read_raw_word(data, 12) / 131.0

    return {
        "accel_x": round(accel_x, 3),
        "accel_y": round(accel_y, 3),
        "accel_z": round(accel_z, 3),
        "gyro_x":  round(gyro_x, 3),
        "gyro_y":  round(gyro_y, 3),
        "gyro_z":  round(gyro_z, 3),
    }