/**
 * ESP32-C3 軟硬體雙向聯調標準韌體 (esp32c3_bidirectional.ino)
 *
 * 功能亮點：
 *   1. 雙通道同步支援：插 USB 線時走 Serial (115200)，拔線接鋰電池上台時自動走 Wi-Fi UDP (:9000)，講同一種一行 JSON 格式！
 *   2. 內建硬體自檢：自動偵測 MPU6050 (0x68) 是否接妥並在 JSON 回報 "imuOk": true/false，方便 Agent 1 抓出接線錯誤。
 *   3. 雙向互動：除了把感測數據送到電腦/TouchDesigner，也能即時接收電腦或 AI 送來的點燈與震動指令！
 *
 * Arduino IDE 設定提醒：
 *   - Board: "ESP32C3 Dev Module" (或 "XIAO_ESP32C3")
 *   - USB CDC On Boot: "Enabled"  <-- ★ 必開！否則電腦 USB 讀不到 Serial 訊息！
 */

#include <WiFi.h>
#include <WiFiUdp.h>
#include <Wire.h>
#include <Adafruit_NeoPixel.h>

// === ESP32-C3 安全腳位定義（對齊 HARDWARE_TO_SOFTWARE_GUIDE.md）===
#define FLEX_ADC_PIN   0   // GPIO0 (ADC1): 彎曲 / 光敏 / 壓力感測器 (需搭配 10kΩ 分壓電阻到 GND)
#define NEOPIXEL_PIN   2   // GPIO2: WS2812B 燈條 DIN (串接 330Ω，5V 與 C3 務必共地 GND！)
#define BATTERY_PIN    3   // GPIO3 (ADC1): 鋰電池分壓監測 (選接)
#define BTN_PIN        4   // GPIO4: 按鈕或 TTP223 觸控模組 (INPUT_PULLUP)
#define I2C_SDA_PIN    6   // GPIO6: MPU6050 SDA
#define I2C_SCL_PIN    7   // GPIO7: MPU6050 SCL
#define HAPTIC_PIN     10  // GPIO10: 經 2N2222 電晶體驅動 3V 震動馬達

#define NUM_PIXELS     12  // 依實際燈環/燈條顆數調整 (12 ~ 30)
#define MAX_BRIGHTNESS 64  // 穿戴安全限流 (<= 80)

// === 無線舞台設定（若僅用 USB 線桌面排練，連不上 Wi-Fi 也會在 3 秒後自動跳過不卡死！）===
const char* DANCER_ID      = "c3-01";
const char* WIFI_SSID      = "Stage_2G_WiFi";
const char* WIFI_PASS      = "showtime2026";
const char* HOST_PC_IP     = "192.168.50.10"; // 舞台電腦的區域網路 IP
const int   HOST_UDP_PORT  = 9000;
const int   LOCAL_UDP_PORT = 9001;

Adafruit_NeoPixel strip(NUM_PIXELS, NEOPIXEL_PIN, NEO_GRB + NEO_KHZ800);
WiFiUDP udp;
IPAddress lastRemoteIp;
uint16_t  lastRemotePort = 0;

bool imuConnected = false;
unsigned long lastSampleMs = 0;
unsigned long hapticOffMs  = 0;
unsigned long cueHoldUntilMs = 0;

float smoothAx = 0.0f, smoothAy = 0.0f, smoothAz = 1.0f;
float smoothImpactG = 1.0f;
float smoothFlex = 0.0f;
String serialRxBuf = "";

bool probeMpu6050() {
  Wire.beginTransmission(0x68);
  return (Wire.endTransmission() == 0);
}

void initMpu6050() {
  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  if (probeMpu6050()) {
    Wire.beginTransmission(0x68);
    Wire.write(0x6B); // PWR_MGMT_1
    Wire.write(0x00); // Wake up
    Wire.endTransmission(true);
    imuConnected = true;
  } else {
    imuConnected = false;
  }
}

void readImu() {
  if (!probeMpu6050()) {
    imuConnected = false;
    smoothImpactG = 1.0f;
    return;
  }
  if (!imuConnected) initMpu6050();

  Wire.beginTransmission(0x68);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return;
  Wire.requestFrom(0x68, 6, true);
  if (Wire.available() < 6) return;

  int16_t rawAx = (Wire.read() << 8) | Wire.read();
  int16_t rawAy = (Wire.read() << 8) | Wire.read();
  int16_t rawAz = (Wire.read() << 8) | Wire.read();

  float ax = rawAx / 16384.0f;
  float ay = rawAy / 16384.0f;
  float az = rawAz / 16384.0f;
  float mag = sqrtf(ax * ax + ay * ay + az * az);

  smoothAx = smoothAx * 0.7f + ax * 0.3f;
  smoothAy = smoothAy * 0.7f + ay * 0.3f;
  smoothAz = smoothAz * 0.7f + az * 0.3f;
  smoothImpactG = smoothImpactG * 0.65f + mag * 0.35f;
}

void setAllPixels(uint8_t r, uint8_t g, uint8_t b) {
  for (int i = 0; i < NUM_PIXELS; i++) {
    strip.setPixelColor(i, strip.Color(r, g, b));
  }
  strip.show();
}

int extractJsonInt(const String& json, const char* key, int fallback) {
  String pattern = String("\"") + key + "\":";
  int idx = json.indexOf(pattern);
  if (idx < 0) return fallback;
  int start = idx + pattern.length();
  while (start < (int)json.length() && json[start] == ' ') start++;
  int end = start;
  while (end < (int)json.length() && (isDigit(json[end]) || json[end] == '-')) end++;
  return json.substring(start, end).toInt();
}

// 處理由電腦軟體或 AI Agent 反向送來的控制指令（USB Serial 與 UDP 共用！）
void handleIncomingCommand(const String& line, unsigned long now) {
  if (line.indexOf("\"PING\"") >= 0) {
    String pong = String("{\"ack\":\"PONG\",\"id\":\"") + DANCER_ID +
                  "\",\"imuOk\":" + (imuConnected ? "true" : "false") + "}";
    Serial.println(pong);
    return;
  }

  if (line.indexOf("\"BLACKOUT\"") >= 0) {
    setAllPixels(0, 0, 0);
    analogWrite(HAPTIC_PIN, 0);
    cueHoldUntilMs = now + 3000;
    return;
  }

  if (line.indexOf("\"CUE\"") >= 0 || line.indexOf("\"LED\"") >= 0) {
    int r = constrain(extractJsonInt(line, "r", 0), 0, 255);
    int g = constrain(extractJsonInt(line, "g", 200), 0, 255);
    int b = constrain(extractJsonInt(line, "b", 255), 0, 255);
    int vibeMs = constrain(extractJsonInt(line, "vibeMs", 0), 0, 1000);

    setAllPixels((uint8_t)r, (uint8_t)g, (uint8_t)b);
    cueHoldUntilMs = now + 1500;

    if (vibeMs > 0) {
      analogWrite(HAPTIC_PIN, 190);
      hapticOffMs = now + (unsigned long)vibeMs;
    }
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(BTN_PIN, INPUT_PULLUP);
  pinMode(HAPTIC_PIN, OUTPUT);
  analogWrite(HAPTIC_PIN, 0);

  strip.begin();
  strip.setBrightness(MAX_BRIGHTNESS);
  setAllPixels(0, 30, 15); // 開機微亮綠光代表電源與共地正常

  initMpu6050();

  // 嘗試連線 Wi-Fi（最多等 3 秒，就算只插 USB 線在教室沒連 Wi-Fi 也絕不卡死！）
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  unsigned long startMs = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - startMs < 3000)) {
    yield();
  }
  if (WiFi.status() == WL_CONNECTED) {
    udp.begin(LOCAL_UDP_PORT);
  }
}

void loop() {
  unsigned long now = millis();

  // 1. 關閉到期的震動馬達
  if (hapticOffMs > 0 && now >= hapticOffMs) {
    analogWrite(HAPTIC_PIN, 0);
    hapticOffMs = 0;
  }

  // 2. 非阻塞讀取電腦端 USB Serial 送來的指令
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n') {
      serialRxBuf.trim();
      if (serialRxBuf.length() > 0) {
        handleIncomingCommand(serialRxBuf, now);
      }
      serialRxBuf = "";
    } else if (serialRxBuf.length() < 256) {
      serialRxBuf += c;
    }
  }

  // 3. 非阻塞讀取電腦端 Wi-Fi UDP 送來的指令
  if (WiFi.status() == WL_CONNECTED) {
    int pktSize = udp.parsePacket();
    if (pktSize > 0) {
      char buf[256];
      int len = udp.read(buf, sizeof(buf) - 1);
      buf[len] = '\0';
      lastRemoteIp = udp.remoteIP();
      lastRemotePort = udp.remotePort();
      handleIncomingCommand(String(buf), now);
    }
  }

  // 4. 每 40ms (25Hz) 採樣感測器並同步從 USB Serial 與 Wi-Fi UDP 送出一行 JSON
  if (now - lastSampleMs >= 40) {
    lastSampleMs = now;
    readImu();

    int rawAdc = analogRead(FLEX_ADC_PIN);
    float flex = constrain(rawAdc / 4095.0f, 0.0f, 1.0f);
    smoothFlex = smoothFlex * 0.8f + flex * 0.2f;
    int btnPressed = (digitalRead(BTN_PIN) == LOW) ? 1 : 0;

    // 若目前沒有電腦端強制覆蓋燈色，則由本地揮手與彎曲感測器即時驅動燈條（離線亦能獨立表演！）
    if (now >= cueHoldUntilMs) {
      if (smoothImpactG >= 2.2f || btnPressed) {
        setAllPixels(0, 230, 255); // 揮手爆發：青白閃光
      } else {
        uint8_t r = (uint8_t)(30 + 200 * smoothFlex);
        uint8_t g = (uint8_t)(140 - 60 * smoothFlex);
        uint8_t b = (uint8_t)(190 * (1.0f - smoothFlex));
        setAllPixels(r, g, b);
      }
    }

    String json = String("{\"id\":\"") + DANCER_ID +
                  "\",\"imuOk\":" + (imuConnected ? "true" : "false") +
                  ",\"ax\":" + String(smoothAx, 2) +
                  ",\"ay\":" + String(smoothAy, 2) +
                  ",\"az\":" + String(smoothAz, 2) +
                  ",\"impactG\":" + String(smoothImpactG, 2) +
                  ",\"flex\":" + String(smoothFlex, 2) +
                  ",\"rawAdc\":" + String(rawAdc) +
                  ",\"btn\":" + String(btnPressed) +
                  ",\"batMv\":3880}";

    // 通道 A：有線 USB Serial 輸出
    Serial.println(json);

    // 通道 B：無線 Wi-Fi UDP 輸出
    if (WiFi.status() == WL_CONNECTED) {
      IPAddress targetIp;
      targetIp.fromString(HOST_PC_IP);
      udp.beginPacket(lastRemotePort ? lastRemoteIp : targetIp, HOST_UDP_PORT);
      udp.print(json);
      udp.endPacket();
    }
  }
}
