#ifndef ML_INFERENCE_H
#define ML_INFERENCE_H

#include "imu_sensor.h"

class MLInference {
public:
    bool loadModel(const char* model_path);
    float predictCrashProbability(const IMUData& data);
};

#endif