#ifndef POWER_MANAGER_H
#define POWER_MANAGER_H

class PowerManager {
public:
    void enterSleepMode();
    void wakeUp();
    float getBatteryLevel();
};

#endif