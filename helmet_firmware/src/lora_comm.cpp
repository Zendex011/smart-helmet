#include "../include/lora_comm.h"
#include <iostream>

LoRaComm::LoRaComm() {}

bool LoRaComm::initialize() {
    return true;
}

bool LoRaComm::sendPacket(const std::string& packet) {

    std::cout << "Sending LoRa Packet: "
              << packet << std::endl;

    return true;
}

std::string LoRaComm::receivePacket() {

    return "ACK";
}

bool LoRaComm::waitForACK(int timeout_ms) {

    std::string response = receivePacket();

    if(response == "ACK")
        return true;

    return false;
}