# Module 5（延伸專題實戰）：穿戴裝置表演 ESP32-C3 × 多 Agents 協作 Lab（45～60 分鐘）

> **沒有實體 ESP32-C3 在手邊也能全班實作！**
> 本單元內建一份**真實植有穿戴展演經典致命錯誤的 ESP32-C3 韌體 (`pulse_sleeve_c3.ino`)**，以及一套**零依賴「舞台導演上位機監控台 & 虛擬舞者模擬器 (`npm run wearable:sim`)」**與**穿戴展演自動審查計分板 (`npm run check:wearable`)**！

---

## 本單元目標
1. 體驗為何穿戴式表演專案特別需要 **「韌體 Coder + 上位機 Coder + 唯讀硬體安全審查員」** 的跨模型分工。
2. 透過 Paseo 多 Agents 實戰解鎖三張穿戴舞台工單（`WEAR-01` ～ `WEAR-03`），將 `npm run check:wearable` 從 `1 / 4` 推進到 **`4 / 4 READY FOR STAGE`**！
3. 啟動虛擬舞台模擬器，在瀏覽器即時觀看三位虛擬穿戴舞者（ESP32-C3 遙測封包、NeoPixel 光環、揮臂爆發觸發、低電量告警與 Wi-Fi 斷線自治模式）。

---

## Step 1：啟動穿戴展演計分板與虛擬舞台導演台（10 分鐘）

在專案根目錄執行：

```bash
# 1. 執行穿戴展演專用審查計分板（自動掃描 ESP32-C3 韌體安全與上位機協議！）
npm run check:wearable
```

您會看到目前待搶救的三個劇場危機：
- `[PASS]` **Stage 0** — 虛擬舞台上位機伺服器與舞者遙測通道啟動正常
- `[FAIL]` **WEAR-01** — ESP32-C3 韌體腳位幻覺（誤用 `GPIO34`、`touchRead`、`GPIO9` 下拉）與 NeoPixel 過流風險 (`BRIGHTNESS 255`)
- `[FAIL]` **WEAR-02** — 燈效阻塞式 `delay()` 卡死舞台訊號、缺少 `ArduinoOTA.handle()` 與 Wi-Fi 斷線自治降級
- `[FAIL]` **WEAR-03** — 上下位機遙測欄位不一致與開演前低電量告警（`< 3600mV`）未啟用

接著可隨時啟動**舞台導演上位機監控台**（預設 `http://localhost:3100`）：
```bash
npm run wearable:sim
```

---

## Step 2：先派「唯讀硬體與舞台安全審查員」做全面體檢（10 分鐘）

請閱讀三張穿戴工單（位於 `wearable-esp32c3/issues/`），並用 Paseo 派出一隻**唯讀模式（`--mode plan`）**的審查 Agent，對初版韌體 `wearable-esp32c3/firmware/pulse_sleeve_c3/pulse_sleeve_c3.ino` 進行診斷：

```bash
paseo run \
  --title "Wearable Hardware Safety Audit" \
  --provider claude \
  --mode plan \
  "請先閱讀 wearable-esp32c3/ESP32C3_HARDWARE_RULES.md 與 prompts/roles/hardware-safety-reviewer.md（嚴格唯讀，禁止改檔）。
請全面審查 wearable-esp32c3/firmware/pulse_sleeve_c3/pulse_sleeve_c3.ino 與 wearable-esp32c3/simulator/stage-bridge.js，列出所有會導致 ESP32-C3 編譯失敗、無法開機、電池重啟、OTA 失效或舞台斷線卡死的 [STAGE-BLOCKER] 清單。"
```

觀察亮點：
- 唯讀審查員會一次抓出初版韌體中一般人肉眼極難全數注意到的 6 個硬體與舞台地雷（`GPIO34` 不存在、`touchRead` 不支援、`GPIO9` 開機拉低進燒錄模式、`BRIGHTNESS 255` 抽乾電池、`for + delay(40)` 卡死迴圈、無限 `while` 等 Wi-Fi 卡死開機）！

---

## Step 3：Paseo 雙 Worktree 平行搶修「下位機 C3 韌體」與「上位機導演台」（25 分鐘）

在真實展演排練現場，**寫韌體的人**與**寫上位機（TouchDesigner / Web 導演台）的人**必須同時施工且不互相覆蓋檔案。我們直接用 Paseo 雙開隔離 Worktree（或交給主帥透過 MCP 自動編排）：

### 軌道 A：派出 `Firmware-Coder` 搶修 ESP32-C3 穿戴韌體（解決 `WEAR-01` & `WEAR-02`）
```bash
paseo run \
  --title "Firmware-Coder: ESP32-C3 PulseSleeve Fix" \
  --provider codex \
  --new-workspace worktree \
  --worktree-mode branch-off \
  --new-branch fix/wearable-c3-firmware \
  --no-wait \
  "請閱讀 wearable-esp32c3/ESP32C3_HARDWARE_RULES.md、wearable-esp32c3/issues/WEAR-01-c3-pinout-and-power.md 與 WEAR-02-nonblocking-ota-failsafe.md。
請修改 wearable-esp32c3/firmware/pulse_sleeve_c3/pulse_sleeve_c3.ino：
1. 將非法腳位改為合法的 ESP32-C3 腳位（Flex 改 ADC1 如 GPIO0、導電布觸碰改分壓 analogRead 如 GPIO1 取代 touchRead、按鈕避開 GPIO9 改如 GPIO4 並使用 INPUT_PULLUP、明確呼叫 Wire.begin(6, 7)），並將 NeoPixel BRIGHTNESS 限制在 <= 80。
2. 移除所有阻塞式 delay() 改為 millis() 非阻塞更新；補齊 ArduinoOTA.handle()；移除開機無限等待 Wi-Fi 的 while 迴圈，並在失去上位機連線超過 3000ms 時自動切換為 MODE_LOCAL_AUTONOMOUS 本地 IMU 互動模式。
3. 確保遙測 JSON 欄位對齊 { dancerId, impactG, flexNorm, bpm, batteryMv, rssi, mode }。
完成後執行 npm run check:wearable 確認 WEAR-01 與 WEAR-02 轉為 [PASS] 並 git commit。"
```

### 軌道 B：平行派出 `Stage-Host-Coder` 升級上位機舞台橋接與低電量告警（解決 `WEAR-03`）
```bash
paseo run \
  --title "Stage-Host-Coder: Director Console & Pre-Show Gate" \
  --provider antigravity \
  --new-workspace worktree \
  --worktree-mode branch-off \
  --new-branch feat/wearable-stage-bridge \
  --no-wait \
  "請閱讀 wearable-esp32c3/issues/WEAR-03-stage-bridge-and-preshow.md。
請修改 wearable-esp32c3/simulator/stage-bridge.js：
1. 在 ingestTelemetry() 相容並正規化舞者封包（計算 impactG >= 2.2 時標記 gestureTriggered: true，並將低電量 batteryMv < 3600 標記 lowBattery: true，信號 rssi < -75 標記 weakSignal: true）。
2. 實作 GET /api/preshow-check 開演前自動巡檢端點：彙整全體舞者狀態，若有任何舞者 lowBattery、weakSignal 或超過 3000ms 離線，回傳 { ready: false, warnings: [...] }，否則回傳 { ready: true, warnings: [] }。
完成後執行 npm run check:wearable 確認 WEAR-03 轉為 [PASS] 並 git commit。"
```

---

## Step 4：雙軌合併與開演前總驗收（`4 / 4 READY FOR STAGE` · 10 分鐘）

等待兩個背景 Agent 完成後（`paseo ls` / `paseo wait <id>`），回到主目錄合併兩條分支並執行總驗收：

```bash
git merge fix/wearable-c3-firmware --no-edit
git merge feat/wearable-stage-bridge --no-edit

# 1. 跑穿戴展演審查計分板（見證 4 / 4 READY FOR STAGE！）
npm run check:wearable

# 2. 跑穿戴展演完整自動化測試
npm run test:wearable
```

現在啟動 `npm run wearable:sim` 打開瀏覽器 `http://localhost:3100`，您可以即時測試：
- 模擬舞者**甩臂頓點（Spike Gesture）**觸發舞台投影 OSC 事件與流星燈效；
- 模擬**觀眾進場 Wi-Fi 斷線（Simulate Wi-Fi Drop）**，觀察舞者裝置自動無縫切換為 `LOCAL_AUTONOMOUS` 不黑屏；
- 點擊**開演前巡檢（Pre-Show Go/No-Go Check）**自動攔截低電量舞者設備！
