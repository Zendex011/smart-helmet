#ifndef LORA_COMM_H
#define LORA_COMM_H

#include <string>

class LoRaComm {
public:
    bool initialize();
    bool sendPacket(const std::string& packet);
    std::string receivePacket();
};

#endif