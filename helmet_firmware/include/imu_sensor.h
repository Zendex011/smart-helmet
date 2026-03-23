#ifndef IMU_SENSOR_H
#define IMU_SENSOR_H

struct IMUData {
    float ax;
    float ay;
    float az;

    float gx;
    float gy;
    float gz;
};

class IMUSensor {
public:
    bool initialize();
    IMUData readData();
};

#endif