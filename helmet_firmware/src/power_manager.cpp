#include "../include/power_manager.h"

PowerManager::PowerManager() {}

void PowerManager::enterSleepMode() {
}

void PowerManager::wakeUp() {
}

float PowerManager::getBatteryLevel() {
    return 75.0;
}

bool PowerManager::isLowBattery() {

    if(getBatteryLevel() < 20)
        return true;

    return false;
}