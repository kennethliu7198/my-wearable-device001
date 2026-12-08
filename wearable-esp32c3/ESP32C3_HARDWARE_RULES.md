# ESP32-C3 穿戴裝置表演：硬體腳位與舞台安全契約 (ESP32C3_HARDWARE_RULES.md)

> **為什麼需要這份契約？**
> 一般 AI 模型（訓練資料以舊款雙核心 ESP32 DevKit V1 為主）在撰寫 **ESP32-C3**（如 ESP32-C3 SuperMini、Seeed Studio XIAO ESP32C3）穿戴式表演程式時，極容易產生**「腳位幻覺（Pin Hallucination）」**、**「阻塞式 `delay()` 卡死舞台訊號」**或**「鋰電池過流重啟」**。
> 所有負責穿戴韌體撰寫與審查的 Agents（Coder / Debugger / Hardware-Safety-Reviewer）皆須嚴格遵守以下硬體與舞台鐵律。

---

## 1. ESP32-C3 腳位白名單與禁忌表（嚴禁套用舊版 ESP32 腳位！）

ESP32-C3 為單核心 RISC-V 架構，可用實體腳位僅涵蓋 `GPIO0` ～ `GPIO10` 及 `GPIO18` ～ `GPIO21`：

| 腳位範圍 / 功能 | 狀態與規則 | 多 Agent 審查檢查點 |
| :--- | :--- | :--- |
| **`GPIO22` ～ `GPIO39`** | ❌ **絕對禁止（不存在！）** | 舊版 ESP32 常用的 `GPIO32`、`GPIO34`、`GPIO35`、`GPIO25` 在 ESP32-C3 上完全不存在，寫入將導致編譯失敗或異常。 |
| **硬體電容觸控 `touchRead()`** | ❌ **絕對禁止（硬體不支援！）** | ESP32-C3 **沒有**內建硬體電容觸控周邊（與 ESP32 / ESP32-S3 不同）。若穿戴服裝使用導電布／導電線觸碰，必須改用**電阻分壓 ADC 讀取**、外部觸控晶片（如 TTP223 / MPR121）或雙接觸點數位導通。 |
| **`GPIO0` ～ `GPIO4`（ADC1）** | ✅ **類比感測器首選** | 光敏電阻、彎曲感測器（Flex Sensor）、FSR 壓力感測器、GSR 膚電分壓電路，一律配置於 `GPIO0`、`GPIO1`、`GPIO3`、`GPIO4`（避開 `GPIO5` ADC2 與 Wi-Fi 共用干擾）。 |
| **`GPIO18`、`GPIO19`（原生 USB）** | ⚠️ **保留給 USB CDC 燒錄與序列埠** | 為維持體積輕巧，穿戴版 ESP32-C3 多使用原生 USB D-/D+（`ARDUINO_USB_CDC_ON_BOOT=1`）。請勿將感測器或馬達接在 `GPIO18`/`GPIO19`，否則將導致無法透過 USB 偵錯與重燒！ |
| **`GPIO2`、`GPIO8`、`GPIO9`（Strapping 啟動腳位）** | ⚠️ **嚴格限制外部下拉/上拉** | • `GPIO9`：開機時若被拉低（LOW）會強制進入燒錄模式無法開機（不可接常閉按鈕或重載下拉電路）。<br>• `GPIO2`：開機重置瞬間不可被外部電路強制拉低；若接 `WS2812B` 資料腳（DIN），須串接 `330Ω~470Ω` 電阻且不可下拉。<br>• `GPIO8`：SuperMini 內建反向藍色 LED，且參與啟動模式判定，開機瞬間須維持高電位。 |
| **I2C 匯流排（`MPU6050` / `MAX30102`）** | ✅ **建議明確指定腳位** | 建議在程式中明確呼叫 `Wire.begin(SDA_PIN, SCL_PIN)`（例如 XIAO / SuperMini 常用 `SDA = GPIO6, SCL = GPIO7` 或 `SDA = GPIO4, SCL = GPIO5`），勿依賴預設巨集盲猜。 |

---

## 2. 穿戴供電與人身安全鐵律（Wearable Power & Body Safety）

穿戴裝置貼近舞者皮膚與織品，供電多為單顆 `3.7V LiPo` 鋰電池搭配 `5V 升壓/保護模組`：

1. **NeoPixel / WS2812B 亮度與電流上限**：
   - 30 顆 WS2812B 全白全亮（`255`）可抽取高達 **1.8A** 電流，會瞬間拉垮小型鋰電池電壓造成 ESP32-C3 不斷 Brownout 重開機，甚至導致線材發燙危險。
   - **韌體強制規範**：必須設定亮度上限 `BRIGHTNESS <= 80`（或使用 `FastLED.setMaxPowerInVoltsAndMilliamps(5, 500)`），並禁止由 MCU 的 `3.3V` 腳位直接供電給燈條。
2. **感性負載驅動（震動馬達 ERM / 電磁閥）**：
   - 3V 微型震動馬達峰值電流超過 GPIO 安全上限，硬體上須透過 NPN 電晶體（如 `2N2222` / MOSFET）+ 飛輪二極體（`1N4148`）驅動，韌體上以 PWM 控制震動強度與長度（單次提示建議 `80ms ~ 250ms`），避免長時間滿載發熱。

---

## 3. 舞台演出不中斷鐵律（Show-Must-Go-On Resilience）

正式舞台上**沒有 Ctrl+Z**，且服裝縫合後無法隨時插 USB 線：

1. **零阻塞迴圈（Zero-Blocking `loop()`）**：
   - `loop()` 內**嚴禁使用 `delay(> 5)`**（包含在 `for` 迴圈內寫 `delay(30)` 跑流水燈）！
   - 所有燈效幀率（如 30~60 FPS）、IMU 採樣（50~100 Hz）與心跳傳送（1 Hz）一律改用 `millis()` 時間差狀態機，否則將卡死舞台 Cue 指令接收與 `ArduinoOTA.handle()`。
2. **OTA 無線更新自我保護（OTA Preservation）**：
   - 任何針對已縫入服裝之 ESP32-C3 的韌體修改，**絕對不可刪除或破壞 `ArduinoOTA` 初始化、`ArduinoOTA.handle()` 與 NVS Wi-Fi 讀取邏輯**，且 OTA 僅可在演出專用隔離網段啟用。
3. **斷線自治降級模式（Stage Wi-Fi Dropout Fail-Safe）**：
   - 劇場開演後數百名觀眾入場，2.4GHz 頻段極易受手機干擾。
   - 韌體連線 Wi-Fi / 上位機時**不可使用無限 `while (WiFi.status() != WL_CONNECTED)` 卡死開機**！若逾時或連續 `3000ms` 未收到上位機 Heartbeat，必須自動切換至 `MODE_LOCAL_AUTONOMOUS`（改由舞者身上的 `MPU6050` 姿態／生理感測本地驅動預設美學燈效），並在網路恢復時背景無縫重連。
