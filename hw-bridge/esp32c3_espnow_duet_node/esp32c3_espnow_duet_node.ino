/**
 * ESP32-C3 雙人穿戴共演：免抄 MAC 分組 ESP-NOW 多合一標準韌體 (esp32c3_espnow_duet_node.ino)
 * 對齊北藝大 115-1《穿戴裝置表演》全材料包元件與第 11~16 週課綱
 *
 * ★ 三大課堂救星設計：
 *   1. 免抄寫 MAC 位址、同教室 20 組不互搶：
 *      只需設定組別 `#define GROUP_ID 1` (第 1~20 組)，再把一塊設 `NODE_ROLE 1` (舞者 A)、另一塊設 `NODE_ROLE 2` (舞者 B)，上電即完成 <5ms 雙向配對！
 *   2. 同時相容 Arduino-ESP32 2.x 與 3.x 核心（自動處理 OnDataRecv 參數差異，全班電腦版本不同也能編譯通過！）。
 *   3. 內建零函式庫 MAX7219 8x8 矩陣驅動（避開舊版 LedControl.h 在 RISC-V ESP32-C3 編譯失敗問題）+ WS2812B 流光拋接 + 震動馬達 + 舞台 USB Dongle 模式 (NODE_ROLE 0)！
 */

#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <Wire.h>
#include <Adafruit_NeoPixel.h>

// =====================================================================
// ★ 學生燒錄前只需修改這兩行！
// =====================================================================
#define GROUP_ID    1   // 請填入你們這組的組別編號 (1 ~ 30)，同組才會互相連線！
#define NODE_ROLE   1   // 1 = 舞者 A ｜ 2 = 舞者 B ｜ 0 = 插在電腦 USB 的舞台接收發射盒 (Stage Dongle)

// === 115-1 材料包多合一安全腳位配置 (對照 KIT_115_1_COMPONENT_WIRING_ATLAS.md) ===
#define ANALOG_A_PIN   0   // GPIO0 (ADC1): CDS 光敏 / FSR 呼吸帶 (+10KΩ) / 1KΩ 可變電阻
#define ANALOG_B_PIN   1   // GPIO1 (ADC1): KIT0012 EMG 肌電 (+1KΩ) / KY-037 麥克風
#define NEOPIXEL_PIN   2   // GPIO2: 串 390Ω 接 WS2812B 30燈 DIN
#define PIEZO_GSR_PIN  3   // GPIO3 (ADC1): 鞋底 35φ 壓電片 / 單面導電膠布 (+1MΩ)
#define MAX_CLK_PIN    4   // GPIO4: MAX7219 CLK (或輕觸開關/超音波分壓 Echo)
#define MAX_CS_PIN     5   // GPIO5: MAX7219 CS  (或 5mm 狀態 LED)
#define I2C_SDA_PIN    6   // GPIO6: MPU6050 (0x68) & MAX30102 (0x57) SDA
#define I2C_SCL_PIN    7   // GPIO7: MPU6050 (0x68) & MAX30102 (0x57) SCL
#define HAPTIC_PIN     10  // GPIO10: 串 1KΩ 接 2N2222 Base 驅動 DC 震動馬達
#define MAX_DIN_PIN    20  // GPIO20: MAX7219 DIN (8x8 點陣資料腳)
#define BTN_PIN        21  // GPIO21: 12x12 輕觸開關 / 金屬四合扣對碰 (INPUT_PULLUP)

#define NUM_PIXELS     30
#define MAX_BRIGHTNESS 64
#define ESPNOW_CHANNEL 1

// === 雙人與舞台接收盒共用的二進位緊湊封包契約 (__attribute__((packed)) 確保跨板 100% 對齊！) ===
enum DuetEventType : uint8_t {
  EVT_HEARTBEAT  = 0,  // 常態 20Hz 雙人感測狀態同步
  EVT_THROW_BALL = 1,  // 揮手拋出光球！
  EVT_STOMP_WAVE = 2,  // 壓電踏步 / 導電布觸碰衝擊波！
  EVT_STAGE_CUE  = 3,  // 舞台電腦透過 Dongle 下發全場控燈與震動 Cue
  EVT_BLACKOUT   = 4   // 舞台全場緊急暗場
};

typedef struct __attribute__((packed)) {
  uint16_t magic;       // 固定 0xC3D2 識別碼
  uint8_t  groupId;     // 組別隔離 (1~30)
  uint8_t  senderRole;  // 0=Dongle, 1=DancerA, 2=DancerB
  uint8_t  eventType;   // DuetEventType
  uint16_t impactG_x100;// 揮臂 G 值 * 100 (如 245 代表 2.45G)
  uint16_t analogA;     // 0~4095 (光敏 / FSR 呼吸 / 旋鈕)
  uint16_t analogB;     // 0~4095 (EMG 肌電 / KY-037 聲音)
  uint16_t piezoGsr;    // 0~4095 (壓電踏步 / 導電布觸碰)
  uint8_t  hueOrR;      // 顏色 R
  uint8_t  g;           // 顏色 G
  uint8_t  b;           // 顏色 B
  uint16_t vibeMs;      // 觸發對方手腕震動毫秒數
} DuetPacket;

const uint8_t BROADCAST_MAC[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

Adafruit_NeoPixel strip(NUM_PIXELS, NEOPIXEL_PIN, NEO_GRB + NEO_KHZ800);

volatile bool hasPartnerPacket = false;
DuetPacket latestPartnerPkt;
unsigned long lastPartnerSeenMs = 0;

unsigned long lastTickMs   = 0;
unsigned long lastThrowMs  = 0;
unsigned long hapticOffMs  = 0;
int flyingBallPos          = -1; // >=0 代表光球正在自己袖口飛行
int incomingBallPos        = -1; // >=0 代表接到夥伴拋來的光球逆向飛入！
bool blackoutActive        = false;
String serialRx            = "";

// === 零函式庫 MAX7219 8x8 點陣輕量驅動 (相容 RISC-V ESP32-C3) ===
const uint8_t ICON_IDLE[8]  = {0x00,0x00,0x18,0x3C,0x3C,0x18,0x00,0x00}; // 中心小光核
const uint8_t ICON_HEART[8] = {0x00,0x66,0xFF,0xFF,0xFF,0x7E,0x3C,0x18}; // 雙人連線愛心
const uint8_t ICON_BURST[8] = {0x81,0x42,0x3C,0x5A,0x5A,0x3C,0x42,0x81}; // 接到光球星芒

void max7219Send(uint8_t reg, uint8_t data) {
  digitalWrite(MAX_CS_PIN, LOW);
  shiftOut(MAX_DIN_PIN, MAX_CLK_PIN, MSBFIRST, reg);
  shiftOut(MAX_DIN_PIN, MAX_CLK_PIN, MSBFIRST, data);
  digitalWrite(MAX_CS_PIN, HIGH);
}

void max7219Init() {
  pinMode(MAX_DIN_PIN, OUTPUT);
  pinMode(MAX_CS_PIN, OUTPUT);
  pinMode(MAX_CLK_PIN, OUTPUT);
  digitalWrite(MAX_CS_PIN, HIGH);
  max7219Send(0x09, 0x00); // No BCD decode
  max7219Send(0x0A, 0x03); // 穿戴省電安全亮度 (0~15)
  max7219Send(0x0B, 0x07); // Scan all 8 rows
  max7219Send(0x0C, 0x01); // Normal operation
  max7219Send(0x0F, 0x00); // Display test off
}

void max7219Draw(const uint8_t icon[8]) {
  for (int row = 0; row < 8; row++) {
    max7219Send(row + 1, icon[row]);
  }
}

float readMpuImpactG() {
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

void sendDuetPacket(uint8_t evt, float impactG, uint16_t a0, uint16_t a1, uint16_t a3, uint8_t r, uint8_t g, uint8_t b, uint16_t vibeMs) {
  DuetPacket pkt;
  pkt.magic        = 0xC3D2;
  pkt.groupId      = GROUP_ID;
  pkt.senderRole   = NODE_ROLE;
  pkt.eventType    = evt;
  pkt.impactG_x100 = (uint16_t)(constrain(impactG, 0.0f, 16.0f) * 100.0f);
  pkt.analogA      = a0;
  pkt.analogB      = a1;
  pkt.piezoGsr     = a3;
  pkt.hueOrR       = r;
  pkt.g            = g;
  pkt.b            = b;
  pkt.vibeMs       = vibeMs;
  esp_now_send(BROADCAST_MAC, (const uint8_t*)&pkt, sizeof(pkt));
}

void emitJsonForBridge(const DuetPacket& p) {
  String roleName = (p.senderRole == 1) ? "A" : ((p.senderRole == 2) ? "B" : "DONGLE");
  String id = String("G") + String(p.groupId) + "-" + roleName;
  float gVal = p.impactG_x100 / 100.0f;
  float flexNorm = constrain(p.analogA / 4095.0f, 0.0f, 1.0f);
  float emgNorm  = constrain(p.analogB / 4095.0f, 0.0f, 1.0f);
  float gsrNorm  = constrain(p.piezoGsr / 4095.0f, 0.0f, 1.0f);

  String json = String("{\"id\":\"") + id +
                "\",\"groupId\":" + String(p.groupId) +
                ",\"role\":\"" + roleName + "\"" +
                ",\"event\":" + String(p.eventType) +
                ",\"impactG\":" + String(gVal, 2) +
                ",\"flex\":" + String(flexNorm, 2) +
                ",\"emg\":" + String(emgNorm, 2) +
                ",\"gsr\":" + String(gsrNorm, 2) +
                ",\"gsrTouch\":" + String(p.piezoGsr > 2200 ? 1 : 0) + "}";
  Serial.println(json);
}

// 同時相容 Arduino-ESP32 Core 3.x 與 2.x 的 ESP-NOW 接收回呼！
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
void onEspNowRecv(const esp_now_recv_info_t* info, const uint8_t* data, int len)
#else
void onEspNowRecv(const uint8_t* mac, const uint8_t* data, int len)
#endif
{
  if (len != (int)sizeof(DuetPacket)) return;
  DuetPacket incoming;
  memcpy(&incoming, data, sizeof(DuetPacket));

  // 只接收同組 (GROUP_ID) 且不是自己發出的封包！
  if (incoming.magic != 0xC3D2 || incoming.groupId != GROUP_ID) return;
  if (incoming.senderRole == NODE_ROLE) return;

  memcpy((void*)&latestPartnerPkt, &incoming, sizeof(DuetPacket));
  hasPartnerPacket = true;
}

int parseJsonInt(const String& s, const char* key, int defVal) {
  String pat = String("\"") + key + "\":";
  int i = s.indexOf(pat);
  if (i < 0) return defVal;
  int st = i + pat.length();
  while (st < (int)s.length() && s[st] == ' ') st++;
  int ed = st;
  while (ed < (int)s.length() && (isDigit(s[ed]) || s[ed] == '-')) ed++;
  return s.substring(st, ed).toInt();
}

void handleSerialFromComputer(const String& line, unsigned long now) {
  if (line.indexOf("BLACKOUT") >= 0) {
    blackoutActive = true;
    strip.clear();
    strip.show();
    analogWrite(HAPTIC_PIN, 0);
    // 若此板為舞台 Dongle (或任一插線板)，順便用 ESP-NOW 廣播讓場上所有同組舞者同步暗場！
    sendDuetPacket(EVT_BLACKOUT, 1.0f, 0, 0, 0, 0, 0, 0, 0);
    return;
  }
  if (line.indexOf("CUE") >= 0) {
    blackoutActive = false;
    uint8_t r = constrain(parseJsonInt(line, "r", 255), 0, 255);
    uint8_t g = constrain(parseJsonInt(line, "g", 160), 0, 255);
    uint8_t b = constrain(parseJsonInt(line, "b", 20), 0, 255);
    uint16_t v = constrain(parseJsonInt(line, "vibeMs", 120), 0, 1000);
    sendDuetPacket(EVT_STAGE_CUE, 1.0f, 0, 0, 0, r, g, b, v);
    if (NODE_ROLE != 0 && v > 0) {
      analogWrite(HAPTIC_PIN, 190);
      hapticOffMs = now + v;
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
  strip.clear();
  strip.show();

  max7219Init();
  max7219Draw(ICON_IDLE);

  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  Wire.beginTransmission(0x68);
  Wire.write(0x6B);
  Wire.write(0x00);
  Wire.endTransmission(true);

  // 初始化純 ESP-NOW (鎖定 Channel 1，不連任何路由器，劇場抗干擾最強！)
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  esp_wifi_set_channel(ESPNOW_CHANNEL, WIFI_SECOND_CHAN_NONE);

  if (esp_now_init() == ESP_OK) {
    esp_now_register_recv_cb(onEspNowRecv);
    esp_now_peer_info_t peerInfo = {};
    memcpy(peerInfo.peer_addr, BROADCAST_MAC, 6);
    peerInfo.channel = ESPNOW_CHANNEL;
    peerInfo.encrypt = false;
    esp_now_add_peer(&peerInfo);
  }

  Serial.println(String("{\"boot\":\"ESPNOW_READY\",\"groupId\":") + GROUP_ID +
                 ",\"role\":" + NODE_ROLE + ",\"mac\":\"" + WiFi.macAddress() + "\"}");
}

void loop() {
  unsigned long now = millis();

  if (hapticOffMs > 0 && now >= hapticOffMs) {
    analogWrite(HAPTIC_PIN, 0);
    hapticOffMs = 0;
  }

  // 1. 讀取電腦端 USB Serial 指令 (支援舞台 Dongle 反向廣播控全場！)
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n') {
      serialRx.trim();
      if (serialRx.length() > 0) handleSerialFromComputer(serialRx, now);
      serialRx = "";
    } else if (serialRx.length() < 240) {
      serialRx += c;
    }
  }

  // 2. 處理收到的同組夥伴 ESP-NOW 封包 (< 5ms 即時響應！)
  if (hasPartnerPacket) {
    DuetPacket p;
    noInterrupts();
    memcpy(&p, (const void*)&latestPartnerPkt, sizeof(DuetPacket));
    hasPartnerPacket = false;
    interrupts();

    lastPartnerSeenMs = now;
    // 把夥伴封包轉成一行 JSON 從 USB Serial 送進電腦 OSC 橋接器！
    emitJsonForBridge(p);

    if (p.eventType == EVT_BLACKOUT) {
      blackoutActive = true;
      strip.clear();
      strip.show();
      max7219Draw(ICON_IDLE);
    } else if (p.eventType == EVT_THROW_BALL && NODE_ROLE != 0) {
      // 夥伴把光球拋過來了！啟動逆向接球流光 + 點陣星芒 + 手腕震動！
      blackoutActive = false;
      incomingBallPos = NUM_PIXELS - 1;
      max7219Draw(ICON_BURST);
      analogWrite(HAPTIC_PIN, 200);
      hapticOffMs = now + 140;
    } else if (p.eventType == EVT_STAGE_CUE && NODE_ROLE != 0) {
      blackoutActive = false;
      for (int i = 0; i < NUM_PIXELS; i++) {
        strip.setPixelColor(i, strip.Color(p.hueOrR, p.g, p.b));
      }
      strip.show();
      if (p.vibeMs > 0) {
        analogWrite(HAPTIC_PIN, 190);
        hapticOffMs = now + p.vibeMs;
      }
    }
  }

  // 若為純舞台接收盒 (NODE_ROLE == 0)，不需跑穿戴感測採樣
  if (NODE_ROLE == 0) return;

  // 3. 每 35ms (~28Hz) 執行穿戴多合一感測採樣、雙人拋接動畫與 ESP-NOW 發送
  if (now - lastTickMs >= 35) {
    lastTickMs = now;

    float impactG   = readMpuImpactG();
    uint16_t a0     = analogRead(ANALOG_A_PIN);
    uint16_t a1     = analogRead(ANALOG_B_PIN);
    uint16_t a3     = analogRead(PIEZO_GSR_PIN);
    bool btnPressed = (digitalRead(BTN_PIN) == LOW);

    // 揮臂 (> 2.2G) 或按下按鈕時，將光球從自己手臂「拋」給夥伴！
    if ((impactG >= 2.2f || btnPressed) && flyingBallPos < 0 && (now - lastThrowMs > 700)) {
      blackoutActive = false;
      flyingBallPos = 0;
      lastThrowMs = now;
    }

    // 壓電踏步或導電布牽手突波
    if (a3 > 2600 && (now - lastThrowMs > 400)) {
      lastThrowMs = now;
      sendDuetPacket(EVT_STOMP_WAVE, impactG, a0, a1, a3, 255, 180, 30, 90);
    } else {
      sendDuetPacket(EVT_HEARTBEAT, impactG, a0, a1, a3, 0, 180, 255, 0);
    }

    // 同步輸出自己的狀態到 USB Serial (方便單板插線除錯)
    DuetPacket selfPkt = {0xC3D2, GROUP_ID, NODE_ROLE, EVT_HEARTBEAT, (uint16_t)(impactG * 100), a0, a1, a3, 0, 0, 0, 0};
    emitJsonForBridge(selfPkt);

    if (blackoutActive) return;

    // 更新 8x8 點陣圖騰：2 秒內有收到夥伴訊號顯示「雙人愛心共鳴」，否則顯示單人光核
    if (incomingBallPos < 0) {
      max7219Draw((now - lastPartnerSeenMs < 2000) ? ICON_HEART : ICON_IDLE);
    }

    // 更新 30 顆 WS2812B 燈帶動畫 (零 delay()！)
    strip.clear();
    if (flyingBallPos >= 0) {
      // 光球向外飛出 (0 -> 29)
      for (int t = 0; t < 5; t++) {
        int p = flyingBallPos - t;
        if (p >= 0 && p < NUM_PIXELS) strip.setPixelColor(p, strip.Color(0, 220 - t * 40, 255));
      }
      flyingBallPos += 2;
      if (flyingBallPos >= NUM_PIXELS) {
        flyingBallPos = -1;
        // 光球飛出袖口末端瞬間，透過 ESP-NOW 射向夥伴的板子！
        sendDuetPacket(EVT_THROW_BALL, impactG, a0, a1, a3, 0, 230, 255, 140);
      }
    } else if (incomingBallPos >= 0) {
      // 夥伴拋來的光球逆向飛入袖口 (29 -> 0)
      for (int t = 0; t < 5; t++) {
        int p = incomingBallPos + t;
        if (p >= 0 && p < NUM_PIXELS) strip.setPixelColor(p, strip.Color(255, 170 - t * 30, 20));
      }
      incomingBallPos -= 2;
    } else {
      // 平常依夥伴與自己的呼吸/旋鈕 (a0) 呈現雙色漸層呼吸
      uint8_t base = (uint8_t)constrain(a0 / 20, 15, 200);
      uint8_t partnerLevel = (now - lastPartnerSeenMs < 2000)
        ? (uint8_t)constrain(latestPartnerPkt.analogA / 20, 15, 200)
        : 20;
      for (int i = 0; i < NUM_PIXELS; i++) {
        if (i < NUM_PIXELS / 2) strip.setPixelColor(i, strip.Color(0, base / 2, base));
        else strip.setPixelColor(i, strip.Color(partnerLevel, partnerLevel / 3, 20));
      }
    }
    strip.show();
  }
}
