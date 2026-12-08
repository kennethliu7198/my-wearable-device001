# 六道「多合一元件 × ESP-NOW 雙人傳輸」穿戴表演實戰題庫 (Multi-in-One Duet Challenges)

> **題庫設計理念（對應課綱第 11～16 週：ESP-NOW 多人穿戴、狀態機、期中/期末專題黑客松）**
> 單純練習「按一個按鈕亮一顆燈」很難變成舞台作品。以下 **6 道多合一綜合實戰題**，每一題都結合了 **115-1 材料包中 5～8 種不同的感測與聲光致動元件**，並透過 **ESP-NOW 點對點無線通訊（延遲 `< 5ms`、完全不需劇場路由器！）** 讓兩位表演者的身體產生跨空間對話。
>
> 每道題目皆附有 **【雙板腳位表】** 與 **【1 控 3 Agents 提示詞任務卡】** —— 學生抽題後，可直接指揮 Paseo 的「1 主控 + 3 子 Agents」完成從麵包板接線、雙板韌體燒錄到電腦舞台軟體（Max/MSP・PD・Processing・TouchDesigner）連動的完整作品！

---

## 全題庫元件覆蓋矩陣（6 題練遍材料包 100% 元件！）

| 題號與展演名稱 | 姿態/距離 | 光/聲/壓電 | 生理/織品 | 輸出聲光致動 | 通訊架構 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **題目 1《拋接光球》** | `MPU6050` | `CDS 光敏` + `1KΩ 旋鈕` + `輕觸開關` | — | `WS2812B 30燈` + `DC 震動馬達` | 雙向 ESP-NOW |
| **題目 2《距離與心跳引力》** | `HC-SR04 超音波` | — | `MAX30102 心率` + `金屬四合扣/導電布` | `MAX7219 8x8 點陣` + `8Ω 微型喇叭` + `WS2812B` | 雙向 ESP-NOW |
| **題目 3《氣息與踏步風暴》** | — | `KY-037 麥克風` + `35φ 壓電踏步` | `FSR 呼吸胸帶` | `WS2812B 30燈` + `5mm LED` + `DC 震動馬達` | 雙向 ESP-NOW 光影拔河 |
| **題目 4《肌力傀儡師》** | `MPU6050 傾角` | `輕觸開關` | `KIT0012 EMG 肌電` | `MAX7219 8x8 箭頭` + `DC 震動馬達` + `35φ 壓電音` | 主從 ESP-NOW 盲眼引導 |
| **題目 5《暗影竊聽與護盾》** | `HC-SR04 超音波` | `CDS 光敏` × 2 | `導電膠水手繪符文` | `MAX7219 8x8 倒數` + `WS2812B` + `5mm 紅綠 LED` | 雙向 ESP-NOW 求救救援 |
| **題目 6《雙生共感樂器》** | `MPU6050` | `KY-037` / `35φ 壓電` | `MAX30102` + `KIT0012` + `FSR` + `導電膠布` | `WS2812B` + `MAX7219` + `震動馬達` | **雙人 ESP-NOW + 第 3 板 USB 直入 OSC 舞台** |

---

## 題目一：《拋接光球 Catch the Light》
**—— 姿態揮擲 × 旋鈕調速 × 光敏開掌接球 × 燈帶飛躍 × 觸覺撞擊**

### 1. 表演情境
舞台兩端各站一位舞者，手臂皆穿戴 30 顆 `WS2812B` 袖甲與手腕 `震動馬達`：
- **持球蓄力**：一顆發光能量球停在舞者 A 袖口呼吸閃爍；A 轉動腰間的 **`1KΩ 可變電阻旋鈕`** 即時改變光球顏色與飛行速度。
- **揮臂拋球**：當 A 猛然甩臂（`MPU6050 > 2.2G`），光球沿著 A 的手臂從第 0 顆燈珠飛奔到第 29 顆熄滅，瞬間透過 **ESP-NOW** 把球「射」向空中的舞者 B！
- **開掌見光接球**：舞者 B 胸口配戴 **`CDS 光敏電阻`**（平時用手掌遮住處於暗態）。當 B 收到手腕**預警微震**後，必須在 **1.2 秒時間窗內張開手掌讓舞台光照射 CDS** 才能成功「接住光球」！接住瞬間 B 的燈帶由指尖向肩膀逆向流光亮起並重震一下；若漏接，兩人同時閃紅燈懲罰（可按 `12x12 輕觸開關` 重新發球）。

### 2. 雙板 ESP32-C3 接線分配（對照 `KIT_115_1_COMPONENT_WIRING_ATLAS.md`）
- **兩板共通**：`GPIO2` → `390Ω` → `WS2812B 30燈`；`GPIO10` → `1KΩ` → `2N2222` → `DC 震動馬達`；`GPIO4` → `輕觸開關`（接 GND，`INPUT_PULLUP`）。
- **舞者 A 加接**：`GPIO6/7` → `MPU6050 (SDA/SCL)`；`GPIO0` → `1KΩ 可變電阻`中間腳（左右接 3.3V 與 GND）。
- **舞者 B 加接**：`GPIO0` → `CDS 光敏電阻` + **`10KΩ` 分壓電阻到 GND**；也可同樣接上 `MPU6050` 讓 B 接住後能再把球甩回給 A（雙向無限對打！）。

### 3. 【貼給 Paseo 主控 Agent 的 1 控 3 任務卡】
```text
請讀取 prompts/1-controls-3/00-commander-lead.md 與 wearable-esp32c3/KIT_115_1_COMPONENT_WIRING_ATLAS.md。
我們是第 1 組 (GROUP_ID=1)，要實作雙人 ESP-NOW 穿戴題目一《拋接光球 Catch the Light》。
請控制底下 3 個子 Agents 幫我們完成：
1. Agent 1：產出舞者 A 與舞者 B 的麵包板杜邦線接線檢查單（特別檢查 CDS 的 10KΩ 分壓、WS2812B 的 390Ω 與共地、2N2222 震動馬達接法）。
2. Agent 2：以 hw-bridge/esp32c3_espnow_duet_node/esp32c3_espnow_duet_node.ino 為基礎，實作免抄 MAC 的分組 ESP-NOW 雙向拋接狀態機（HOLDING -> FLYING_OUT -> IN_AIR_WINDOW_1200MS -> CAUGHT / DROPPED），全程用 millis() 禁止 delay()。
3. Agent 3：設定當任一塊板子插上電腦 USB 跑 npm run bridge 時，能將拋球與接球事件轉成 /wearable/duet/throw 與 /catch OSC 訊號觸發舞台音效！
```

---

## 題目二：《距離與心跳引力 Proximity & Heart Gravity》
**—— 超音波身體距離 × MAX30102 心率 × 8x8 點陣面具眼神 × 微型喇叭心跳音 × 四合扣擁抱**

### 1. 表演情境
探討人際距離與親密焦慮的雙人舞：
- 舞者 A 胸前配戴 **`HC-SR04 超音波感測器`** 與耳垂/指套 **`MAX30102 心率模組`**。
- 當兩人從 200 公分外緩步靠近至 30 公分時，A 量到的距離與真實心率透過 **ESP-NOW** 即時傳給舞者 B：
  - B 臉部面具上的 **`MAX7219 8x8 矩陣 (X0032)`** 圖案隨距離分三階段變化：`>120cm` 為平靜單點 → `50~120cm` 為隨 A 心跳搏動縮放的空心方框 → `<50cm` 變成劇烈跳動的愛心圖騰！
  - B 肩上的 **`0.5~1W 8Ω 微型喇叭`**（經 `2N2222` 放大）隨兩人距離拉近，心跳 `tone()` 低頻脈衝聲越來越急促！
- **終極觸發**：當兩人貼近並將手腕上的 **`金屬四合扣`**（或 `單面導電膠布`）扣合導通瞬間，雙人 `WS2812B` 同步綻放溫暖金光，心跳音轉為和諧長音。

### 2. 雙板 ESP32-C3 接線亮點（★ 必練分壓保護！）
- **舞者 A**：`GPIO6/7` → `MAX30102 (0x57)`；`GPIO5` → `HC-SR04 Trig`；**`GPIO4` ← `HC-SR04 Echo`（★ 必用兩顆 `1KΩ` 分壓將 5V 降為 2.5V 再進 GPIO4！）**；`GPIO21` → 金屬四合扣導通偵測（`INPUT_PULLUP`）；`GPIO2` → `WS2812B`。
- **舞者 B**：`MAX7219 (DIN=GPIO20, CS=GPIO5, CLK=GPIO4)`；`GPIO10` → `1KΩ` → `2N2222` + `390Ω` 限流 → `8Ω 微型喇叭`；`GPIO2` → `WS2812B`。

### 3. 【貼給 Paseo 主控 Agent 的 1 控 3 任務卡】
```text
請讀取 prompts/1-controls-3/00-commander-lead.md 與 wearable-esp32c3/KIT_115_1_COMPONENT_WIRING_ATLAS.md。
我們要實作雙人 ESP-NOW 題目二《距離與心跳引力》。請控制 3 個子 Agents：
1. Agent 1：畫出 HC-SR04 5V Echo 腳使用材料包兩顆 1KΩ 電阻分壓進 ESP32-C3 GPIO4 的精確麵包板插法，以及 2N2222 驅動 8Ω 微型喇叭不燒線圈的限流接法。
2. Agent 2：實作非阻塞超音波測距（使用限時 pulseIn(pin, HIGH, 15000) 避免無回波卡死迴圈！）、MAX30102 失鎖記憶心率、以及舞者 B 的 MAX7219 8x8 點陣三階段圖騰切換與 ESP-NOW 同步。
3. Agent 3：打通電腦端 serial_osc_bridge.js 將雙人距離 /duet/distanceCm 與心率 /bio/bpm 轉送至 Processing / Max/MSP。
```

---

## 題目三：《氣息吹拂與踏步風暴 Breath Wind & Footstep Storm》
**—— 麥克風吹氣 × 胸帶呼吸 FSR × 鞋底壓電片踏擊 × 雙人 30 燈流光拔河**

### 1. 表演情境
「風之舞者 A」與「大地舞者 B」的能量對抗：
- 兩人身上各有一條從腰際延伸到肩膀的 30 顆 `WS2812B` 能量燈條，初始點亮在中間第 15 顆。
- **舞者 A（風）**：深吸氣撐開肋骨 **`FSR 薄膜壓力胸帶`** 蓄滿風壓後，對領口 **`KY-037 高感度麥克風`** 吹氣或發聲吟唱 → 透過 **ESP-NOW** 把光界線一格一格「吹」向舞者 B（A 越吹，B 身上的青色風暴越逼近滿格並觸發 B 的 `震動馬達`）！
- **舞者 B（大地）**：重踏舞台地板，觸發貼在鞋底的 **`35φ 扁平壓電片 Piezo`**（並聯 `1MΩ` 洩放電阻）→ 每踏擊一次地板，就透過 **ESP-NOW** 發出一記琥珀色地震衝擊波，把光界線狠狠震退回舞者 A 身上！胸前 **`5mm 單色 LED`** 指示誰目前佔據優勢。

### 2. 雙板 ESP32-C3 接線亮點
- **舞者 A**：`GPIO0` → `FSR 胸帶 + 10KΩ 到 GND`；`GPIO1` → `KY-037 AO`；`GPIO2` → `390Ω` → `WS2812B`；`GPIO5` → `390Ω` → `5mm LED`。
- **舞者 B**：`GPIO3` → `鞋底 35φ 壓電片`（紅黑線間**並聯 `1MΩ`**，再串 `1KΩ` 進 `GPIO3` 防高壓突波！）；`GPIO10` → `1KΩ` → `2N2222` → `DC 震動馬達`；`GPIO2` → `390Ω` → `WS2812B`；`GPIO5` → `390Ω` → `5mm LED`。

### 3. 【貼給 Paseo 主控 Agent 的 1 控 3 任務卡】
```text
請讀取 prompts/1-controls-3/00-commander-lead.md 與 wearable-esp32c3/KIT_115_1_COMPONENT_WIRING_ATLAS.md。
我們要實作雙人 ESP-NOW 題目三《氣息吹拂與踏步風暴》。請控制 3 個子 Agents：
1. Agent 1：產出舞者 A (FSR+10KΩ、KY-037) 與舞者 B (鞋底 35φ 壓電片並聯 1MΩ 防高壓接法、震動馬達) 的穿戴防脫落與接線指南。
2. Agent 2：實作雙人 ESP-NOW 能量拔河狀態機 (tugScore 0~30)：A 吸氣且吹氣時加分推向 B，B 踏步峰值 (加上 120ms 防連跳 Cooldown) 時扣分震退回 A，任一方達極限時觸發全燈爆發特效。
3. Agent 3：將拔河比數 /duet/tugScore 與踏步重拍 /duet/stomp 轉出 OSC :7000 供 Max/MSP / TouchDesigner 同步控制舞台左右聲道風聲與鼓聲！
```

---

## 題目四：《肌力傀儡師 Muscle Puppeteer》
**—— KIT0012 EMG 肌電張力 × MPU6050 傾角 × 8x8 點陣方向箭頭 × 盲眼觸覺音高引導**

### 1. 表演情境
探討控制與臣服的劇場雙人小品：
- **舞者 A（傀儡師）**：站在舞台聚光燈外，前臂貼上 **`KIT0012 EMG 肌電感測器`**（開機 6 秒自動個人化校正），手背戴 **`MPU6050`**。A 不說話也不碰觸 B，僅靠**手腕傾斜方向（前／後／左／右）**與**前臂肌肉繃緊程度（`0.0 ~ 1.0`）**透過 **ESP-NOW** 發號施令。
- **舞者 B（蒙眼傀儡）**：雙眼蒙上黑布站在舞台中央。B 胸前的 **`MAX7219 8x8 矩陣`** 向台下觀眾清楚亮出 A 下達的「↑ ↓ ← → 方向箭頭」（觀眾看得見指令，但蒙眼的 B 看不見！）；B 完全依靠肩膀上的 **`DC 震動馬達`（PWM 強弱代表出力大小）** 與衣領 **`35φ 壓電片`（不同頻率短音代表四個方向）** 接收身體密碼，做出被無形絲線拉扯的肢體表演！

### 2. 雙板 ESP32-C3 接線亮點
- **舞者 A**：`GPIO1` ← `1KΩ` ← `KIT0012 EMG AOUT`（三電極兩肌腹一骨頭）；`GPIO6/7` → `MPU6050`；`GPIO4` → `輕觸開關`（按一下隨時重跑 6 秒肌電校正）；`GPIO2` → `WS2812B`（顯示自身發力光條）。
- **舞者 B**：`MAX7219 (DIN=GPIO20, CS=GPIO5, CLK=GPIO4)`；`GPIO10` → `1KΩ` → `2N2222` → `DC 震動馬達`；`GPIO21` → `390Ω` → `35φ 壓電片`（`tone()` 四方向音高提示）；`GPIO2` → `WS2812B`。

### 3. 【貼給 Paseo 主控 Agent 的 1 控 3 任務卡】
```text
請讀取 prompts/1-controls-3/00-commander-lead.md、wearable-esp32c3/BIOSENSOR_CASES_115_1.md 與 KIT_115_1_COMPONENT_WIRING_ATLAS.md。
我們要實作雙人 ESP-NOW 題目四《肌力傀儡師》。請控制 3 個子 Agents：
1. Agent 1：指導 KIT0012 EMG 三電極貼位與 GPIO1 保護接法，以及舞者 B 同時掛載 MAX7219 8x8 點陣、震動馬達與壓電蜂鳴片的腳位不衝突接線表。
2. Agent 2：為舞者 A 實作 MPU6050 Pitch/Roll 四方向判定 + EMG 6 秒自動校正包絡線，透過 ESP-NOW 即時傳給舞者 B 繪製 8x8 點陣箭頭 bitmap 並輸出對應 PWM 震動與非阻塞音高提示。
3. Agent 3：透過 serial_osc_bridge.js 將傀儡師方向與肌力張力同步轉為 OSC 訊號驅動舞台懸絲投影。
```

---

## 題目五：《暗影竊聽與共振護盾 Shadow & Shield》
**—— 雙光敏聚光燈曝露 × 超音波警戒 × 導電膠水手繪符文觸控 × 雙人護盾救援**

### 1. 表演情境
互動沉浸式走位演出（觀眾可持手電筒參與！）：
- 舞者 A 前胸與後背各縫一顆 **`CDS 光敏電阻`**，腰側配戴 **`HC-SR04 超音波`**。當觀眾手電筒強光掃到 A、或有人逼近 `< 60cm` 時，A 胸前 `5mm 紅色警戒 LED` 急閃、`MAX7219 8x8 矩陣` 開始 5 秒倒數骷髏圖案，並透過 **ESP-NOW** 向遠處的同伴 B 發出急促求救脈衝！
- 舞者 B 手臂布料上用材料包的 **`Bare Conductive 導電膠水`**（或 `單面導電膠布`）手繪了三道幾何符文（接 `1MΩ` 分壓電路）。B 必須在 5 秒倒數歸零前撫摸啟動符文，透過 **ESP-NOW** 為 A 披上「青色共振護盾（3 秒無敵免疫強光）」，化險為夷！

---

## 題目六（期末展演旗艦大滿貫）：《雙生共感樂器 Twin-Body Orchestra》
**—— 雙舞者全無線 ESP-NOW 對傳 ＋ 第 3 顆 ESP32-C3 舞台接收盒 USB 直入 Max/MSP・Processing・TouchDesigner**

### 1. 為什麼正式劇場演出推薦「2 穿戴 + 1 舞台 USB 接收盒」三板架構？
> **★ 極重要硬體真相**：ESP32-C3 只有一組 2.4GHz 無線電。如果讓舞者身上的板子「一邊跑 ESP-NOW（預設 Channel 1），一邊又去連劇場 Wi-Fi 路由器（可能在 Channel 6 或 11）」，無線頻道會被路由器拉走導致 ESP-NOW 斷線掉包！
> **劇場零掉包標準架構**：
> - **場上兩位舞者（Node 1 & Node 2）**：只開 **純 ESP-NOW（固定 Channel 1）**，完全不連任何 Wi-Fi 路由器！全場觀眾 500 支手機開熱點也搶不走他們的連線，延遲穩定 `< 5ms`！
> - **音控桌電腦旁（Node 0 舞台接收發射盒 Dongle）**：拿第 3 顆台幣 $100 的 `ESP32-C3 SuperMini` 插在電腦 USB 上（什麼感測器都不用接！），它用 ESP-NOW 同步接收場上兩位舞者的所有動作與生理封包，直接從 **USB Serial (`115200`)** 餵進電腦的 `npm run bridge` → 自動轉成 **OSC `:7000`** 給 Max/MSP、PureData、Processing、TouchDesigner；導演在電腦按暗場或重拍按鈕，也由這顆 USB 接收盒透過 ESP-NOW 瞬間廣播給場上所有舞者！

```mermaid
flowchart LR
    D1["💃 舞者 A (ESP32-C3 #1)\nMPU6050 + EMG 肌電\nWS2812B + 震動馬達\n(3.7V 鋰電池全無線)"] <==>|"純 ESP-NOW (Ch.1)\n< 5ms 雙人直接共鳴"| D2["🕺 舞者 B (ESP32-C3 #2)\nMAX30102 心率 + FSR 呼吸帶\nMAX7219 點陣 + 導電膠布\n(3.7V 鋰電池全無線)"]

    D1 ==>|"ESP-NOW 廣播"| Dongle["📡 舞台接收盒 (ESP32-C3 #0)\n不接感測器，插在音控電腦 USB"]
    D2 ==>|"ESP-NOW 廣播"| Dongle
    Dongle ==>|"導演反向 Cue 廣播"| D1
    Dongle ==>|"導演反向 Cue 廣播"| D2

    Dongle <==>|"USB-C 資料線\nSerial 115200 JSON"| Bridge["💻 電腦端 npm run bridge\n(serial_osc_bridge.js)"]
    Bridge <==>|"OSC UDP :7000"| Media["🎶 Max/MSP · PureData\n🎨 Processing · TouchDesigner"]
```

👉 **本專案已直接內建這套「舞者 A / 舞者 B / 舞台接收盒 三合一免抄 MAC 韌體」**！請見：`hw-bridge/esp32c3_espnow_duet_node/esp32c3_espnow_duet_node.ino` 與教學講義 `curriculum/06-espnow-duet-multi-component-lab.md`。
