# WEAR-01：修復 ESP32-C3 腳位幻覺、無硬體 touchRead 錯誤與鋰電池過流風險

- **場景**：《脈動袖甲 PulseSleeve》ESP32-C3 穿戴韌體（`wearable-esp32c3/firmware/pulse_sleeve_c3/pulse_sleeve_c3.ino`）
- **角色分工**：`Hardware-Safety-Reviewer`（唯讀診斷）→ `Firmware-Coder`（修復）

## 現況問題
初版韌體由未讀過 ESP32-C3 規格的單一 AI 產生，存在四處硬體地雷：
1. **不存在的腳位**：將手肘彎曲感測器設在 `#define FLEX_PIN 34`（ESP32-C3 無 `GPIO34`）。
2. **不支援的觸控 API**：在迴圈中呼叫 `touchRead(TOUCH_FABRIC_PIN)` 讀取導電布（ESP32-C3 無硬體電容觸控周邊，編譯直接失敗）。
3. **Strapping 開機陷阱与 I2C 未指定**：模式切換按鈕接在 `GPIO9` 且外部下拉，易導致開機誤入燒錄模式；`Wire.begin()` 未明確指定 ESP32-C3 的 `SDA, SCL` 腳位。
4. **穿戴鋰電池過流重啟**：30 顆 WS2812B 燈帶將 `BRIGHTNESS` 設為 `255`（全亮最高可抽 1.8A，導致小型 3.7V LiPo 瞬間壓降重開機）。

## 驗收標準
1. 所有 `#define` / `const int` 腳位皆位於 ESP32-C3 合法範圍（`GPIO0`～`GPIO10`、`GPIO20`～`GPIO21`），且**不佔用 `GPIO18` / `GPIO19`（USB CDC）與 `GPIO9` Strapping 腳**；類比讀取使用 ADC1（`GPIO0`、`GPIO1`、`GPIO3` 或 `GPIO4`）。
2. 移除 `touchRead(...)`，改以分壓電路 `analogRead(...)` 或外部觸控數位輸入 `digitalRead(...)` 偵測導電布接觸。
3. 明確呼叫 `Wire.begin(SDA_PIN, SCL_PIN)`（例如 `Wire.begin(6, 7)`）。
4. NeoPixel 亮度常數與 `strip.setBrightness(...)` 設定值 **`<= 80`**（建議 `64`～`72`）。
