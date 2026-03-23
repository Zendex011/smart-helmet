#ifndef GPS_MODULE_H
#define GPS_MODULE_H

#include <string>

struct GPSData {
    double latitude;
    double longitude;
    float speed;
    std::string timestamp;
};

class GPSModule {
public:
    bool initialize();
    GPSData readLocation();
};

#endif