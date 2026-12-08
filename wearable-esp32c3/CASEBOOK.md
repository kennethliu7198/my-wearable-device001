# 穿戴裝置表演 × ESP32-C3 多 Agents 應用案例集 (Wearable Performance Casebook)

在**數位表演藝術與穿戴式互動創作**中，將微控制器從一般開發板換成超輕巧的 **ESP32-C3**（如 `ESP32-C3 SuperMini` 或 `Seeed Studio XIAO ESP32C3`），能大幅減輕舞者手腕、胸口、頭飾與手套的負擔。

然而，穿戴展演創作同時橫跨**「感測訊號處理、光學與觸覺編排、無線通訊/上位機連動、服裝縫製後 OTA 維護、電池與舞台容錯安全」**五大維度。若只靠單一 AI 對話視窗從頭寫到尾，極易發生：
1. **硬體腳位幻覺**：AI 誤寫舊版 ESP32 的 `GPIO34` 或 `touchRead()`（ESP32-C3 皆不支援），導致現場編譯不過。
2. **燈效卡死感測與通訊**：AI 用 `for + delay(40)` 寫流水燈，結果舞者揮手抓不到峰值、舞台導演發的 Cue 點漏接。
3. **舞台災難**：NeoPixel 全白全亮瞬間抽乾小型鋰電池造成重開機，或觀眾進場干擾 Wi-Fi 時整件舞衣卡死黑屏。

以下設計 **三個由淺入深的穿戴裝置表演多 Agents 實戰應用案例**，皆可直接透過 **Paseo**（或標準多 Agent 角色契約）落地執行。

---

## 系統角色編制：穿戴展演「四人多代理劇組」

```mermaid
flowchart TB
    Director["創作者 / 舞台技術統籌"] -->|"表演意圖與互動腳本"| Lead["1. 前導指揮官 (Show-Orchestrator)\n拆解軟硬體規格與對齊通訊封包"]
    Lead -->|"Worktree A"| FW["2. 穿戴韌體代理 (Firmware-Coder)\nESP32-C3 感測濾波、非阻塞燈效、OTA"]
    Lead -->|"Worktree B"| Host["3. 上位機橋接代理 (Stage-Host-Coder)\nUDP/OSC 轉發 TouchDesigner/Max 與導演監控台"]
    Lead -->|"唯讀異質模型審查"| Safety["4. 硬體與舞台安全審查員 (Hardware-Safety-Reviewer)\n依 ESP32C3_HARDWARE_RULES.md 攔截腳位/電流/斷線風險"]
```

---

## 案例一：單人肢體動力與暗場無聲節拍 —《脈動袖甲 PulseSleeve》

### 1. 表演情境與創作意圖
現代舞獨舞者在全黑舞台出場。手腕與前臂穿戴輕量化袖甲：
- **慢速呼吸期**：手肘彎曲角度（Flex Sensor）控制袖口光帶的色溫（伸直為冷青色，彎曲聚攏漸變為暖琥珀色）。
- **爆發重拍期**：當舞者甩臂頓點（`MPU6050` 合加速度超過 `2.2G` 門檻）時，觸發由手腕向肩膀擴散的流星光波。
- **暗場無聲節拍（Silent Haptic Cue）**：在沒有背景音樂的靜默段落，袖內微型震動馬達給予舞者精準的拍點提示，觀眾完全聽不見，但舞者能精準卡拍。

### 2. ESP32-C3 硬體與感測器配置

| 元件 | 建議 ESP32-C3 腳位 | 電路與穿戴注意事項 |
| :--- | :--- | :--- |
| **MPU6050 六軸慣性感測器** | `SDA = GPIO6`, `SCL = GPIO7` | I2C 3.3V 供電；固定於手腕背側減少布料晃動雜訊 |
| **彎曲感測器 (Flex Sensor)** | `GPIO0` (ADC1_CH0) | 搭配 `10kΩ` 分壓電阻接 3.3V 與 GND；縫於手肘關節外側彈性布套 |
| **WS2812B 軟質燈帶 (24~30 顆)** | `GPIO2` (串接 `330Ω`) | 由 5V 升壓模組獨立供電並共地；**注意 `GPIO2` 開機不可被外部下拉**；韌體限流 `BRIGHTNESS <= 72` |
| **ERM 微型扁平震動馬達 (3V)** | `GPIO10` (PWM) | **不可由 GPIO 直推**；須經 `2N2222` NPN 電晶體 + `1N4148` 飛輪二極體驅動 |

### 3. 多 Agents 協作流程與 Paseo 實戰指令

1. **階段一（雙代理平行開發與硬體審查）**：
   - `Firmware-Coder` 在獨立 Worktree 撰寫 `millis()` 100Hz IMU 採樣、指數移動平均濾波（EMA）與 60FPS 燈效狀態機。
   - `Hardware-Safety-Reviewer`（唯讀異質模型）對照 `ESP32C3_HARDWARE_RULES.md` 審查腳位、電流與零 `delay()`。
2. **階段二（排練數據驅動的 `Choreography-Tuner` 調校代理）**：
   - 舞者穿戴實測 30 秒，錄下 Serial CSV（`timestamp,ax,ay,az,flex_raw`）。
   - 派出分析代理讀取實測 CSV，自動算出「日常呼吸晃動上限」與「刻意揮臂爆發門檻（加上 Hysteresis 遲滯區間與 `250ms` Cooldown 防連發）」。

**可直接使用的 Paseo 派工範例：**
```bash
# 1. 派出韌體代理撰寫非阻塞穿戴程式
paseo run --title "C3-Firmware: PulseSleeve" --provider codex \
  --new-workspace worktree --worktree-mode branch-off --new-branch feat/pulse-sleeve --no-wait \
  "請先閱讀 wearable-esp32c3/ESP32C3_HARDWARE_RULES.md。請為 ESP32-C3 撰寫 PulseSleeve 韌體：整合 MPU6050 (SDA=6, SCL=7)、Flex Sensor (GPIO0)、30 顆 WS2812B (GPIO2, 亮度上限 72) 與震動馬達 (GPIO10 PWM)。全程使用 millis() 狀態機嚴禁 delay()，並加上 250ms 揮臂觸發冷卻時間防抖動。"

# 2. 派出異質模型唯讀審查員把關硬體安全
paseo run --title "Safety-Audit: PulseSleeve" --provider claude --mode plan \
  "請依 prompts/roles/hardware-safety-reviewer.md 唯讀審查 feat/pulse-sleeve 分支的程式碼，確認無任何 ESP32-C3 非法腳位、Strapping Pin 開機風險、阻塞 delay() 或鋰電池過流問題。"
```

---

## 案例二：雙人／群舞生理共鳴與導電織品觸碰 —《心跳共振 DuoSync》

### 1. 表演情境與創作意圖
兩位舞者胸前配戴「心臟光核胸章」，手掌縫有**銀纖維導電布（Conductive Fabric）**：
- **獨處期**：各自胸章依據自身 `MAX30102` 即時心率（BPM）呈現獨立的呼吸閃爍節奏。
- **靠近與接觸期**：當兩位舞者在舞台中央雙掌交疊（導電布接觸導通）時，透過 **ESP-NOW**（不需透過劇場 Wi-Fi 路由器、點對點延遲 `< 5ms`）瞬間鎖定相位，兩人的胸章轉為同步共鳴的雙色脈衝光波！

### 2. ESP32-C3 關鍵硬體陷阱與解法（導電織品觸控）
> **⚠️ 極重要硬體差異**：許多網路教學會教學生在 ESP32 上用一行 `touchRead(T0)` 接導電線做觸控；但 **ESP32-C3 晶片內部完全沒有硬體電容觸控電路**！
> **正確穿戴解法**：
> 1. **雙人接觸導通（分壓 ADC 法）**：舞者 A 掌心導電布接微弱安全限流輸出/高電位（串接 `100kΩ` 保護電阻），舞者 B 掌心導電布接 `GPIO1`（ADC1）與 `1MΩ` 下拉電阻（或單人雙指導電布形成閉合分壓迴路）。
> 2. **單人隔布觸摸**：外接一枚指甲大小的 `TTP223` 電容觸控模組（數位輸出接 `GPIO4`），穩定度遠勝裸線且完全相容 ESP32-C3！

### 3. 多 Agents 協作流程：雙 Worktree + 封包對齊委員會（Committee）

板對板 `ESP-NOW` 最常發生的 Bug 是「發射端與接收端分開寫，結果 `struct` 欄位型別或 Byte Padding 對不齊導致解出亂碼，或生理感測器手指滑脫讀到 `BPM = 0` 時燈效暴走」。

1. **Lead Orchestrator** 先定義唯一的共用標頭檔契約 `duo_protocol.h`（強制使用 `typedef struct __attribute__((packed))` 並包含 `protocolVersion`、`dancerId`、`bpm`、`isTouching`、`seq`）。
2. **Coder A（Worktree `feat/dancer-a`）** 與 **Coder B（Worktree `feat/dancer-b`）** 平行實作主領舞與共鳴端狀態機，並內建**「生理訊號平滑緩衝（當 MAX30102 因劇烈跳舞短暫失鎖時，平滑維持最後有效 BPM 65~150 區間，絕不瞬間歸零熄燈）」**。
3. **Paseo 雙模型唯讀委員會（Committee）** 同時比對兩個分支的 `duo_protocol.h`、MAC 廣播退避機制與失鎖保護。

---

## 案例三：劇場全場域上位機連動（TouchDesigner / Max/MSP）與縫死服裝無線維護 —《舞台指揮家 StageLink》

### 1. 表演情境與劇場真實挑戰
群舞演出（4～8 位舞者），每位舞者的 ESP32-C3 穿戴模組需即時將身體動態回傳給音控桌旁的**上位機（TouchDesigner / Max/MSP / Web 導演台）**驅動巨型背投影與空間聲場，同時接收導演台發送的段落切換 Cue（`CUE_BLACKOUT`、`CUE_BREATHE`、`CUE_FINALE`）。

**劇場現場兩大生死關卡：**
1. **服裝已縫合無法插 USB**：彩排時導演喊「第三段燈太亮搶到投影，把呼吸曲線調慢一倍！」—— 韌體更新必須 100% 透過隔離網段 **OTA（Over-The-Air）** 完成；一旦 AI 改程式碼時不小心弄丟 `ArduinoOTA.handle()`，技術人員就得在後台拆衣服！
2. **開演後 300 支觀眾手機進場干擾 2.4GHz Wi-Fi**：Wi-Fi 一旦掉封包或斷線，舞者身上的燈**絕對不能停格卡死**，必須在 `3000ms` 內無縫切換為「本地 IMU 自主互動模式（`LOCAL_AUTONOMOUS`）」，且觀眾看不出破綻！

### 2. 四代理全編排架構（搭配本專案內建模擬器即可直接演練！）

```mermaid
sequenceDiagram
    participant C3 as 舞者 ESP32-C3 韌體 (Firmware-Coder)
    participant Bridge as 上位機 Stage Bridge (Stage-Host-Coder)
    participant TD as TouchDesigner / Max/MSP / 導演網頁台
    participant Ops as 演出前巡檢代理 (Stage-Ops)

    Ops->>Bridge: 開演前 5 分鐘執行 Pre-Show Go/No-Go Check
    Bridge-->>Ops: 檢查全體舞者 batteryMv >= 3600mV、RSSI >= -75dBm、OTA 版本一致
    loop 演出中每 50ms 遙測串流 (Non-blocking)
        C3->>Bridge: JSON/UDP 封包 { dancerId, impactG, flexNorm, bpm, batteryMv, rssi, mode }
        Bridge->>TD: 轉發標準化 OSC / WebSocket 訊號觸發舞台投影與音響
    end
    TD->>Bridge: 導演切換段落 Cue (例如 CUE_STORM)
    Bridge->>C3: 下發燈效與觸覺震動 Cue
    Note over C3: 萬一 Wi-Fi 中斷 > 3 秒：<br/>自動降級 MODE_LOCAL_AUTONOMOUS<br/>由本地 MPU6050 繼續驅動流暢光影！
```

### 3. 演出前 5 分鐘：`Stage-Ops` 自動化巡檢清單（Pre-Show Gate）
在 Paseo 中可配置專屬的 `Stage-Ops` 代理或排程腳本，開演前自動檢查：
- **電力安全門檻**：單節鋰電池 `batteryMv < 3600mV` 亮黃燈提醒換電池；`< 3450mV` 亮紅燈禁止上場（防 NeoPixel 壓降重啟）。
- **無線訊號品質**：舞者站上舞台四個角落走位時，確認 `RSSI > -75 dBm`。
- **緊急暗場測試（Panic Blackout）**：驗證導演台按下 `BLACKOUT` 時，全體舞者裝置於 `< 100ms` 內同步熄燈且馬達歸零。

---

## 給「無程式基礎藝術／設計背景學生」的 Vibe Coding 多 Agent 提問公式

帶領跨領域學生使用 Paseo 或多 Agents 時，教他們不要只說「幫我寫一個穿戴燈效」，而是套用 **【穿戴四要素 Prompt 公式】**：

1. **【身體部位與感測意圖】**：「裝置縫在舞者右手腕與手肘，用 `ESP32-C3` 接 `MPU6050` 與 `Flex Sensor`...」
2. **【光／觸覺美學映射】**：「平時慢速深呼吸琥珀光；只有急停甩手超過門檻時才爆發青白色閃光並震動 120ms...」
3. **【硬體與電力邊界】**：「請遵守 `wearable-esp32c3/ESP32C3_HARDWARE_RULES.md`，亮度不超過 72，嚴禁用 `delay()`...」
4. **【舞台退路與請誰審查】**：「連不上 Wi-Fi 時要能自己靠感測器運作並保留 OTA；寫完後請派一位**唯讀硬體安全審查 Agent** 幫我檢查腳位和電流！」
