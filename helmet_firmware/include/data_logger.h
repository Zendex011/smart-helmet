#ifndef DATA_LOGGER_H
#define DATA_LOGGER_H

#include <string>

class DataLogger {
public:
    bool initialize();
    void logData(const std::string& data);
};

#endif