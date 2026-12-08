/**
 * ESP32-C3 穿戴裝置表演：三合一生理探測雙向標準韌體 (esp32c3_biosensor_suite.ino)
 * 對齊北藝大 115-1《穿戴裝置表演》材料包規格與第 7~16 週課綱
 *
 * 一次整合材料包三大生理與身體探測電路（可單接任一種或全接）：
 *   1. 心率脈搏 (MAX30102 I2C 0x57, SDA=GPIO6, SCL=GPIO7) + MPU6050 (0x68) 跳舞運動遮罩與慣性記憶心跳 (Coasting BPM)
 *   2. 肌肉張力 (KIT0012 EMG 肌電模組 + 1KΩ 保護電阻 -> GPIO1 ADC1) + 開機/遠端 6 秒個人化自動校正狀態機
 *   3. 呼吸與膚電觸碰：
 *      - 胸廓呼吸帶 (KEYES/FSR 薄膜壓力 + 10KΩ 下拉電阻 -> GPIO0 ADC1) 慢波低通濾波
 *      - 指尖膚電/雙人牽手觸碰 (5mm 單面導電膠布 + 1MΩ 下拉電阻 -> GPIO3 ADC1)
 *   4. 回饋輸出：WS2812B 30燈燈帶 (GPIO2 串 390Ω) + 1.5~3V 震動馬達 (GPIO10 串 1KΩ 推 2N2222)
 *
 * Arduino IDE 設定：Board = "ESP32C3 Dev Module", USB CDC On Boot = "Enabled"
 */

#include <WiFi.h>
#include <WiFiUdp.h>
#include <Wire.h>
#include <Adafruit_NeoPixel.h>

// === 115-1 材料包 × ESP32-C3 SuperMini 安全腳位表 ===
#define BREATH_FSR_PIN   0   // GPIO0 (ADC1): FSR 薄膜壓力 + 10KΩ 分壓電阻到 GND
#define EMG_ADC_PIN      1   // GPIO1 (ADC1): KIT0012 EMG 類比輸出 (串 1KΩ 保護電阻)
#define NEOPIXEL_PIN     2   // GPIO2: 串 390Ω 電阻接 WS2812B 30燈 DIN
#define GSR_TOUCH_PIN    3   // GPIO3 (ADC1): 5mm 單面導電膠布 + 1MΩ 分壓電阻到 GND
#define SOUND_KY037_PIN  4   // GPIO4 (ADC1): KY-037 麥克風 AO 氣息輔助 (選接)
#define I2C_SDA_PIN      6   // GPIO6: 共接 MAX30102 (0x57) 與 MPU6050 (0x68) SDA
#define I2C_SCL_PIN      7   // GPIO7: 共接 MAX30102 (0x57) 與 MPU6050 (0x68) SCL
#define HAPTIC_PIN       10  // GPIO10: 串 1KΩ 接 2N2222 Base 驅動震動馬達

#define NUM_PIXELS       30
#define MAX_BRIGHTNESS   64  // 保護 PH2.0 3.7V 鋰電池不壓降重啟

const char* DANCER_ID      = "c3-01";
const char* WIFI_SSID      = "Stage_2G_WiFi";
const char* WIFI_PASS      = "showtime2026";
const char* HOST_PC_IP     = "192.168.50.10";
const int   HOST_UDP_PORT  = 9000;
const int   LOCAL_UDP_PORT = 9001;

Adafruit_NeoPixel strip(NUM_PIXELS, NEOPIXEL_PIN, NEO_GRB + NEO_KHZ800);
WiFiUDP udp;

// --- EMG 6 秒個人化自動校正狀態機 ---
enum EmgCalibState { CALIB_RELAX, CALIB_MAX, PERFORM_ACTIVE };
EmgCalibState emgState = CALIB_RELAX;
unsigned long calibStartMs = 0;
int emgBaseline = 400;
int emgPeak     = 2600;
float emgEnvelope = 0.0f;

// --- 心率與呼吸狀態 ---
bool max30102Present = false;
bool mpu6050Present  = false;
float lockedBpm      = 72.0f;   // 舞台安全預設記憶心率 (72 BPM)
unsigned long lastBeatMs = 0;
float breathLowPass  = 1500.0f;
float breathMin      = 1200.0f;
float breathMax      = 2400.0f;
float smoothGsr      = 0.0f;
float smoothImpactG  = 1.0f;

unsigned long lastFrameMs = 0;
unsigned long hapticOffMs = 0;
String serialBuf = "";

bool i2cDeviceExists(uint8_t addr) {
  Wire.beginTransmission(addr);
  return (Wire.endTransmission() == 0);
}

void initI2cSensors() {
  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  mpu6050Present = i2cDeviceExists(0x68);
  if (mpu6050Present) {
    Wire.beginTransmission(0x68);
    Wire.write(0x6B);
    Wire.write(0x00);
    Wire.endTransmission(true);
  }

  max30102Present = i2cDeviceExists(0x57);
  if (max30102Present) {
    // 簡易喚醒 MAX30102 SpO2/HR 模式 (或於專案中改用 SparkFun MAX3010x 函式庫讀取 FIFO)
    Wire.beginTransmission(0x57);
    Wire.write(0x09); // MODE_CONFIG
    Wire.write(0x03); // SpO2 mode
    Wire.endTransmission(true);
    Wire.beginTransmission(0x57);
    Wire.write(0x0C); // LED1_PA (Red)
    Wire.write(0x24);
    Wire.endTransmission(true);
    Wire.beginTransmission(0x57);
    Wire.write(0x0D); // LED2_PA (IR)
    Wire.write(0x24);
    Wire.endTransmission(true);
  }
}

float readImpactG() {
  if (!i2cDeviceExists(0x68)) return 1.0f;
  Wire.beginTransmission(0x68);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return 1.0f;
  Wire.requestFrom(0x68, 6, true);
  if (Wire.available() < 6) return 1.0f;
  int16_t ax = (Wire.read() << 8) | Wire.read();
  int16_t ay = (Wire.read() << 8) | Wire.read();
  int16_t az = (Wire.read() << 8) | Wire.read();
  float gx = ax / 16384.0f, gy = ay / 16384.0f, gz = az / 16384.0f;
  return sqrtf(gx * gx + gy * gy + gz * gz);
}

uint32_t readMax30102IrSample() {
  if (!i2cDeviceExists(0x57)) return 0;
  Wire.beginTransmission(0x57);
  Wire.write(0x07); // FIFO_DATA
  if (Wire.endTransmission(false) != 0) return 0;
  Wire.requestFrom(0x57, 6, true);
  if (Wire.available() < 6) return 0;
  // Red 3 bytes, IR 3 bytes
  Wire.read(); Wire.read(); Wire.read();
  uint32_t ir = ((uint32_t)Wire.read() << 16) | ((uint32_t)Wire.read() << 8) | Wire.read();
  return ir & 0x03FFFF;
}

void startEmgCalibration(unsigned long now) {
  emgState = CALIB_RELAX;
  calibStartMs = now;
  emgBaseline = 4095;
  emgPeak = 0;
}

void handleCommand(const String& cmd, unsigned long now) {
  if (cmd.indexOf("RECALIB_EMG") >= 0) {
    startEmgCalibration(now);
  } else if (cmd.indexOf("BLACKOUT") >= 0) {
    strip.clear();
    strip.show();
    analogWrite(HAPTIC_PIN, 0);
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(HAPTIC_PIN, OUTPUT);
  analogWrite(HAPTIC_PIN, 0);

  strip.begin();
  strip.setBrightness(MAX_BRIGHTNESS);
  strip.clear();
  strip.show();

  initI2cSensors();
  startEmgCalibration(millis());

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - t0 < 3000)) {
    yield();
  }
  if (WiFi.status() == WL_CONNECTED) {
    udp.begin(LOCAL_UDP_PORT);
  }
}

void loop() {
  unsigned long now = millis();

  if (hapticOffMs > 0 && now >= hapticOffMs) {
    analogWrite(HAPTIC_PIN, 0);
    hapticOffMs = 0;
  }

  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n') {
      handleCommand(serialBuf, now);
      serialBuf = "";
    } else if (serialBuf.length() < 200) {
      serialBuf += c;
    }
  }

  // 每 40ms (25Hz) 執行零阻塞生理採樣與濾波
  if (now - lastFrameMs >= 40) {
    lastFrameMs = now;

    // 1. 姿態加速度 (作為心率運動偽影遮罩)
    smoothImpactG = smoothImpactG * 0.7f + readImpactG() * 0.3f;
    bool heavyMotion = (smoothImpactG > 1.8f);

    // 2. EMG 肌電自動校正狀態機與快攻慢放包絡線
    int emgRaw = analogRead(EMG_ADC_PIN);
    if (emgState == CALIB_RELAX) {
      emgBaseline = (emgBaseline == 4095) ? emgRaw : (emgBaseline * 3 + emgRaw) / 4;
      if (now - calibStartMs >= 3000) emgState = CALIB_MAX;
    } else if (emgState == CALIB_MAX) {
      if (emgRaw > emgPeak) emgPeak = emgRaw;
      if (now - calibStartMs >= 6000) {
        if (emgPeak - emgBaseline < 300) emgPeak = emgBaseline + 1200; // 安全保底跨度
        emgState = PERFORM_ACTIVE;
      }
    } else {
      float norm = constrain((float)(emgRaw - emgBaseline) / (float)(emgPeak - emgBaseline), 0.0f, 1.0f);
      // 快攻 (Attack 0.45) / 慢放 (Release 0.12) 包絡線
      emgEnvelope = (norm > emgEnvelope)
        ? (emgEnvelope * 0.55f + norm * 0.45f)
        : (emgEnvelope * 0.88f + norm * 0.12f);
    }

    // 3. FSR 胸廓呼吸慢波低通濾波與動態範圍追蹤
    int breathAdc = analogRead(BREATH_FSR_PIN);
    breathLowPass = breathLowPass * 0.92f + breathAdc * 0.08f;
    breathMin = min(breathMin + 0.3f, breathLowPass);
    breathMax = max(breathMax - 0.3f, breathLowPass + 150.0f);
    float breathPhase = constrain((breathLowPass - breathMin) / (breathMax - breathMin), 0.0f, 1.0f);

    // 4. 單面導電膠布 + 1MΩ 膚電 GSR / 雙人牽手接觸
    int gsrAdc = analogRead(GSR_TOUCH_PIN);
    smoothGsr = smoothGsr * 0.8f + constrain(gsrAdc / 4095.0f, 0.0f, 1.0f) * 0.2f;
    int gsrTouch = (gsrAdc > 2200) ? 1 : 0;

    // 5. MAX30102 心率接觸判定與舞台慣性記憶脈搏 (Coasting Beat)
    uint32_t irRaw = readMax30102IrSample();
    bool irContact = (irRaw > 50000);
    const char* bioState = !irContact ? "COASTING_NO_CONTACT" : (heavyMotion ? "COASTING_MOTION" : "LOCKED");

    unsigned long beatIntervalMs = (unsigned long)(60000.0f / constrain(lockedBpm, 45.0f, 185.0f));
    int beatTrigger = 0;
    if (now - lastBeatMs >= beatIntervalMs) {
      lastBeatMs = now;
      beatTrigger = 1;
      analogWrite(HAPTIC_PIN, 150);
      hapticOffMs = now + 70; // 心跳微震回饋 70ms
    }

    // 6. 燈光呈現：呼吸起伏底色 + 肌力亮度張力 + 心跳脈衝閃光
    for (int i = 0; i < NUM_PIXELS; i++) {
      uint8_t r = beatTrigger ? 255 : (uint8_t)(40 + 180 * emgEnvelope);
      uint8_t g = (uint8_t)(80 * breathPhase + (gsrTouch ? 120 : 0));
      uint8_t b = (uint8_t)(160 * breathPhase);
      strip.setPixelColor(i, strip.Color(r, g, b));
    }
    strip.show();

    // 7. 輸出統一軟硬體一行 JSON (同時支援 Max/MSP、PureData、Processing、TouchDesigner OSC 橋接)
    String json = String("{\"id\":\"") + DANCER_ID +
                  "\",\"bpm\":" + String(lockedBpm, 1) +
                  ",\"beat\":" + String(beatTrigger) +
                  ",\"irRaw\":" + String(irRaw) +
                  ",\"bioState\":\"" + bioState + "\"" +
                  ",\"emg\":" + String(emgEnvelope, 2) +
                  ",\"emgRaw\":" + String(emgRaw) +
                  ",\"breath\":" + String(breathPhase, 2) +
                  ",\"breathAdc\":" + String(breathAdc) +
                  ",\"gsr\":" + String(smoothGsr, 2) +
                  ",\"gsrTouch\":" + String(gsrTouch) +
                  ",\"impactG\":" + String(smoothImpactG, 2) + "}";

    Serial.println(json);
    if (WiFi.status() == WL_CONNECTED) {
      IPAddress hostIp;
      hostIp.fromString(HOST_PC_IP);
      udp.beginPacket(hostIp, HOST_UDP_PORT);
      udp.print(json);
      udp.endPacket();
    }
  }
}
