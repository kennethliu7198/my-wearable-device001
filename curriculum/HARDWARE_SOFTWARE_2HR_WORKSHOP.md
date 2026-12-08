# 2 小時主軸教案：軟硬體整合思維 ×「1 個主控 Agent 控制 3 個子 Agents」實戰（ESP32-C3 穿戴表演篇）

> **教學核心翻轉**：
> 穿戴裝置與互動藝術教學最怕「寫軟體的講一堆架構，卻沒講桌上的板子跟感測器怎麼接進電腦；接硬體的焊了一堆線，訊號進到電腦卻跟舞台軟體對不上」。
> 本 120 分鐘教案聚焦兩個核心問題：
> 1. **實際的硬體（ESP32-C3 + 感測器 + 燈條/馬達）到底怎麼「接」在電腦軟體與 AI Agents 上？**
> 2. **如何建構「1 個總指揮 Agent 控制 3 個專職 Agents」一起解決現場軟硬體接不通的真實問題？**

---

## 一、軟硬體整合的核心思維：硬體是怎麼「接」進軟體與 AI 的？

很多初學者以為「AI 寫完 `.ino` 燒進去就結束了」，結果一接上舞台電腦（TouchDesigner / Max/MSP / Processing / 網頁互動畫面）就卡死。真正的**軟硬體整合**是一條**「雙向閉環（Bidirectional Loop）」**：

```mermaid
flowchart LR
    subgraph Physical["① 實體世界與電路層 (麵包板 / 舞衣)"]
        Body["舞者動作 / 彎曲 / 心跳"] -->|"物理量變電壓\n0~3.3V / I2C"| C3["ESP32-C3 微控制器"]
        C3 -->|"PWM / 單線訊號\n(5V 獨立供電+共地!)"| Act["WS2812B 燈條 / 震動馬達"]
    end

    subgraph WireOrAir["② 實體接上軟體的兩條橋樑"]
        USB["桌面排練：USB-C 資料線\n(Serial Port 115200 baud)"]
        WIFI["正式上台：3.7V 鋰電池\n(Wi-Fi UDP Port 9000)"]
    end

    subgraph Computer["③ 電腦端橋接與展演軟體層"]
        Bridge["軟硬體橋接器\n(serial_osc_bridge.js)"]
        StageSW["舞台軟體\nTouchDesigner (OSC :7000)\nMax/MSP / Web 互動舞台 (:3200)"]
    end

    C3 <==>|"一行一筆 JSON 指令"| USB
    C3 <==>|"同一格式 JSON 封包"| WIFI
    USB <==> Bridge
    WIFI <==> Bridge
    Bridge <==>|"OSC / WebSocket\n雙向連動"| StageSW
```

### 關鍵觀念：為什麼「硬體接軟體」要用【一行 JSON 雙通道法】？
1. **有線、無線講同一種語言**：
   - 在桌上插 USB 線除錯時，`Serial.println("{\"id\":\"c3-01\",\"impactG\":2.4,\"flex\":0.7}")` 吐出一行文字；
   - 拔掉 USB 線改用鋰電池上台時，`udp.print("{\"id\":\"c3-01\",\"impactG\":2.4,\"flex\":0.7}")` 送出**一模一樣的字串**！
   - 電腦端的橋接程式（`hw-bridge/serial_osc_bridge.js`）同時聽 USB Serial 與 UDP Port 9000，再統一轉成 **OSC 封包（Port 7000）** 餵給 TouchDesigner / Max/MSP。**學生不用寫兩套軟體！**
2. **AI Agent 怎麼「摸到」桌上的實體硬體？**
   - 人類用眼睛看 Serial Monitor；**AI Agent 則是透過命令列硬體探針（`node hw-bridge/hw_doctor.js`）**直接打開電腦的 `COMx` / `/dev/ttyACM0` / `/dev/cu.usbmodem*`：
     - Agent 可以自己下指令**掃描哪個 USB Port 插著 ESP32-C3**；
     - Agent 可以自己**抓取 3 秒鐘真實感測器數值**來判斷你是不是沒共地、還是分壓電阻接錯；
     - Agent 可以自己送 `{"cmd":"LED","r":0,"g":255,"b":0}` 讓桌上的實體燈條亮綠燈，驗證反向控制成功！

---

## 二、為什麼需要「1 個 Agent 控制 3 個 Agents」一起解決軟硬體問題？

當你把感測器接上 ESP32-C3、再連到電腦舞台畫面時，只要「畫面沒動」或「燈條亂閃」，問題可能出在三個完全不同的地方：
- 是**杜邦線插錯腳、5V 燈條沒跟 C3 共地（GND）、I2C `SDA/SCL` 接反**？（硬體電路問題）
- 還是**韌體腳位寫成舊版 ESP32、用了 `delay()` 卡住序列埠、感測門檻設太高**？（微控制器韌體問題）
- 還是**電腦端開錯 COM Port、鮑率 `9600` vs `115200` 對不上、JSON 欄位名字跟 TouchDesigner OSC 對不上**？（電腦軟體橋接問題）

如果把這三件事塞給**同一個 AI 對話視窗**，它常常「改了韌體欄位卻忘了改電腦端接收程式」，或者「明明是線鬆掉卻一直改程式碼」。

因此我們建構 **「1 主控 + 3 專職」的四代理軟硬體聯調架構**：

```mermaid
flowchart TB
    User["創作者 / 學生\n（描述穿戴互動想法或現場故障現象）"] --> Lead

    Lead["👑 主控 Agent：軟硬體整合總指揮 (Lead Integrator)\n職責：鎖定【共用腳位與通訊契約】、依序/平行調度 3 個子代理、交叉比對找出跨界問題"]

    Lead -->|"1. 派工檢查電路與實測 USB 訊號"| A1["🔌 Agent 1：硬體接線與電氣診斷師\n(Hardware & Wiring Doctor)\n• 產出防呆杜邦線接線表與共地檢查\n• 執行 hw_doctor.js 實測 USB Port 與原始電壓/I2C"]
    Lead -->|"2. 依鎖定腳位與封包格式派工"| A2["⚡ Agent 2：ESP32-C3 韌體感測工程師\n(Firmware & Sensor Agent)\n• 撰寫非阻塞感測濾波 + 雙向 Serial/UDP 韌體\n• 執行 arduino-cli 編譯燒錄與門檻校正"]
    Lead -->|"3. 依同一份封包契約平行派工"| A3["🎭 Agent 3：舞台軟體與 OSC 橋接師\n(Stage Software & OSC Agent)\n• 維護 serial_osc_bridge.js (Serial/UDP ↔ OSC :7000)\n• 打通網頁舞台與 TouchDesigner 雙向燈光回饋"]

    A1 -.->|"回報實測 Port、I2C 位址與訊號異常"| Lead
    A2 -.->|"回報韌體狀態與感測波形"| Lead
    A3 -.->|"回報電腦收包率與 OSC 轉發結果"| Lead
```

---

## 三、120 分鐘課堂實作流程（從插線到 1 控 3 全自動聯調）

### 階段一（00:00 - 00:20 · 20 分鐘）：看懂實體硬體怎麼接上電腦軟體
1. 打開 [HARDWARE_TO_SOFTWARE_GUIDE.md](../wearable-esp32c3/HARDWARE_TO_SOFTWARE_GUIDE.md)，對照桌上的 **ESP32-C3 + MPU6050（或電位器/彎曲感測器）+ WS2812B 燈環**。
2. 記住三條保命硬體鐵律：
   - **鐵律 1（共地）**：外接 5V 電池盒／供電給 WS2812B 燈條時，電源的 `GND` **一定要用一條線連回 ESP32-C3 的 `GND`**，否則燈條訊號沒有參考電位會瘋狂亂閃！
   - **鐵律 2（資料線與 USB CDC）**：確認使用可傳資料的 USB-C 線，Arduino IDE 開發板選 `ESP32C3 Dev Module` 且 **`USB CDC On Boot: "Enabled"`**（否則燒完程式電腦讀不到 `Serial.println`！）。
   - **鐵律 3（C3 安全腳位）**：I2C 接 `SDA=GPIO6, SCL=GPIO7`；類比分壓感測器接 `GPIO0` 或 `GPIO1`；燈條訊號接 `GPIO2`（串 `330Ω` 電阻）；震動馬達經電晶體接 `GPIO10`。

---

### 階段二（00:20 - 00:45 · 25 分鐘）：第一次硬體接軟體 — 燒入雙向基準韌體並跑通橋接器

1. **燒入雙向聯調韌體**：
   - 用 Arduino IDE 開啟 [esp32c3_bidirectional.ino](../hw-bridge/esp32c3_bidirectional/esp32c3_bidirectional.ino) 並上傳至 ESP32-C3。
2. **用硬體探針測試「AI 能不能看見你的板子」**：
   ```bash
   # 自動掃描電腦上的 USB Serial Port 並讀取板子傳來的即時感測器 JSON！
   node hw-bridge/hw_doctor.js --scan
   node hw-bridge/hw_doctor.js --probe
   ```
   *(若課堂現場暫無實體板子，加上 `--mock` 即可模擬真實 ESP32-C3 USB 序列埠資料流！)*
3. **啟動「硬體 ↔ 舞台軟體 & TouchDesigner OSC」三合一橋接器**：
   ```bash
   # 有線插著 USB 時（自動抓取 Serial Port，同時開啟 UDP :9000 與 TouchDesigner OSC :7000）
   npm run bridge
   ```
   - 打開瀏覽器 `http://localhost:3200`：
     - **硬體 → 軟體**：搖晃手上的 `MPU6050` 或彎曲感測器，網頁上的舞台能量環與 OSC 輸出即時跳動！（若有開 TouchDesigner，新增 `OSC In CHOP` 設 `Network Port = 7000` 立刻看到波形！）
     - **軟體 → 硬體**：點擊網頁上的 **「測試點亮實體燈條（琥珀光）」** 或 **「觸發手腕震動拍點」**，訊號直接經由 USB Serial / UDP 送回桌上的 ESP32-C3 點亮實體燈珠！

---

### 階段三（00:45 - 01:35 · 50 分鐘）：重頭戲 — 建構「1 個 Agent 控制 3 個 Agents」一起解決軟硬體故障與新互動需求！

現在我們要親手建構 **1 個主控 Agent 控制 3 個子 Agents**，讓它們一起解決真實穿戴創作中最常遇到的兩個任務：

#### 實戰演練 A：聯合排錯 —「為什麼硬體接上軟體後，揮手沒反應且數值亂跳？」（25 分鐘）
1. 先執行故障模擬（或故意在麵包板上拔掉分壓接地線／對調鮑率）：
   ```bash
   # 產生一份真實現場常見的複合型軟硬體故障現場報告（供 Agent 1 探針讀取）
   node hw-bridge/hw_doctor.js --simulate-fault mixed
   ```
   這會模擬出一個經典的**跨三界複合故障**：
   - **硬體層問題**：`MPU6050` I2C 回報 `NACK (0x00)`（`SDA/SCL` 接反在 `GPIO7/6`），且 `GPIO0` 類比讀值在 `0 ~ 4095` 劇烈跳動（彎曲感測器少接 `10kΩ` 分壓下拉電阻呈現浮接 Floating）！
   - **韌體層問題**：韌體送出的欄位叫 `g_val`，且燈效裡寫了 `delay(200)` 導致電腦反向送來的點燈指令嚴重漏接！
   - **軟體橋接層問題**：電腦端橋接器預期接收欄位為 `impactG`，導致 TouchDesigner OSC 收不到峰值觸發！

2. **啟動「1 主控 Agent 控制 3 子 Agents」聯合會診！**
   你可以選擇**以下任一種方式**啟動 1 控 3 戰隊：

   **方式一：在 Paseo 中直接對「主控 Agent」貼上 1 控 3 總指揮提示詞（推薦，最直觀看見 MCP 自動派工！）**
   ```bash
   paseo run --title "Lead: 1-Controls-3 Hardware-Software Integrator" --provider antigravity \
     "請完整讀取 prompts/1-controls-3/00-commander-lead.md，立即透過 Paseo MCP 建立並控制 3 個專職子 Agents（Agent 1 硬體接線診斷師、Agent 2 ESP32-C3 韌體工程師、Agent 3 舞台軟體與 OSC 橋接師），先讓 Agent 1 執行 node hw-bridge/hw_doctor.js --diagnose-fault 抓出實體接線與訊號問題，再由你統一制定軟硬體介面契約，指揮 Agent 2 與 Agent 3 對齊韌體與橋接軟體，最後給我一份『學生動手改接哪兩條杜邦線 + 軟硬體對齊驗證通過』的完整行動清單！"
   ```

   **方式二：執行 CLI 1 控 3 自動編排腳本（看懂背後 `paseo run` + `paseo wait` + `paseo send` 如何用程式控制 3 個 Agents！）**
   ```bash
   bash scripts/run-1-controls-3.sh
   ```

3. **觀摩重點（在 Paseo UI 或 `paseo ls` 觀看 1 控 3 協作）**：
   - 你會看到 **主控 Agent** 不自己瞎猜，而是先叫 **Agent 1** 跑硬體診斷工具，拿到「哪條實體線接錯」的證據；
   - 接著主控 Agent 把**鎖定後的腳位表與 JSON 契約**同時發給 **Agent 2（改韌體）** 與 **Agent 3（改電腦端 OSC 橋接）**，徹底消滅「韌體跟軟體欄位對不上」的鬼打牆！

#### 實戰演練 B：三大生理探測擴充 — 用 1 控 3 打通「心率・肌電・呼吸膚電」舞台互動（25 分鐘）
完全對齊 **[115-1 穿戴裝置表演材料包與課綱](../wearable-esp32c3/BIOSENSOR_CASES_115_1.md)**，全班可分三組挑選一項生理探測（亦可燒錄三合一韌體 [esp32c3_biosensor_suite.ino](../hw-bridge/esp32c3_biosensor_suite/esp32c3_biosensor_suite.ino)），用 `bash scripts/run-1-controls-3.sh mcp bio` 演練生理訊號會診：

1. **❤️ 生理案例一《心之光脈 HeartPulse》（W7 / W10）**：`MAX30102 血氧心跳模組` + 黑色魔鬼氈遮光指套 + `MPU6050` 跳舞運動偽影遮罩（`Coasting BPM` 防爆音）→ 驅動 `390Ω` 限流 `WS2812B 30燈` 與 `2N2222` 震動馬達，並送出 `/bio/c3-01/bpm`、`/bio/c3-01/beat` 至 **Max/MSP / Processing**！
2. **💪 生理案例二《肌力雷鳴 MuscleForce》（W7 / W12 狀態機）**：`KIT0012 EMG 肌電模組`（或 `5mm 單面導電膠布 + 金屬四合扣` 布袖，兩貼前臂肌腹、一貼手肘骨頭參考點，串 `1KΩ` 進 `GPIO1`）+ **開機 6 秒個人化自動校正狀態機** → 驅動 `MAX7219 8x8 點陣` 能量條與 **Max/MSP / PureData** 音色濾波張力（`/bio/c3-01/emg`）！
3. **🌬️ 生理案例三《呼吸共鳴 BreathSync》（W7 / W11 ESP-NOW 雙人共演）**：肋骨彈性帶 `KEYES/FSR 薄膜壓力 + 10KΩ`（`GPIO0` 慢波呼吸）+ 掌心 `單面導電膠布 + 1MΩ`（`GPIO3` 膚電 GSR 與雙人牽手觸碰，完美解決 ESP32-C3 無 `touchRead` 限制）→ `ESP-NOW` 雙人呼吸相位同步與 **Processing / TouchDesigner** 全場呼吸粒子海（`/bio/c3-01/breath`、`/bio/c3-01/gsrTouch`）！

---

### 階段四（01:35 - 02:00 · 25 分鐘）：拔掉 USB 線！無線上台與雙向聯調總驗收

1. 在 `esp32c3_bidirectional.ino` 填入教室或舞台專用的 2.4GHz Wi-Fi SSID、密碼與電腦 IP（電腦執行 `hostname -I` 或 `ipconfig` 查看）。
2. 燒錄完成後，**拔掉 USB 線，接上 3.7V 鋰電池與 5V 升壓模組**，將裝置綁在手腕上！
3. 電腦端保持執行 `npm run bridge`（完全不用改任何設定，自動從 USB Serial 無縫接手 UDP `:9000` 封包！）。
4. **現場上台三項驗收**：
   - [ ] 舞者在教室／舞台角落揮手，電腦 `http://localhost:3200` 與 TouchDesigner `:7000` 延遲低於肉眼可覺察範圍（`< 30ms`）。
   - [ ] 從電腦舞台控制台按下 **「暗場無聲震動拍點」**，舞者手腕上的馬達準確震動提示。
   - [ ] 故意關掉 Wi-Fi 熱點模擬干擾，舞者身上的燈條不黑屏、不卡死，自動維持本地感測器呼吸互動！
