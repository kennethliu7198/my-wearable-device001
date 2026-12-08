---
marp: true
theme: default
paginate: true
size: 16:9
header: "進階 Vibe Coding：從語言模型演進到多 Agents 軟硬體整合"
footer: "穿戴裝置表演 Wearable Device Performance｜國立臺北藝術大學 新媒體藝術系｜劉士達"
style: |
  section {
    background: #1a1a2e;
    color: #ffffff;
    font-family: "Source Han Sans TC", "Microsoft JhengHei", sans-serif;
    font-size: 24px;
    padding: 56px;
  }
  h1 { color: #e94560; font-size: 40px; }
  h2 { color: #e94560; font-size: 31px; border-bottom: 2px solid #0f3460; padding-bottom: 8px; }
  h3 { color: #4ecca3; font-size: 25px; }
  strong { color: #ffd460; }
  code { background: #16213e; color: #4ecca3; font-size: 19px; padding: 2px 6px; border-radius: 4px; }
  pre { background: #16213e; border-left: 4px solid #e94560; font-size: 17px; padding: 14px; }
  table { font-size: 19px; width: 100%; }
  th { background: #0f3460; color: #ffffff; }
  td { background: #16213e; }
  blockquote { border-left: 5px solid #4ecca3; color: #cccccc; font-style: italic; }
  a { color: #4ecca3; }
---

<!-- slide_id: AVC_S001 | content_type: title | duration: 1min -->

# 進階 Vibe Coding 與多 Agents 開發
## 從生成式 AI、RNN/LSTM、Transformer 到 Agents 四大元素

**把 AI 從「寫程式盲盒」升級為「軟硬體整合劇組」的底層原理與工程心法**
授課教師：劉士達｜穿戴裝置表演 × Paseo 多代理實戰

---

<!-- slide_id: AVC_S002 | content_type: comparison | duration: 2min -->

## 為什麼要學「進階 Vibe Coding」？

| 比較維度 | 初階 Vibe Coding（抽盲盒模式） | 進階 Vibe Coding（總導演模式） |
| :--- | :--- | :--- |
| **提問方式** | 「幫我寫一個穿戴心率燈效程式」 | 先鎖定 **腳位契約、狀態機與通訊格式** |
| **遇到報錯** | 整段錯誤貼回去重抽，越改壞越多 | 理解 **注意力極限**，開獨立子代理查根因 |
| **硬體接軌** | 人工肉眼看 Serial，AI 瞎猜哪裡壞 | 賦予 **Agent 工具**，直接讀序列埠抓接線錯誤 |
| **複雜上限** | 超過 150 行或跨軟硬體就開始失憶 | **1 主控 Agent 指揮 3 專職 Agents** 協同聯調 |

> 懂底層模型怎麼「記憶」與「注意」，你才知道怎麼指揮它不犯錯。

---

<!-- slide_id: AVC_S003 | content_type: diagram | duration: 2min -->

## 今日知識全景圖：七個關鍵技術演進

```text
 [生成式 AI] ──► [NLP 自然語言處理] (把人類文字與 C++ 程式碼變成向量序列)
                       │
      ┌────────────────┴────────────────┐
      ▼ (早期序列記憶：逐字接力傳話)       ▼ (2017 平行注意力革命)
 [RNN 循環網路] ──► [LSTM 長短期記憶]   [Transformer 自注意力架構]
 (短記憶易遺忘)     (三道閘門仍難平行)          │
                                               ▼ (百億參數規模化湧現)
 [Paseo 1控3 軟硬體戰隊] ◄── [AI Agents 四大元素] ◄── [LLM 大型語言模型]
                            (大腦 + 規劃 + 記憶 + 工具)
```

- 前半段解開 **「AI 的大腦怎麼讀懂並寫出程式碼」**
- 後半段解開 **「如何幫大腦裝上記憶、規劃與手腳變成 Agents」**

---

<!-- slide_id: AVC_S004 | content_type: section | duration: 30sec -->

# PART 1
## 從生成式 AI、NLP 到早期序列記憶（RNN 與 LSTM）

---

<!-- slide_id: AVC_S005 | content_type: comparison | duration: 2min -->

## 判別式 AI vs 生成式 AI（Generative AI）

| 類型 | 核心任務 | 穿戴裝置表演實例 |
| :--- | :--- | :--- |
| **判別式 AI**<br>(Discriminative) | 學習**分類邊界**：判斷輸入屬於哪一類 | 讀取 `MPU6050` 波形，判斷舞者現在是「靜止」、「揮手」還是「跌倒」 |
| **生成式 AI**<br>(Generative) | 學習**資料分佈**：依機率逐步創造全新內容 | 根據你的舞台意圖，生成全新的 `.ino` 韌體、燈光漸變演算法或 `Max/MSP` 腳本 |

- **Vibe Coding 的本質**：不是去資料庫「搜尋現成範本」，而是讓生成式模型根據你的條件限制，**即時推導並合成**出符合專案規格的結構化序列。

---

<!-- slide_id: AVC_S006 | content_type: concept | duration: 2min -->

## NLP（自然語言處理）：文字與程式碼都是「序列」

電腦看不懂中文字，也看不懂 `analogRead(0)`，NLP 靠兩步轉譯：

- **Tokenization（符記化／斷詞）**：將句子與程式碼切分為最小語意積木（Token），例如 `analog`、`Read`、`(`、`0`、`)`
- **Embedding（詞嵌入向量）**：將每個 Token 映射到高維度數學座標空間，語意相近的概念距離越近
- **關鍵洞察**：對 AI 而言，**人類的自然語言（繁體中文需求）與程式語言（Arduino C++ / JSON）處在同一個語意空間**
- 因此我們才能用「白話文舞台劇本」直接翻譯成「微控制器狀態機」！

---

<!-- slide_id: AVC_S007 | content_type: diagram | duration: 2min -->

## RNN（循環神經網路）：最早擁有「時間記憶」的模型

語言和感測器波形都有**先後順序**，Elman (1990) 提出以隱藏狀態傳遞記憶：

```text
  輸入序列：   "#define" ──► "LED_PIN" ──►   "2"   ──► ... ──► "pinMode(LED_PIN, ...)"
                 │              │            │                        │
                 ▼              ▼            ▼                        ▼
  隱藏記憶：   [ h1 ] ──────► [ h2 ] ─────► [ h3 ] ──► ... ────────► [ ht ]
              (像傳話遊戲一樣，把上一步的記憶濃縮交給下一步)
```

- **核心機制**：當前狀態 $h_t$ 同時取決於「剛讀到的字 $x_t$」與「上一刻記憶 $h_{t-1}$」
- **穿戴類比**：就像我們做 `MPU6050` 指數移動平均濾波（`smooth = 0.7 * prev + 0.3 * now`），靠單一變數濃縮過去歷史。

---

<!-- slide_id: AVC_S008 | content_type: concept | duration: 2min -->

## RNN 的致命瓶頸：長距離遺忘（梯度消失）

想像舞台上 50 個人玩「咬耳朵傳話遊戲」：

- **梯度消失（Vanishing Gradient）**：隨著序列拉長，早期資訊在反覆相乘壓縮後趨近於零，模型**只記得最後幾句話**
- **寫程式時的災難**：
  - 你在第 3 行宣告了 `ESP32-C3` 腳位 `#define FLEX_PIN 0`
  - 當模型寫到第 120 行 `loop()` 時，開頭的記憶早已模糊，直接亂寫變數名稱或漏掉括號！
- 結論：純 RNN 無法勝任跨段落、跨檔案的軟體與韌體開發。

---

<!-- slide_id: AVC_S009 | content_type: diagram | duration: 3min -->

## LSTM（長短期記憶網路）：用「三道閘門」管理記憶

Hochreiter & Schmidhuber (1997) 為了解決遺忘，設計了一條**「記憶高速傳送帶（Cell State）」**與三道智慧閥門：

```text
  長期記憶傳送帶 C(t-1) ═════[× 遺忘門]═════[+ 輸入門]═════════► C(t)
                                ▲              ▲                 │
  短期隱藏狀態   h(t-1) ────────┴──────────────┴───[× 輸出門]────┴──► h(t)
```

- **遺忘門（Forget Gate）**：決定丟掉哪些過時資訊（例如上一個已結束的迴圈暫存變數）
- **輸入門（Input Gate）**：決定哪些關鍵宣告必須寫入長期傳送帶（如全域 `GROUP_ID`）
- **輸出門（Output Gate）**：決定當下這一行程式碼需要提取哪些記憶來輸出

---

<!-- slide_id: AVC_S010 | content_type: comparison | duration: 2min -->

## 為什麼有了 LSTM，還是生不出今天的 Vibe Coding？

即使 LSTM 改善了記憶長度，仍卡在兩個物理極限：

- **循序排隊瓶頸（Sequential Bottleneck）**：要算第 500 個字，**必須等第 1 到 499 個字依序算完**，完全無法發揮現代 GPU 數千核心的「平行運算」威力！
- **單一記憶瓶頸**：不管文章或專案多長，都得硬塞進固定大小的向量傳送帶，超過數百個 Token 仍會失真
- **時代轉折點**：2017 年以前，AI 只能做短句翻譯或單行自動補全（Autocomplete），無法理解整份硬體規格書。

---

<!-- slide_id: AVC_S011 | content_type: section | duration: 30sec -->

# PART 2
## Transformer 革命與 LLM 大型語言模型

---

<!-- slide_id: AVC_S012 | content_type: diagram | duration: 3min -->

## Transformer（2017）：拋棄排隊傳話，開啟「全域自注意力」

Vaswani 等人發表經典論文 **"Attention Is All You Need"**，徹底拿掉 RNN 迴圈：

```text
  傳統 RNN/LSTM (逐字排隊)：  Token1 ─► Token2 ─► Token3 ─► Token4 (慢、遠處失憶)

  Transformer (全域直連)：    Token1    Token2    Token3    Token4
                                └─────────┼─────────┴─────────┘
                            (所有字一瞬間同時看見彼此，任意距離皆為「一步直達」！)
```

- **平行運算解放**：整篇數萬字的程式碼與規格書可同時餵進 GPU 平行訓練
- **零距離衰減**：第 2,000 行的 `esp_now_send()` 與第 15 行的 `typedef struct DuetPacket` 連線距離只有 **1 步**！

---

<!-- slide_id: AVC_S013 | content_type: concept | duration: 3min -->

## Self-Attention（自注意力機制）：Q・K・V 直覺理解

Transformer 寫每一行程式時，都在做高速「關鍵字檢索配對」：

- **Query（當下問題）**：正在寫 `analogRead(...)`，詢問「我該讀哪根類比腳位？配什麼電阻？」
- **Key（檔案各處標籤）**：掃描上下文所有段落的索引標籤（`ESP32C3_HARDWARE_RULES`、`GPIO0`、`10KΩ`）
- **Value（實際提取內容）**：對高相關段落賦予高注意力權重，精準取出 `BREATH_FSR_PIN (GPIO0)`
- **Multi-Head Attention（多頭注意力）**：像多雙眼睛同時看——一組盯「C++ 語法括號」、一組盯「硬體腳位合法性」、一組盯「OSC 欄位對齊」！

---

<!-- slide_id: AVC_S014 | content_type: comparison | duration: 2min -->

## 序列模型三代演進總整理

| 模型世代 | 記憶傳遞方式 | GPU 平行訓練 | 長距離跨檔理解 | 在程式輔助上的表現 |
| :--- | :--- | :---: | :---: | :--- |
| **RNN** (1990) | 單一隱藏狀態接力 | ❌ 不可平行 | 極短（數十詞即忘） | 僅能預測下一個語法符號 |
| **LSTM** (1997) | 傳送帶 + 三道閘門 | ❌ 不可平行 | 中等（數百詞內） | 早期 IDE 單行程式碼補全 |
| **Transformer** (2017) | **Self-Attention 全域直連** | ✅ **高度平行** | **極長（數十萬詞）** | **現代 LLM 與 Vibe Coding 基石** |

---

<!-- slide_id: AVC_S015 | content_type: concept | duration: 2min -->

## LLM（大型語言模型）：規模化帶來的「湧現能力」

當 Transformer 擴展至百億／千億參數，並讀遍全球開源程式碼與技術文獻（Brown et al., 2020）：

- **第一階段：預訓練（Pre-training）** — 透過預測下一個 Token（Next-Token Prediction），內化程式邏輯、物理常識與多國語言
- **第二階段：對齊微調（Instruction Tuning & RLHF）** — 學會聽懂人類指令、分步驟推理與遵守安全規範
- **關鍵湧現能力：In-Context Learning（上下文學習）** — 不需重新訓練模型權重，只要在 Prompt 放進 `ESP32C3_HARDWARE_RULES.md`，它就能現場學會新板子的規矩！

---

<!-- slide_id: AVC_S016 | content_type: concept | duration: 3min -->

## 懂 Transformer 才懂 Vibe Coding 的兩大陷阱！

為什麼你跟同一個 AI 聊越久，它反而越寫越爛、開始鬼打牆？

1. **陷阱一：機率猜測導致「腳位幻覺（Hallucination）」**
   - 網路訓練資料中「舊版 ESP32」數量遠多於「ESP32-C3」；若你沒給腳位表，模型依最高機率猜 `GPIO34` 與 `touchRead()`，結果現場編譯全錯！
2. **陷阱二：長對話造成「注意力稀釋（Context Pollution）」**
   - Self-Attention 必須把總和為 100% 的注意力分給視窗內所有文字；當對話塞滿十幾次失敗報錯與廢話，**真正重要的硬體規範權重就被稀釋掉了**！
- **進階解法**：不要在單一超長對話硬撐，升級為 **「多 Agents 職責隔離架構」**！

---

<!-- slide_id: AVC_S017 | content_type: section | duration: 30sec -->

# PART 3
## 從「只會聊天的 LLM」到「會動手解決問題的 AI Agent」
### Agents 開發的四大核心元素

---

<!-- slide_id: AVC_S018 | content_type: architecture | duration: 3min -->

## LLM vs AI Agent：替大腦裝上「規劃、記憶與手腳」

單純的 LLM 被關在文字框裡；**AI Agent（自主代理）** 則是能感知環境並採取行動的閉環系統（Weng, 2023）：

```text
                       ┌────────────────────────────┐
                       │  ② Planning (規劃與自我反思) │
                       └─────────────▲──────────────┘
                                     │
  ┌────────────────────┐    ┌────────▼─────────┐    ┌────────────────────────┐
  │ ③ Memory (記憶系統) │◄──►│ ① Brain / Profile │───►│ ④ Tool Use & Action    │
  │ • 短期對話視窗      │    │   LLM 核心與角色  │    │ • 讀寫檔案 / 跑測試     │
  │ • 長期契約檔案/知識 │    └────────▲─────────┘    │ • 掃描 USB 實體硬體序列埠│
  └────────────────────┘             │              └───────────┬────────────┘
                                     └────── 觀察真實環境回饋 ◄───┘
```

---

<!-- slide_id: AVC_S019 | content_type: concept | duration: 2min -->

## 元素一：核心大腦與角色契約（Brain & Role Profile）

同一個 LLM 大腦，賦予明確的**角色邊界（Persona & Constraints）**，注意力就會高度聚焦：

- **明確定義「你是誰」與「你絕對不能做什麼」**：
  - 例：**唯讀硬體安全審查員（Read-Only Reviewer）** → 鎖定 `plan` 唯讀模式，嚴禁自己偷改檔案，專心挑出 `delay()`、鋰電池過流與開機陷阱腳位
- **跨模型異質優勢（Paseo 多供應商混編）**：
  - 讓擅長快速寫扣的模型當 **Coder**，換另一個推理嚴謹的模型家族當 **Reviewer**，消除同模型「自己審自己」的確認偏誤！

---

<!-- slide_id: AVC_S020 | content_type: concept | duration: 2min -->

## 元素二：規劃與自我反思（Planning & Reflection）

初階用法是「一步到位寫完」；Agent 開發則採用 **ReAct 迴圈（Reason + Act，Yao et al., 2022）**：

- **任務拆解（Task Decomposition）**：
  - 面對「雙人 ESP-NOW 心率距離共演」，主控 Agent 先拆成：① 確認 5V 超音波分壓接線 → ② 雙板封包 `struct` 對齊 → ③ 電腦 OSC 橋接驗證
- **觀察與反思（Observation & Self-Reflection）**：
  - 執行測試失敗時，先輸出根因推理（Thought），再採取最小修改行動（Action），並重新觀察真實輸出（Observation），直到驗收通過。

---

<!-- slide_id: AVC_S021 | content_type: comparison | duration: 2min -->

## 元素三：記憶系統（短期上下文 vs 長期外部記憶）

進階 Vibe Coding 最核心的記憶管理技術，就是**「把重要規矩從短期聊天搬進長期檔案」**：

| 記憶層級 | 對應載體 | 特性與風險 | 我們的專案實務作法 |
| :--- | :--- | :--- | :--- |
| **短期記憶**<br>(Short-Term) | 當前對話視窗<br>(Context Window) | 容量有限、聊久會注意力稀釋、關掉即失 | 每個子任務開**全新獨立 Subagent**，做完只回傳 10 行精簡結論！ |
| **長期／外部記憶**<br>(Long-Term) | 專案規範檔、契約與知識庫 | **永久保存、跨 Agent 共享、100% 精準** | 將腳位與電阻配對寫入 `AGENTS.md` 與 `KIT_115_1_COMPONENT_WIRING_ATLAS.md` |

---

<!-- slide_id: AVC_S022 | content_type: diagram | duration: 3min -->

## 元素四：工具使用與實體硬體接軌（Tool Use & Grounding）

沒有工具的 AI 只能「隔空猜你的板子為什麼不亮」；透過 **CLI 與 MCP（Model Context Protocol）**，Agent 真正摸得到硬體：

```text
  [Agent 大腦] ──呼叫工具──► node hw-bridge/hw_doctor.js --probe
                                      │ (開啟真實 /dev/ttyACM0 或 COM Port 115200)
                                      ▼
                            [桌上的 ESP32-C3 SuperMini]
                            回傳: {"imuOk":false, "irRaw":9800, "breathAdc":4018}
```

- **從幻覺走向實證（Grounding）**：Agent 親眼看到 `imuOk: false` 與 `breathAdc: 4018`，直接精準告訴學生：**「你的 MPU6050 SDA/SCL 插反了，而且呼吸胸帶魔鬼氈綁太緊已飽和！」**

---

<!-- slide_id: AVC_S023 | content_type: code | duration: 2min -->

## 四大元素合體實例：穿戴生理診斷 Agent 運作切片

```text
[① Role Profile] 你是硬體接線診斷師，唯讀不改碼，專責檢查 115-1 材料包接線。
[③ Long Memory ] 載入 KIT_115_1_COMPONENT_WIRING_ATLAS.md (FSR 必配 10KΩ、C3 無 touchRead)。
[② Planning    ] 計畫：先掃描 USB Port -> 抓取 2 秒生理訊號 -> 比對飽和與漏光門檻。
[④ Tool Action ] 執行: node hw-bridge/hw_doctor.js --diagnose-fault
   ↳ 觀察回饋  : irRaw=12000 (<50000 漏光!), emgRaw=4095 (參考電極未貼骨頭飽和!)
[② Reflection  ] 結論：非韌體 Bug！輸出實體麵包板與電極貼位修正清單給主控 Agent。
```

- 四大元素缺一不可：少掉 **Memory** 會瞎猜腳位，少掉 **Tool** 看不到真實電壓，少掉 **Profile** 會亂改無關程式碼。

---

<!-- slide_id: AVC_S024 | content_type: section | duration: 30sec -->

# PART 4
## 進階 Vibe Coding 終極實戰：用 Paseo 建構「1 控 3」軟硬體戰隊

---

<!-- slide_id: AVC_S025 | content_type: architecture | duration: 3min -->

## 建構「1 個主控 Agent 控制 3 個專職 Agents」解決跨界問題

把四大元素放大為團隊協作，徹底解決「硬體、韌體、舞台軟體對不起來」的痛點：

```text
                 👑 主控 Agent：軟硬體整合總指揮 (Lead Integrator)
                 [鎖定唯一腳位表 + 一行 JSON / ESP-NOW 封包契約]
                    /                   |                    \
                   ▼                    ▼                     ▼
     🔌 Agent 1：硬體診斷師    ⚡ Agent 2：C3 韌體工程師    🎭 Agent 3：舞台橋接師
     • 跑 hw_doctor 查接線     • millis() 零阻塞狀態機     • serial_osc_bridge.js
     • 查共地與四種電阻配對    • 生理濾波 + 免抄 MAC 對傳  • 轉發 OSC :7000 接 Max/TD
```

- **關鍵紀律**：Agent 2（寫 `.ino`）與 Agent 3（寫電腦橋接）**必須同時聽命於主控 Agent 核定的同一份 JSON 契約**，欄位一次對齊零誤差！

---

<!-- slide_id: AVC_S026 | content_type: concept | duration: 2min -->

## 帶回期末專題的「進階 Vibe Coding 五大黃金心法」

1. **契約先行（Contract First）**：先寫好腳位表與一行 JSON 格式存成檔案（長期記憶），再叫 AI 寫程式
2. **狀態機取代 `delay()`（State Machine）**：用明確狀態（如 `CALIB_RELAX` → `PERFORM` → `COASTING`）描述舞台互動，絕不卡死迴圈
3. **上下文隔離（Context Isolation）**：新任務或唯讀審查就用 Paseo 開新 Agent / Worktree，保持注意力純淨
4. **給 AI 真實感官（Tool Grounding）**：用 `hw_doctor.js` 與計分板讓 AI 看見真實硬體數據，拒絕隔空盲猜
5. **溫柔的舞台退路（Aesthetic Fail-Safe）**：感測器脫落或斷線時，自動平滑降級為預設呼吸節奏，舞台永不黑屏！

---

<!-- slide_id: AVC_S027 | content_type: exercise | duration: 2min -->

## 課堂實作任務：啟動你的「1 控 3」穿戴表演戰隊！

```bash
# 1. 掃描桌上的 ESP32-C3 SuperMini 並啟動雙向 OSC 舞台橋接台 (:3200 & OSC :7000)
npm run hw:scan
npm run bridge

# 2. 一鍵啟動「1 個主控 Agent 控制 3 個子 Agents」會診生理感測與接線問題！
bash scripts/run-1-controls-3.sh mcp bio
```

- **分組挑戰**：從《六道 ESP-NOW 雙人多合一題庫》挑選一題，貼上該題的 **1 控 3 任務卡**，完成雙板連線與 **Max/MSP・Processing・TouchDesigner** 舞台連動！

---

<!-- slide_id: AVC_S028 | content_type: reference | duration: 1min -->

## 經典學術文獻與延伸閱讀（References）

- **RNN**：Elman, J. L. (1990). *Finding structure in time*. Cognitive Science, 14(2), 179–211.
- **LSTM**：Hochreiter, S., & Schmidhuber, J. (1997). *Long short-term memory*. Neural Computation, 9(8), 1735–1780.
- **Transformer**：Vaswani, A., et al. (2017). *Attention is all you need*. Advances in Neural Information Processing Systems (NeurIPS), 30.
- **LLM & In-Context Learning**：Brown, T., et al. (2020). *Language models are few-shot learners*. NeurIPS, 33, 1877–1901.
- **ReAct Agent**：Yao, S., et al. (2023). *ReAct: Synergizing reasoning and acting in language models*. International Conference on Learning Representations (ICLR).
- **Agent 四大架構綜述**：Weng, L. (2023). *LLM Powered Autonomous Agents*. Lil'Log (https://lilianweng.github.io/posts/2023-06-23-agent/).
