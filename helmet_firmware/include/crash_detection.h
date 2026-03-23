/**
 * crash_detection.h
 * Place at: helmet_firmware/include/crash_detection.h
 */

#pragma once
#include <Arduino.h>

#define WINDOW_SIZE  50
#define DEVICE_ID    "HELMET_001"

// ── IMU window (50 samples × 6 axes) ─────────────────────────────────────────
struct IMUWindow {
    float ax[WINDOW_SIZE];
    float ay[WINDOW_SIZE];
    float az[WINDOW_SIZE];
    float gx[WINDOW_SIZE];
    float gy[WINDOW_SIZE];
    float gz[WINDOW_SIZE];
};

// ── IMU peak values for a window ──────────────────────────────────────────────
struct IMUData {
    float axPeak, ayPeak, azPeak;
    float gxPeak, gyPeak, gzPeak;
};

// ── GPS snapshot ──────────────────────────────────────────────────────────────
struct GPSData {
    float    latitude;
    float    longitude;
    float    speedKmh;
    uint32_t timestamp;
};

// ── Crash alert packet (sent via LoRa) ───────────────────────────────────────
struct CrashPacket {
    const char* deviceId;
    uint32_t    timestamp;
    float       latitude;
    float       longitude;
    float       speedKmh;
    float       mlConfidence;
    float       axPeak, ayPeak, azPeak;
    float       gxPeak, gyPeak, gzPeak;
};

// ── Return states ─────────────────────────────────────────────────────────────
enum CrashState {
    CRASH_NONE      = 0,   // normal riding, no crash
    CRASH_PENDING   = 1,   // crash detected, waiting for cancel
    CRASH_CONFIRMED = 2,   // cancel window expired, alert sent
    CRASH_CANCELLED = 3,   // rider cancelled via button
};

// ── Public API ────────────────────────────────────────────────────────────────
void       crashDetection_init();
CrashState crashDetection_process(IMUWindow* window, GPSData* gps);