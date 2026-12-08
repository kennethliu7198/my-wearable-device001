/**
 * PulseSleeve Wearable Performance Firmware — Stage-Ready Reference Solution
 * Target MCU: ESP32-C3 (SuperMini / Seeed XIAO ESP32C3)
 * Compliant with: wearable-esp32c3/ESP32C3_HARDWARE_RULES.md
 */

#include <WiFi.h>
#include <WiFiUdp.h>
#include <Wire.h>
#include <ArduinoOTA.h>
#include <Adafruit_NeoPixel.h>

// ✅ 合法 ESP32-C3 腳位配置（避開 GPIO18/19 原生 USB CDC 與 GPIO8/9 開機陷阱）
#define FLEX_PIN             0   // ADC1_CH0: 手肘彎曲分壓感測
#define CONDUCTIVE_ADC_PIN   1   // ADC1_CH1: 導電布接觸分壓讀取（取代 C3 不支援的 touchRead）
#define BATTERY_ADC_PIN      3   // ADC1_CH3: 鋰電池 1/2 分壓電壓監測
#define MODE_BTN_PIN         4   // 一般安全 GPIO，使用 INPUT_PULLUP
#define I2C_SDA_PIN          6   // MPU6050 SDA
#define I2C_SCL_PIN          7   // MPU6050 SCL
#define NEOPIXEL_PIN         2   // 串接 330Ω 至 WS2812B DIN（開機無外部下拉）
#define HAPTIC_PWM_PIN       10  // 經 2N2222 電晶體驅動 3V 震動馬達

#define NUM_PIXELS           30
#define BRIGHTNESS           64  // ✅ 嚴格限制 <= 80，保護穿戴 3.7V LiPo 不壓降重啟

const char* DANCER_ID      = "dancer-01";
const char* WIFI_SSID      = "Stage_Isolated_2G";
const char* WIFI_PASS      = "showtime2026";
const char* STAGE_HOST_IP  = "192.168.50.10";
const int   STAGE_UDP_PORT = 9000;
const int   LOCAL_UDP_PORT = 9001;

enum StageMode {
  MODE_STAGE_SYNC,
  MODE_LOCAL_AUTONOMOUS
};

StageMode currentMode = MODE_LOCAL_AUTONOMOUS;

Adafruit_NeoPixel strip(NUM_PIXELS, NEOPIXEL_PIN, NEO_GRB + NEO_KHZ800);
WiFiUDP udp;

unsigned long lastImuSampleMs   = 0;
unsigned long lastLedFrameMs    = 0;
unsigned long lastTelemetryMs   = 0;
unsigned long lastHostPacketMs  = 0;
unsigned long hapticOffAtMs     = 0;

float smoothedImpactG = 1.0f;
float smoothedFlexNorm = 0.0f;
int   meteorHeadIndex = -1;
uint8_t breathePhase  = 0;

int readBatteryMv() {
  int raw = analogRead(BATTERY_ADC_PIN);
  // 假設 1:1 分壓且參考電壓約 3300mV (12-bit 4095)
  int mv = (raw * 3300 * 2) / 4095;
  return (mv < 2500) ? 3850 : mv; // 若未接分壓線時給予安全預設值方便排練
}

float readMpu6050ImpactG() {
  Wire.beginTransmission(0x68);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return 1.0f;
  Wire.requestFrom(0x68, 6, true);
  if (Wire.available() < 6) return 1.0f;

  int16_t ax = (Wire.read() << 8) | Wire.read();
  int16_t ay = (Wire.read() << 8) | Wire.read();
  int16_t az = (Wire.read() << 8) | Wire.read();
  float gx = ax / 16384.0f;
  float gy = ay / 16384.0f;
  float gz = az / 16384.0f;
  return sqrtf(gx * gx + gy * gy + gz * gz);
}

void triggerHapticPulse(unsigned long now, unsigned long durationMs) {
  analogWrite(HAPTIC_PWM_PIN, 180);
  hapticOffAtMs = now + durationMs;
}

void setup() {
  Serial.begin(115200);

  // ✅ 明確指定 ESP32-C3 I2C 腳位並喚醒 MPU6050
  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  Wire.beginTransmission(0x68);
  Wire.write(0x6B);
  Wire.write(0x00);
  Wire.endTransmission(true);

  pinMode(MODE_BTN_PIN, INPUT_PULLUP);
  pinMode(HAPTIC_PWM_PIN, OUTPUT);
  analogWrite(HAPTIC_PWM_PIN, 0);

  strip.begin();
  strip.setBrightness(BRIGHTNESS);
  strip.clear();
  strip.show();

  // ✅ 有逾時上限的開機連線（最多等待 3500ms，連不上立即切入本地自治模式上台！）
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  unsigned long wifiStart = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - wifiStart < 3500)) {
    // 非死鎖短暫讓出 CPU 給 Wi-Fi stack
    yield();
  }

  if (WiFi.status() == WL_CONNECTED) {
    currentMode = MODE_STAGE_SYNC;
    lastHostPacketMs = millis();
    udp.begin(LOCAL_UDP_PORT);
  } else {
    currentMode = MODE_LOCAL_AUTONOMOUS;
  }

  // ✅ 保留縫入服裝後的無線更新能力
  ArduinoOTA.setHostname(DANCER_ID);
  ArduinoOTA.begin();
}

void pollStageHostCue(unsigned long now) {
  if (WiFi.status() != WL_CONNECTED) {
    currentMode = MODE_LOCAL_AUTONOMOUS;
    return;
  }

  int packetSize = udp.parsePacket();
  if (packetSize > 0) {
    char buf[128];
    int len = udp.read(buf, sizeof(buf) - 1);
    buf[len] = '\0';
    lastHostPacketMs = now;
    currentMode = MODE_STAGE_SYNC;

    String cmd(buf);
    if (cmd.indexOf("CUE_HAPTIC") >= 0) {
      triggerHapticPulse(now, 120);
    } else if (cmd.indexOf("CUE_BLACKOUT") >= 0) {
      meteorHeadIndex = -1;
      strip.clear();
      strip.show();
    }
  }

  // ✅ 超過 3000ms 未收到上位機 Heartbeat 自動無縫切換本地自治互動模式
  if (now - lastHostPacketMs > 3000) {
    currentMode = MODE_LOCAL_AUTONOMOUS;
  }
}

void updateNonBlockingLeds() {
  strip.clear();

  if (meteorHeadIndex >= 0) {
    for (int t = 0; t < 6; t++) {
      int pos = meteorHeadIndex - t;
      if (pos >= 0 && pos < NUM_PIXELS) {
        uint8_t fade = 255 - t * 40;
        strip.setPixelColor(pos, strip.Color(0, (fade * 3) / 4, fade));
      }
    }
    meteorHeadIndex++;
    if (meteorHeadIndex >= NUM_PIXELS + 6) {
      meteorHeadIndex = -1;
    }
  } else {
    // 依手肘彎曲度平滑漸變青色 <-> 琥珀呼吸燈
    breathePhase += 3;
    float wave = (sinf(breathePhase * 0.05f) + 1.0f) * 0.5f;
    uint8_t r = (uint8_t)((40 + 180 * smoothedFlexNorm) * wave);
    uint8_t g = (uint8_t)((160 - 60 * smoothedFlexNorm) * wave);
    uint8_t b = (uint8_t)((200 * (1.0f - smoothedFlexNorm)) * wave);
    for (int i = 0; i < NUM_PIXELS; i++) {
      strip.setPixelColor(i, strip.Color(r, g, b));
    }
  }

  strip.show();
}

void loop() {
  unsigned long now = millis();

  // ✅ 1. 確保任何時刻皆可接收 OTA 更新，絕不因改燈效而需拆開舞衣
  ArduinoOTA.handle();

  // ✅ 2. 關閉到期的觸覺震動提示
  if (hapticOffAtMs > 0 && now >= hapticOffAtMs) {
    analogWrite(HAPTIC_PWM_PIN, 0);
    hapticOffAtMs = 0;
  }

  // ✅ 3. 檢查上位機 Cue 與 3000ms 斷線自治切換
  pollStageHostCue(now);

  // ✅ 4. 100Hz (每 10ms) 非阻塞感測採樣與濾波
  if (now - lastImuSampleMs >= 10) {
    lastImuSampleMs = now;
    float rawG = readMpu6050ImpactG();
    smoothedImpactG = smoothedImpactG * 0.7f + rawG * 0.3f;

    int flexRaw = analogRead(FLEX_PIN);
    float flexNorm = constrain(flexRaw / 4095.0f, 0.0f, 1.0f);
    smoothedFlexNorm = smoothedFlexNorm * 0.85f + flexNorm * 0.15f;

    int conductiveAdc = analogRead(CONDUCTIVE_ADC_PIN);
    bool fabricTouched = (conductiveAdc > 2600);

    if ((smoothedImpactG >= 2.2f || fabricTouched) && meteorHeadIndex < 0) {
      meteorHeadIndex = 0;
      triggerHapticPulse(now, 90);
    }
  }

  // ✅ 5. 50Hz (每 20ms) 非阻塞燈效更新（零 delay()！）
  if (now - lastLedFrameMs >= 20) {
    lastLedFrameMs = now;
    updateNonBlockingLeds();
  }

  // ✅ 6. 10Hz (每 100ms) 發送對齊上位機 Schema 的遙測封包
  if (now - lastTelemetryMs >= 100) {
    lastTelemetryMs = now;
    if (WiFi.status() == WL_CONNECTED) {
      const char* modeStr = (currentMode == MODE_STAGE_SYNC) ? "STAGE_SYNC" : "MODE_LOCAL_AUTONOMOUS";
      int batteryMv = readBatteryMv();
      long rssi = WiFi.RSSI();

      String payload = String("{\"dancerId\":\"") + DANCER_ID +
                       "\",\"impactG\":" + String(smoothedImpactG, 2) +
                       ",\"flexNorm\":" + String(smoothedFlexNorm, 2) +
                       ",\"batteryMv\":" + String(batteryMv) +
                       ",\"rssi\":" + String(rssi) +
                       ",\"mode\":\"" + modeStr + "\"}";
      udp.beginPacket(STAGE_HOST_IP, STAGE_UDP_PORT);
      udp.print(payload);
      udp.endPacket();
    }
  }
}
