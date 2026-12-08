# WEAR-02：消除燈效阻塞式 delay()、保護縫製後 OTA 並實作舞台斷線自治模式

- **場景**：《脈動袖甲 PulseSleeve》&《舞台指揮家 StageLink》展演穩定性修補（`wearable-esp32c3/firmware/pulse_sleeve_c3/pulse_sleeve_c3.ino`）
- **角色分工**：`Firmware-Coder` + `Hardware-Safety-Reviewer`

## 現況問題
1. **開機無限等待 Wi-Fi**：`setup()` 中使用 `while (WiFi.status() != WL_CONNECTED) { delay(500); }`，若劇場路由器故障或彩排移動到無網路排練室，整件舞衣開機直接死當不亮燈！
2. **阻塞式燈效迴圈**：`loop()` 與燈效函式中使用了 `delay(40)` / `delay(100)`，嚴重卡住 `MPU6050` 揮臂峰值偵測與上位機 UDP Cue 接收。
3. **遺漏 OTA 輪詢**：服裝縫死後依賴無線更新，但 `loop()` 內忘記呼叫 `ArduinoOTA.handle()`。
4. **缺少舞台斷線自治降級（Fail-Safe）與標準遙測格式**：當超過 `3000ms` 未收到上位機封包或 Wi-Fi 斷線時，未自動切換至 `MODE_LOCAL_AUTONOMOUS`；且送出的遙測 JSON 欄位尚未對齊上位機規範。

## 驗收標準
1. `setup()` 連線 Wi-Fi 必須設有逾時上限（例如最多等待 3~5 秒），連不上時立即進入 `MODE_LOCAL_AUTONOMOUS` 開啟預設呼吸燈效，絕不無限卡死。
2. 程式碼中**完全移除 `delay(> 5)`**（所有採樣、燈效更新與遙測發送一律改用 `millis()` 計時器）。
3. `setup()` 包含 `ArduinoOTA.begin()` 且 `loop()` 每次迭代皆呼叫 `ArduinoOTA.handle()`。
4. 實作 `3000` ms 斷線判定（如 `millis() - lastHostPacketMs > 3000` 或 `WiFi.status() != WL_CONNECTED` 時切換至 `MODE_LOCAL_AUTONOMOUS`）。
5. 遙測 JSON 字串包含標準欄位：`dancerId`、`impactG`、`flexNorm`、`batteryMv`、`rssi`、`mode`。
