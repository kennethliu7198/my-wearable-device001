# WEAR-03：升級上位機舞台橋接器（動作觸發、低電量告警與開演前 Go/No-Go 巡檢）

- **場景**：《舞台指揮家 StageLink》上位機導演監控台（`wearable-esp32c3/simulator/stage-bridge.js`）
- **角色分工**：`Stage-Host-Coder`（平行於韌體 Worktree 開發）

## 需求背景
舞台技術統籌在開演前 5 分鐘需要透過上位機一鍵確認所有舞者身上的 ESP32-C3 電量、訊號強度與連線狀態（Pre-Show Check），並在演出中即時辨識舞者揮臂爆發動作（轉發給 TouchDesigner / Max/MSP）。

## 規格需求
1. **舞者遙測狀態衍生欄位 (`ingestTelemetry(packet)`)**：
   - 當 `impactG >= 2.2` 時，將該舞者狀態標記 `gestureTriggered: true`（否則為 `false`）。
   - 當 `batteryMv < 3600` 時，標記 `lowBattery: true`（提醒後台更換 3.7V LiPo 電池，避免 NeoPixel 壓降重啟）。
   - 當 `rssi < -75` 時，標記 `weakSignal: true`。
2. **開演前自動巡檢 API (`GET /api/preshow-check`)**：
   - 檢查目前註冊的所有舞者節點（以傳入的 `now = Date.now()` 比對 `lastSeenMs`）：
     - 若 `now - dancer.lastSeenMs > 3000`：加入警告 `"<dancerId>: offline (>3000ms)"`
     - 若 `dancer.lowBattery` 為真：加入警告 `"<dancerId>: low battery (<batteryMv>mV)"`
     - 若 `dancer.weakSignal` 為真：加入警告 `"<dancerId>: weak Wi-Fi signal (<rssi>dBm)"`
   - 若 `warnings.length === 0`（且至少有 1 位舞者連線），回傳 HTTP `200` 與 `{ ready: true, dancerCount, warnings: [] }`；否則回傳 HTTP `200` 與 `{ ready: false, dancerCount, warnings }`。

## 驗收標準
1. 傳入 `impactG: 2.6, batteryMv: 3520, rssi: -80` 的遙測封包後，`GET /api/dancers` 回傳該舞者具備 `gestureTriggered: true`、`lowBattery: true`、`weakSignal: true`。
2. `GET /api/preshow-check` 在所有舞者電量 `>= 3600mV`、訊號 `>= -75dBm` 且未逾時時回傳 `ready: true`，一旦有任一異常則回傳 `ready: false` 與對應 `warnings` 陣列。
3. `npm run check:wearable` 中的 `WEAR-03` 轉為 `[PASS]`。
