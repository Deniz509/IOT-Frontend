#include <WiFi.h>
#include <PubSubClient.h>
#include <time.h>

// ===== Wi-Fi =====
const char *WIFI_SSID = "Mahsun tarantino";
const char *WIFI_PASS = "12345678";

// ===== MQTT =====
const char *MQTT_HOST = "172.20.10.3"; // Mosquitto host
const uint16_t MQTT_PORT = 1883;
const char *MQTT_CLIENT_ID = "parking-out-client";
const char *SENSOR_ID = "parking-out-1";
const char *MQTT_TOPIC_EVENTS = "parking/out/events";
const char *MQTT_TOPIC_STATUS = "parking/out/status";
const char LWT_PAYLOAD[] = "{\"sensorId\":\"parking-out-1\",\"status\":\"offline\"}";

// ===== Globals =====
WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);

const int PIR_PIN = 15;
int lastState = LOW;
uint32_t exitCount = 0;
bool timeSynced = false;
unsigned long lastStatusSent = 0;
// Send status less often to reduce Firestore/MQTT write load (was 60s)
const unsigned long STATUS_INTERVAL_MS = 300000; // 5 minutes

// ===== helpers =====
void ensureTimeSync();
void getIsoTimestamp(char *out, size_t len);
void publishStatus(const char *status);
void publishEvent(const char *eventName, bool motionActive);

void connectWiFi(unsigned long timeoutMs = 15000)
{
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setHostname("parking-out-sensor");
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  Serial.print("Connecting to Wi-Fi: ");
  Serial.println(WIFI_SSID);

  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - start < timeoutMs))
  {
    delay(250);
    Serial.print('.');
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED)
  {
    Serial.println("Wi-Fi connected");
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
    ensureTimeSync();
  }
  else
  {
    Serial.println("Wi-Fi timeout, will retry in loop.");
  }
}

void connectMQTT()
{
  mqtt.setServer(MQTT_HOST, MQTT_PORT);

  Serial.print("Connecting to MQTT broker ");
  Serial.print(MQTT_HOST);
  Serial.print(':');
  Serial.println(MQTT_PORT);

  while (!mqtt.connected())
  {
    if (mqtt.connect(MQTT_CLIENT_ID, MQTT_TOPIC_STATUS, 0, true, LWT_PAYLOAD))
    {
      Serial.println("MQTT connected.");
      publishStatus("online");
      lastStatusSent = millis();
    }
    else
    {
      Serial.print("MQTT connect failed, state=");
      Serial.print(mqtt.state());
      Serial.println(" — retrying in 2s");
      delay(2000);
    }
  }
}

void ensureConnected()
{
  if (WiFi.status() != WL_CONNECTED)
  {
    Serial.println("[Wi-Fi] Not connected — reconnecting");
    connectWiFi();
  }
  if (!mqtt.connected())
  {
    Serial.println("[MQTT] Not connected — reconnecting");
    connectMQTT();
  }
}

void ensureTimeSync()
{
  if (timeSynced)
  {
    return;
  }

  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  struct tm timeinfo{};
  const uint8_t maxAttempts = 10;

  for (uint8_t attempt = 0; attempt < maxAttempts; ++attempt)
  {
    if (getLocalTime(&timeinfo, 2000))
    {
      timeSynced = true;
      Serial.println("Time synchronized via NTP.");
      return;
    }
    delay(200);
  }

  Serial.println("Warning: Failed to sync time, falling back to millis.");
}

void getIsoTimestamp(char *out, size_t len)
{
  struct tm timeinfo{};
  if (getLocalTime(&timeinfo))
  {
    strftime(out, len, "%Y-%m-%dT%H:%M:%SZ", &timeinfo);
    return;
  }

  snprintf(out, len, "ms-%lu", static_cast<unsigned long>(millis()));
}

void publishStatus(const char *status)
{
  char timestamp[32];
  getIsoTimestamp(timestamp, sizeof(timestamp));

  char payload[200];
  snprintf(payload,
           sizeof(payload),
           "{\"sensorId\":\"%s\",\"status\":\"%s\",\"count\":%lu,\"timestamp\":\"%s\"}",
           SENSOR_ID,
           status,
           static_cast<unsigned long>(exitCount),
           timestamp);

  mqtt.publish(MQTT_TOPIC_STATUS, payload, true);
}

void publishEvent(const char *eventName, bool motionActive)
{
  char timestamp[32];
  getIsoTimestamp(timestamp, sizeof(timestamp));

  char payload[220];
  snprintf(payload,
           sizeof(payload),
           "{\"sensorId\":\"%s\",\"event\":\"%s\",\"motion\":%s,\"count\":%lu,\"timestamp\":\"%s\"}",
           SENSOR_ID,
           eventName,
           motionActive ? "true" : "false",
           static_cast<unsigned long>(exitCount),
           timestamp);

  mqtt.publish(MQTT_TOPIC_EVENTS, payload, false);
}

void setup()
{
  Serial.begin(115200);
  unsigned long start = millis();
  while (!Serial && millis() - start < 2000)
  {
    delay(10);
  }
  delay(300);

  pinMode(PIR_PIN, INPUT);

  Serial.println("Starting parking_out sensor...");
  connectWiFi();
  connectMQTT();
}

void loop()
{
  ensureConnected();
  mqtt.loop();

  int state = digitalRead(PIR_PIN);
  if (state != lastState)
  {
    if (state == HIGH)
    {
      exitCount++;
      Serial.printf(">>> Vehicle detected leaving, total exits: %lu\n", static_cast<unsigned long>(exitCount));
      publishEvent("vehicle_exited", true);
    }
    else
    {
      Serial.println("<<< Motion ended.");
      publishEvent("motion_cleared", false);
    }
    lastState = state;
  }

  if (millis() - lastStatusSent > STATUS_INTERVAL_MS)
  {
    publishStatus("online");
    lastStatusSent = millis();
  }

  delay(20);
}
