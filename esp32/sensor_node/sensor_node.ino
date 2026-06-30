/*
  SMART BIN — SENSOR NODE (mounts inside/on top of the bin)
  Board: ESP32 + HC-SR04 (or JSN-SR04T waterproof) ultrasonic sensor + LoRa module (SX1278/RA-02 etc.)

  What it does:
  1. Measures the distance from the sensor (mounted at the top of the bin) down to the waste surface.
  2. Packs the reading into a small JSON string.
  3. Sends it over LoRa to the gateway node (lora_gateway.ino).
  4. Sleeps to save battery, then repeats.

  Library needed: "LoRa" by Sandeep Mistry (Arduino Library Manager -> search "LoRa")

  WIRING (adjust pins to match your board / module):
  Ultrasonic HC-SR04:
    VCC -> 5V (or 3.3V if using a 3.3V-tolerant module like JSN-SR04T)
    TRIG -> GPIO 5
    ECHO -> GPIO 18 (use a voltage divider if your ESP32 board is not 5V-tolerant on this pin)
    GND -> GND

  LoRa SX1278 module (SPI):
    VCC  -> 3.3V   (LoRa modules are NOT 5V tolerant)
    GND  -> GND
    SCK  -> GPIO 18 -- NOTE: change ECHO pin above if it conflicts with your board's SPI pins
    MISO -> GPIO 19
    MOSI -> GPIO 23
    NSS/CS -> GPIO 5  -- if this conflicts with TRIG, move TRIG to a free GPIO (e.g. 4)
    RST  -> GPIO 14
    DIO0 -> GPIO 26

  Double check your exact board's pinout before wiring; ESP32 dev boards vary.
*/

#include <SPI.h>
#include <LoRa.h>

// ---- Identify this bin ----
// Must match the "sensor_id" you register for this bin in the Admin page.
const char* SENSOR_ID = "BIN01";

// ---- Pin definitions (CHANGE THESE to match your wiring) ----
#define TRIG_PIN 4
#define ECHO_PIN 13

#define LORA_SS   5
#define LORA_RST  14
#define LORA_DIO0 26

// How often to take and send a reading (milliseconds)
const unsigned long SEND_INTERVAL_MS = 5UL * 60UL * 1000UL; // every 5 minutes

float readDistanceCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duration = pulseIn(ECHO_PIN, HIGH, 30000); // 30ms timeout (~5m max range)
  if (duration == 0) return -1; // no echo received

  float distanceCm = duration * 0.0343 / 2.0;
  return distanceCm;
}

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);
  if (!LoRa.begin(433E6)) { // use 433E6, 868E6 or 915E6 depending on your region/module
    Serial.println("LoRa init failed. Check wiring.");
    while (true) { delay(1000); }
  }
  Serial.println("LoRa sensor node ready.");
}

void loop() {
  // Take a few readings and use the median to reduce noise from waste surface irregularities
  float readings[5];
  int valid = 0;
  for (int i = 0; i < 5; i++) {
    float d = readDistanceCm();
    if (d > 0) readings[valid++] = d;
    delay(60);
  }

  if (valid == 0) {
    Serial.println("No valid ultrasonic reading, skipping this cycle.");
  } else {
    // simple sort for median
    for (int i = 0; i < valid - 1; i++)
      for (int j = i + 1; j < valid; j++)
        if (readings[j] < readings[i]) { float t = readings[i]; readings[i] = readings[j]; readings[j] = t; }
    float distanceCm = readings[valid / 2];

    // Battery voltage reading is optional — wire a divider into an ADC pin if you want this.
    // float batteryV = analogRead(34) * (3.3 / 4095.0) * 2; // example divider ratio

    String payload = String("{\"sensor_id\":\"") + SENSOR_ID +
                      "\",\"distance_cm\":" + String(distanceCm, 1) + "}";

    Serial.print("Sending: ");
    Serial.println(payload);

    LoRa.beginPacket();
    LoRa.print(payload);
    LoRa.endPacket();
  }

  // For real battery deployments, replace this delay with:
  //   esp_sleep_enable_timer_wakeup(SEND_INTERVAL_MS * 1000ULL);
  //   esp_deep_sleep_start();
  // Deep sleep cuts power draw drastically compared to a plain delay().
  delay(SEND_INTERVAL_MS);
}
