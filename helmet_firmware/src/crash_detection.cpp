/**
 * crash_detection.cpp
 * ====================
 * Place at: helmet_firmware/src/crash_detection.cpp
 *
 * Two-stage crash detection:
 *   Stage 1 — Rule-based pre-filter (threshold check)
 *             Only triggers ML inference if peak g-force exceeded.
 *             Saves battery — most windows are normal riding.
 *
 *   Stage 2 — TFLite ML inference (ml_inference.cpp)
 *             Confirms whether it's a real crash.
 *
 *   Stage 3 — 10-second cancel window
 *             LED flashes, buzzer beeps, rider can press button to cancel.
 *             If no cancel → sends LoRa alert.
 *
 * Hardware:
 *   CANCEL_BTN_PIN  — GPIO pin with physical button (pulled HIGH, LOW on press)
 *   BUZZER_PIN      — passive buzzer
 *   LED_PIN         — status LED
 */

#include "crash_detection.h"
#include "ml_inference.h"
#include "lora_comm.h"
#include "data_logger.h"
#include <Arduino.h>

// ── Pin definitions ──────────────────────────────────────────────────────────
#define CANCEL_BTN_PIN   15    // GPIO15 — change to your wired pin
#define BUZZER_PIN       13    // GPIO13
#define LED_PIN          12    // GPIO12 (onboard LED is usually 2 on ESP32)

// ── Thresholds ───────────────────────────────────────────────────────────────
#define ACC_THRESHOLD_G      2.5f   // g-force to trigger ML check
#define ML_CONFIDENCE_MIN    0.65f  // minimum ML confidence to alert
#define CANCEL_WINDOW_MS     10000  // 10 seconds in milliseconds
#define DEBOUNCE_MS          50     // button debounce

// ── State ─────────────────────────────────────────────────────────────────────
static bool     _crashPending    = false;
static uint32_t _crashDetectedAt = 0;
static float    _lastConfidence  = 0.0f;
static IMUData  _crashIMUData;

// ── Forward declarations ──────────────────────────────────────────────────────
static bool     isButtonPressed();
static void     startCountdown();
static void     buzzerBeep(int times, int onMs, int offMs);
static void     ledFlash(int times, int onMs, int offMs);


// ══════════════════════════════════════════════════════════════════════════════
// PUBLIC API
// ══════════════════════════════════════════════════════════════════════════════

void crashDetection_init() {
    pinMode(CANCEL_BTN_PIN, INPUT_PULLUP);  // HIGH normally, LOW on press
    pinMode(BUZZER_PIN,      OUTPUT);
    pinMode(LED_PIN,         OUTPUT);
    digitalWrite(BUZZER_PIN, LOW);
    digitalWrite(LED_PIN,    LOW);
    Serial.println("[crash] Detection system initialised");
}


/**
 * crashDetection_process(window, gpsData)
 *
 * Call this every time a new 50-sample IMU window is ready.
 * Returns CRASH_NONE, CRASH_PENDING, CRASH_CONFIRMED, or CRASH_CANCELLED.
 */
CrashState crashDetection_process(IMUWindow* window, GPSData* gps) {

    // ── If a crash is already pending, check cancel window ────────────────
    if (_crashPending) {
        uint32_t elapsed = millis() - _crashDetectedAt;

        if (isButtonPressed()) {
            // Rider pressed button — cancel it
            _crashPending = false;
            Serial.println("[crash] CANCELLED by rider button press");
            buzzerBeep(2, 100, 100);        // two short beeps = cancelled
            digitalWrite(LED_PIN, LOW);
            return CRASH_CANCELLED;
        }

        if (elapsed >= CANCEL_WINDOW_MS) {
            // Window expired — confirm crash and send alert
            _crashPending = false;
            Serial.println("[crash] Cancel window expired — CONFIRMED");
            buzzerBeep(1, 1000, 0);         // one long beep = alert sent
            digitalWrite(LED_PIN, LOW);

            // Build alert packet and send via LoRa
            CrashPacket packet;
            packet.deviceId     = DEVICE_ID;
            packet.timestamp    = gps->timestamp;
            packet.latitude     = gps->latitude;
            packet.longitude    = gps->longitude;
            packet.speedKmh     = gps->speedKmh;
            packet.mlConfidence = _lastConfidence;
            packet.axPeak       = _crashIMUData.axPeak;
            packet.ayPeak       = _crashIMUData.ayPeak;
            packet.azPeak       = _crashIMUData.azPeak;
            packet.gxPeak       = _crashIMUData.gxPeak;
            packet.gyPeak       = _crashIMUData.gyPeak;
            packet.gzPeak       = _crashIMUData.gzPeak;

            lora_sendCrashAlert(&packet);
            dataLogger_logCrash(&packet);

            return CRASH_CONFIRMED;
        }

        // Still in window — keep flashing
        uint32_t remaining = (CANCEL_WINDOW_MS - elapsed) / 1000;
        Serial.printf("[crash] Cancel window: %d seconds remaining\n", remaining);
        return CRASH_PENDING;
    }

    // ── Stage 1: Rule-based pre-filter ────────────────────────────────────
    float axPeak = 0, ayPeak = 0, azPeak = 0;
    float gxPeak = 0, gyPeak = 0, gzPeak = 0;

    for (int i = 0; i < WINDOW_SIZE; i++) {
        axPeak = max(axPeak, abs(window->ax[i]));
        ayPeak = max(ayPeak, abs(window->ay[i]));
        azPeak = max(azPeak, abs(window->az[i]));
        gxPeak = max(gxPeak, abs(window->gx[i]));
        gyPeak = max(gyPeak, abs(window->gy[i]));
        gzPeak = max(gzPeak, abs(window->gz[i]));
    }

    float accMag = sqrt(axPeak*axPeak + ayPeak*ayPeak + azPeak*azPeak);

    // Skip ML inference if acceleration is below threshold
    if (accMag < ACC_THRESHOLD_G) {
        return CRASH_NONE;
    }

    Serial.printf("[crash] Pre-filter triggered — acc magnitude: %.2fg\n", accMag);

    // ── Stage 2: ML inference ─────────────────────────────────────────────
    float confidence = mlInference_run(window);
    Serial.printf("[crash] ML confidence: %.3f\n", confidence);

    if (confidence < ML_CONFIDENCE_MIN) {
        Serial.println("[crash] ML confidence below threshold — ignoring");
        return CRASH_NONE;
    }

    // ── Stage 3: Start 10-second cancel window ────────────────────────────
    Serial.printf("[crash] CRASH DETECTED (confidence: %.3f) — starting cancel window\n", confidence);

    _crashPending     = true;
    _crashDetectedAt  = millis();
    _lastConfidence   = confidence;

    // Save peak values for the alert packet
    _crashIMUData.axPeak = axPeak;
    _crashIMUData.ayPeak = ayPeak;
    _crashIMUData.azPeak = azPeak;
    _crashIMUData.gxPeak = gxPeak;
    _crashIMUData.gyPeak = gyPeak;
    _crashIMUData.gzPeak = gzPeak;

    startCountdown();

    return CRASH_PENDING;
}


// ══════════════════════════════════════════════════════════════════════════════
// PRIVATE HELPERS
// ══════════════════════════════════════════════════════════════════════════════

/**
 * isButtonPressed()
 * Returns true if cancel button is held down (with debounce).
 * Button is wired INPUT_PULLUP so LOW = pressed.
 */
static bool isButtonPressed() {
    if (digitalRead(CANCEL_BTN_PIN) == LOW) {
        delay(DEBOUNCE_MS);
        return digitalRead(CANCEL_BTN_PIN) == LOW;
    }
    return false;
}


/**
 * startCountdown()
 * Three rapid beeps + LED on to alert the rider they have 10 seconds to cancel.
 */
static void startCountdown() {
    // Three rapid beeps = WARNING
    buzzerBeep(3, 200, 150);
    // LED stays on solid during countdown
    digitalWrite(LED_PIN, HIGH);
    Serial.println("[crash] Press cancel button within 10 seconds to abort alert");
}


/**
 * buzzerBeep(times, onMs, offMs)
 * Beeps the buzzer N times.
 */
static void buzzerBeep(int times, int onMs, int offMs) {
    for (int i = 0; i < times; i++) {
        digitalWrite(BUZZER_PIN, HIGH);
        delay(onMs);
        digitalWrite(BUZZER_PIN, LOW);
        if (i < times - 1) delay(offMs);
    }
}

/**
 * ledFlash(times, onMs, offMs)
 */
static void ledFlash(int times, int onMs, int offMs) {
    for (int i = 0; i < times; i++) {
        digitalWrite(LED_PIN, HIGH);
        delay(onMs);
        digitalWrite(LED_PIN, LOW);
        if (i < times - 1) delay(offMs);
    }
}