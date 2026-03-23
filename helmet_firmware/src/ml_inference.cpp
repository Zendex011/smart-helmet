#include "../include/ml_inference.h"

MLInference::MLInference() {
    model = nullptr;
}

bool MLInference::loadModel(const char* model_path) {
    // Later load TensorFlow Lite model
    model = (void*)1;
    return true;
}

float MLInference::predictCrashProbability(const IMUData& data) {

    float magnitude =
        data.ax*data.ax +
        data.ay*data.ay +
        data.az*data.az;

    if(magnitude > 16)
        return 0.9;

    return 0.1;
}