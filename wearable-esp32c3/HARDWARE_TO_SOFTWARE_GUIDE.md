# 實際硬體怎麼接在軟體上？ESP32-C3 穿戴接線、雙向通訊與舞台軟體對接手冊

這份手冊專門回答跨領域創作者與工程師最常卡住的一句話：
> **「我手上有 ESP32-C3、感測器跟燈條，電腦裡有網頁／TouchDesigner／Max/MSP 跟 AI Agents —— 它們在實體與軟體上到底是怎麼一條線一條線接起來的？」**

---

## 一、第一關：實體電子元件怎麼接在 ESP32-C3 上？（防呆接線表）

以最常用於穿戴袖甲與胸章的 **ESP32-C3 SuperMini / Seeed XIAO ESP32C3** 為例：

```text
                  ┌──────────────────────────────────────┐
   [3.7V 鋰電池] ─┤ 5V 升壓保護板                         │
                  └──┬───────────────┬───────────────────┘
                     │ +5V           │ GND (★ 共地命脈：所有 GND 必須連在一起！)
                     │               ├───────────────────┬─────────────────┐
                     ▼               ▼                   ▼                 ▼
            ┌─────────────┐   ┌──────────────┐    ┌─────────────┐   ┌─────────────┐
            │ WS2812B 燈條│   │  ESP32-C3    │    │  MPU6050    │   │ 彎曲/光敏   │
            │ +5V     GND │   │ 5V/VIN   GND │    │ VCC(3.3V)   │   │ 分壓電路    │
            │     DIN     │   │              │    │ GND         │   │             │
            └──────▲──────┘   │  GPIO2 ──────┼─[330Ω]           │   │ 3.3V─[感測]─┬─ GPIO0
                   └──────────┤              │    │             │   │             │
                              │  GPIO6 (SDA) ┼────┼─ SDA        │   │       [10kΩ]│
                              │  GPIO7 (SCL) ┼────┼─ SCL        │   │             ▼
                              │  GPIO0 (ADC) ┼────┼─────────────┼───┘            GND
                              │  GPIO10(PWM) ┼─[1kΩ]─► 2N2222 電晶體 ─► 3V 震動馬達
                              │   [USB-C]    │
                              └──────┬───────┘
                                     ║ USB-C 「資料線」（排練除錯 & 燒錄）
                                     ▼
                              [電腦 USB 連接埠]
```

### 現場最常接錯的四件事（Agent 1 硬體診斷師必查項目）
1. **忘了「共地（Common GND）」**：燈條用外接 5V 電池供電、ESP32-C3 插電腦 USB，結果兩邊的 `GND` 沒連在一起 → **現象：燈條瘋狂亂閃各種顏色，不受控制**。
2. **用了「純充電 USB 線」或沒開 `USB CDC On Boot`**：充電寶附的短線只有正負極沒有 D+/D- 資料線 → **現象：板子電源燈有亮，但電腦完全找不到 COM Port / `/dev/ttyACM0`**。燒錄 ESP32-C3 時，Arduino IDE 的 `Tools -> USB CDC On Boot` 務必設為 **`Enabled`**，否則 `Serial.println()` 不會從原生 USB 吐出任何字！
3. **類比感測器（彎曲／光敏／導電布）只接兩條線沒接分壓電阻**：感測器本質是可變電阻，一端接 `3.3V`、另一端直接進 `GPIO0` 卻沒接 `10kΩ` 下拉電阻到 `GND` → **現象：讀值永遠卡在 `4095` 或隨手靠近像天線一樣亂飄**。
4. **誤插 ESP32-C3 開機陷阱腳位**：把按鈕下拉接在 `GPIO9`，一上電就卡進燒錄模式開不了機；或照抄網路舊版 ESP32 教學寫 `GPIO34` / `touchRead()`（C3 完全沒有這些腳位與功能）。

---

## 二、第二關：硬體訊號怎麼「接進電腦軟體」？（兩條路、同一種格式）

硬體本身不會直接跟 TouchDesigner 或網頁講話，中間靠的是**「序列文字行（Newline-delimited JSON）」**與電腦上的**「橋接器（Bridge）」**。

### 1. 統一的軟硬體對話格式（Contract）
不要自己發明難以除錯的二進位亂碼！在 100Hz 以下的穿戴肢體與生理互動中，**一行一筆輕量 JSON（以 `\n` 換行結尾）**是最容易讓「人類肉眼、電腦橋接軟體、AI Agents」同時看懂的黃金格式：

- **硬體 → 電腦軟體（每 20ms~50ms 送出一行）**：
  ```json
  {"id":"c3-01","ax":0.12,"ay":-0.04,"az":0.98,"impactG":1.05,"flex":0.42,"btn":0,"batMv":3890}
  ```
- **電腦軟體 → 硬體（舞台需要點燈或給舞者震動拍點時送出一行）**：
  ```json
  {"cmd":"CUE","r":255,"g":160,"b":20,"vibeMs":120}
  ```

### 2. 排練時走「有線 USB Serial」，上台時走「無線 Wi-Fi UDP」

| 階段 | 實體連接方式 | ESP32-C3 怎麼送？ | 電腦軟體（`serial_osc_bridge.js`）怎麼接？ |
| :--- | :--- | :--- | :--- |
| **桌面開發／排練除錯** | 插 USB-C 資料線 | `Serial.println(json);` | 開啟 `COM3` 或 `/dev/ttyACM0`（鮑率 `115200`），讀到 `\n` 就解析一行 JSON |
| **正式穿戴上台演出** | 拔掉 USB，接 3.7V 鋰電池 | `udp.beginPacket(hostIp, 9000); udp.print(json); udp.endPacket();` | 監聽本機 UDP Port `9000`，收到封包就用**同一段程式**解析 JSON！ |

---

## 三、第三關：橋接器怎麼把訊號「餵進 TouchDesigner / Max/MSP / 網頁舞台」？

本專案內建的 [serial_osc_bridge.js](../hw-bridge/serial_osc_bridge.js) 啟動後（執行 `npm run bridge`），會自動在電腦上幫你架好三座橋：

1. **轉發給 TouchDesigner（OSC over UDP Port `7000`）**：
   - 在 TouchDesigner 新增一個 **`OSC In CHOP`**，將 `Network Port` 設為 **`7000`**。
   - 不需寫任何 Python 腳本，CHOP 畫面裡會立刻出現平滑跳動的通道：
     - `/wearable/c3-01/impactG`（揮臂爆發力 G 值 → 直接拉去控制粒子發射速率或光暈大小！）
     - `/wearable/c3-01/flex`（手肘彎曲 `0.0 ~ 1.0` → 直接拉去控制濾鏡色相或音量 Low-pass Filter！）
     - `/wearable/c3-01/btn`（按鈕／導電布觸發 `0` 或 `1`）
2. **轉發給 Max/MSP 或 Processing / PureData（OSC Port `7000`）**：
   - Max/MSP 建立一個物件 `[udpreceive 7000]` 接 `[osc-route /wearable]`，即可直接拆出數值觸發合成器音色！
3. **內建瀏覽器雙向互動舞台與控燈台（`http://localhost:3200`）**：
   - 不需安裝 TouchDesigner 也能立刻驗收！打開瀏覽器就能看到即時感測器波形，還能按按鈕反向發送 `{"cmd":"CUE",...}` 讓桌上的 ESP32-C3 燈條變色、震動馬達跳動！

---

## 四、第四關：硬體怎麼「接進 Paseo 多 Agents」？

在 Paseo 中，我們的 **1 主控 + 3 子 Agents** 並不是紙上談兵，而是透過專案中的命令列工具直接與硬體互動：

1. **Agent 1（硬體接線診斷師）的手與眼**：
   - 呼叫 `node hw-bridge/hw_doctor.js --scan` 查看目前電腦插了哪些開發板；
   - 呼叫 `node hw-bridge/hw_doctor.js --probe --port /dev/ttyACM0` 直接錄下 3 秒鐘真實硬體送來的序列資料，自動檢查 JSON 是否完整、I2C 感測器是否掉線、類比值是否浮接飽和。
2. **Agent 2（韌體感測工程師）的手**：
   - 修改 `.ino` 後，若環境裝有 `arduino-cli` 或 `pio`，可直接執行編譯與上傳（如 `arduino-cli compile --fqbn esp32:esp32:esp32c3:CDCOnBoot=cdc hw-bridge/esp32c3_bidirectional`），並根據 Agent 1 錄到的真實揮手數據調整觸發門檻。
3. **Agent 3（舞台軟體橋接師）的手**：
   - 啟動並驗證 `hw-bridge/serial_osc_bridge.js`，發送模擬或實體回環封包，確認 OSC Port `7000` 與 Web 舞台 `:3200` 雙向零漏包！
