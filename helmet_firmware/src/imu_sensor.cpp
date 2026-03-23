#include "../include/imu_sensor.h"
#include <cmath>
#include <cstdlib>

IMUSensor::IMUSensor() {}

bool IMUSensor::initialize() {
    // Later initialize I2C and sensor registers
    return true;
}

IMUData IMUSensor::readData() {
    IMUData data;

    // Temporary simulated data
    data.ax = ((float)rand() / RAND_MAX) * 4 - 2;
    data.ay = ((float)rand() / RAND_MAX) * 4 - 2;
    data.az = ((float)rand() / RAND_MAX) * 4 - 2;

    data.gx = ((float)rand() / RAND_MAX) * 250 - 125;
    data.gy = ((float)rand() / RAND_MAX) * 250 - 125;
    data.gz = ((float)rand() / RAND_MAX) * 250 - 125;

    data.temperature = 36.5;

    return data;
}

float IMUSensor::getAccelerationMagnitude(const IMUData& data) {
    return sqrt(data.ax * data.ax +
                data.ay * data.ay +
                data.az * data.az);
}