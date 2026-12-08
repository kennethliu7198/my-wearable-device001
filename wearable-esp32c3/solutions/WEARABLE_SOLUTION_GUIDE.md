# 穿戴裝置表演 ESP32-C3 實戰救援解答 (WEARABLE_SOLUTION_GUIDE.md)

## 1. `WEAR-01` & `WEAR-02`：ESP32-C3 韌體完整參考解答
請直接參考同目錄下的舞台級標準韌體範本：
- `wearable-esp32c3/solutions/pulse_sleeve_c3_fixed.ino`

### 關鍵修正對照
1. **合法 ESP32-C3 腳位**：`FLEX_PIN` 改為 `0`（ADC1）、導電布改用分壓電路 `CONDUCTIVE_ADC_PIN 1` 搭配 `analogRead()`（移除 ESP32-C3 不支援的 `touchRead`）、按鈕改為 `4`（`INPUT_PULLUP`，避開 `GPIO9` Strapping 陷阱）、明確指定 `Wire.begin(6, 7)`。
2. **穿戴電力安全**：`BRIGHTNESS` 由 `255` 降至 `64`（`<= 80`），保護 3.7V LiPo 電池不因瞬間 1.8A 峰值重開機。
3. **非阻塞與舞台不斷線自治**：
   - `setup()` Wi-Fi 連線加上 `3500ms` 逾時上限，連不上立即進入 `MODE_LOCAL_AUTONOMOUS`。
   - `loop()` 開頭確保執行 `ArduinoOTA.handle()`，保護縫死在舞衣內的更新通道。
   - 移除所有 `delay()`，以 `millis()` 分頻執行 100Hz IMU 採樣、50Hz 燈效渲染與 10Hz 遙測發送；超過 `3000ms` 未收到上位機封包自動退回本地 IMU 呼吸互動。

---

## 2. `WEAR-03`：上位機舞台橋接與開演前巡檢 (`stage-bridge.js`)

### `ingestTelemetry` 衍生欄位修正
```js
const gestureTriggered = impactG >= 2.2;
const lowBattery = batteryMv < 3600;
const weakSignal = rssi < -75;
```

### `runPreShowCheck(now = Date.now())` 參考實作
```js
function runPreShowCheck(now = Date.now()) {
  const warnings = [];
  for (const d of dancers.values()) {
    if (now - d.lastSeenMs > 3000) {
      warnings.push(`${d.dancerId}: offline (>3000ms)`);
    }
    if (d.lowBattery || d.batteryMv < 3600) {
      warnings.push(`${d.dancerId}: low battery (${d.batteryMv}mV)`);
    }
    if (d.weakSignal || d.rssi < -75) {
      warnings.push(`${d.dancerId}: weak Wi-Fi signal (${d.rssi}dBm)`);
    }
  }
  return {
    ready: dancers.size > 0 && warnings.length === 0,
    dancerCount: dancers.size,
    warnings
  };
}
```
