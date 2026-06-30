/*
  SMART BIN — LoRa GATEWAY (sits at a fixed point with WiFi coverage, e.g. the market office)
  Board: ESP32 + LoRa module (same model as the sensor nodes)

  What it does:
  1. Listens continuously for LoRa packets from any sensor node.
  2. Parses the JSON payload {"sensor_id":"BIN01","distance_cm":42.3}.
  3. Forwards it to the Node.js backend over WiFi as an HTTP POST.

  Libraries needed (Arduino Library Manager):
    - "LoRa" by Sandeep Mistry
    - "ArduinoJson" by Benoit Blanchon
  Built-in: WiFi.h, HTTPClient.h (come with the ESP32 board package)

  WIRING: same LoRa pin layout as sensor_node.ino, no ultrasonic sensor needed here.
*/

#include <SPI.h>
#include <LoRa.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// ---- WiFi credentials ----
const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// ---- Backend ----
// Use your computer's LAN IP while testing locally, e.g. "http://192.168.1.50:5000"
// (NOT "localhost" — that means "this ESP32 itself" to the device, not your PC.)
const char* BACKEND_URL = "http://192.168.1.50:5000/api/sensors/data";
const char* DEVICE_API_KEY = "change_this_device_key"; // must match backend/.env DEVICE_API_KEY

// ---- LoRa pins (must match sensor_node.ino) ----
#define LORA_SS   5
#define LORA_RST  14
#define LORA_DIO0 26

void connectWiFi() {
  Serial.print("Connecting to WiFi");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.println("\nWiFi connected: " + WiFi.localIP().toString());
}

void setup() {
  Serial.begin(115200);
  connectWiFi();

  LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);
  if (!LoRa.begin(433E6)) { // must match the frequency used in sensor_node.ino
    Serial.println("LoRa init failed. Check wiring.");
    while (true) { delay(1000); }
  }
  Serial.println("LoRa gateway listening...");
}

void forwardToBackend(const String& jsonPayload) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi dropped, reconnecting...");
    connectWiFi();
  }

  HTTPClient http;
  http.begin(BACKEND_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", DEVICE_API_KEY);

  int code = http.POST(jsonPayload);
  Serial.print("Backend response: ");
  Serial.println(code);
  if (code > 0) {
    Serial.println(http.getString());
  }
  http.end();
}

void loop() {
  int packetSize = LoRa.parsePacket();
  if (packetSize) {
    String received = "";
    while (LoRa.available()) {
      received += (char)LoRa.read();
    }
    Serial.print("LoRa packet received: ");
    Serial.println(received);

    // Validate it's well-formed JSON before forwarding (sensor_node.ino already
    // sends {"sensor_id":"...","distance_cm":...})
    StaticJsonDocument<128> doc;
    DeserializationError err = deserializeJson(doc, received);
    if (!err) {
      forwardToBackend(received);
    } else {
      Serial.println("Ignored malformed packet.");
    }
  }
}
