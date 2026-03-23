#include "../include/gps_module.h"

GPSModule::GPSModule() {}

bool GPSModule::initialize() {
    // Later initialize UART
    return true;
}

GPSData GPSModule::readLocation() {
    GPSData data;

    // Simulated coordinates
    data.latitude = 28.6139;
    data.longitude = 77.2090;
    data.speed = 40.0;
    data.altitude = 200.0;
    data.timestamp = "12:00:00";

    return data;
}

std::string GPSModule::generateGoogleMapsLink(const GPSData& data) {
    return "https://maps.google.com/?q=" +
           std::to_string(data.latitude) + "," +
           std::to_string(data.longitude);
}