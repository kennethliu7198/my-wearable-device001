/**
 * PulseSleeve Wearable Performance Firmware (Starter Version with Intentional Bugs)
 * Target MCU: ESP32-C3 (SuperMini / Seeed XIAO ESP32C3)
 * Sensors: MPU6050 (I2C), Flex Sensor (Analog), Conductive Fabric Patch
 * Actuators: 30x WS2812B NeoPixel Strip, 3V ERM Vibration Motor (via 2N2222 NPN)
 *
 * ⚠️ 注意：本初版檔案植有穿戴展演常見的硬體腳位幻覺與舞台卡死風險（供 WEAR-01 & WEAR-02 多 Agent 實戰修復）
 */

#include <WiFi.h>
#include <WiFiUdp.h>
#include <Wire.h>
#include <ArduinoOTA.h>
#include <Adafruit_NeoPixel.h>

// ❌ [WEAR-01 BUG]: GPIO34 在舊款 ESP32 存在，但在 ESP32-C3 完全不存在！
#define FLEX_PIN          34
// ❌ [WEAR-01 BUG]: 擬用硬體電容觸控腳位，但 ESP32-C3 不支援 touchRead()！
#define TOUCH_FABRIC_PIN  4
// ❌ [WEAR-01 BUG]: GPIO9 為 ESP32-C3 Strapping Pin，外部下拉將導致開機卡在燒錄模式！
#define MODE_BTN_PIN      9

#define NEOPIXEL_PIN      2
#define NUM_PIXELS        30
// ❌ [WEAR-01 BUG]: 全亮 255 在 30 顆燈珠下高達 1.8A，會使穿戴小型鋰電池瞬間壓降重開機！
#define BRIGHTNESS        255

#define HAPTIC_PWM_PIN    10

const char* WIFI_SSID     = "Stage_Isolated_2G";
const char* WIFI_PASS     = "showtime2026";
const char* STAGE_HOST_IP = "192.168.50.10";
const int   STAGE_UDP_PORT = 9000;

Adafruit_NeoPixel strip(NUM_PIXELS, NEOPIXEL_PIN, NEO_GRB + NEO_KHZ800);
WiFiUDP udp;

void setup() {
  Serial.begin(115200);

  // ❌ [WEAR-01 BUG]: 未明確指定 ESP32-C3 的 Wire.begin(SDA, SCL) 腳位
  Wire.begin();

  pinMode(MODE_BTN_PIN, INPUT);
  pinMode(HAPTIC_PWM_PIN, OUTPUT);

  strip.begin();
  strip.setBrightness(BRIGHTNESS);
  strip.show();

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  // ❌ [WEAR-02 BUG]: 若劇場路由器斷電或移至無 Wi-Fi 排練室，此無限迴圈將使整件舞衣死當黑屏！
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  ArduinoOTA.setHostname("dancer-01-c3");
  ArduinoOTA.begin();
}

void triggerMeteorSweep() {
  // ❌ [WEAR-02 BUG]: 阻塞式 for + delay(40) 耗時超過 1.2 秒，期間完全漏接手勢與舞台 Cue！
  for (int i = 0; i < NUM_PIXELS; i++) {
    strip.setPixelColor(i, strip.Color(0, 220, 255));
    strip.show();
    delay(40);
  }
}

void loop() {
  // ❌ [WEAR-02 BUG]: 遺漏 ArduinoOTA.handle()，服裝縫合後將無法進行第二次無線更新！

  int flexRaw = analogRead(FLEX_PIN);
  // ❌ [WEAR-01 BUG]: ESP32-C3 編譯時會報錯 'touchRead' was not declared in this scope
  int fabricTouch = touchRead(TOUCH_FABRIC_PIN);

  // 模擬讀取加速度峰值
  float accMag = 1.0f;
  if (fabricTouch < 30 || accMag > 2.2f) {
    triggerMeteorSweep();
  }

  // ❌ [WEAR-02 BUG]: 欄位名稱未對齊上位機規範，且缺乏斷線 3000ms 切換 MODE_LOCAL_AUTONOMOUS 降級保護
  String payload = "{\"id\":\"dancer-01\",\"acc_mag\":" + String(accMag, 2) +
                   ",\"flex\":" + String(flexRaw) + "}";
  udp.beginPacket(STAGE_HOST_IP, STAGE_UDP_PORT);
  udp.print(payload);
  udp.endPacket();

  delay(100);
}
