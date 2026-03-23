#include "../include/data_logger.h"
#include <fstream>

DataLogger::DataLogger() {}

bool DataLogger::initialize(const std::string& file_path) {

    log_file = file_path;

    std::ofstream file(log_file, std::ios::app);

    return file.is_open();
}

void DataLogger::logSensorData(const std::string& data) {

    std::ofstream file(log_file, std::ios::app);

    file << data << std::endl;
}

void DataLogger::logCrashEvent(const std::string& event) {

    std::ofstream file(log_file, std::ios::app);

    file << "CRASH: " << event << std::endl;
}

void DataLogger::close() {
}