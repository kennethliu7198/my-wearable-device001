# Paseo × 多 Agents 兩小時實戰工作坊：從「軟硬體整合（1 控 3 戰隊）」到跨模型編排

> **🚀 第一次進來的學生／助教請先看這裡**：**[10 分鐘學生起手式指南 (STUDENT_START_HERE.md)](./STUDENT_START_HERE.md)**（教你用 `paseo clone` 一行開新 Workspace、跑 `bash scripts/setup-workshop.sh` 健檢，以及貼上開機咒語啟動「1 控 3」多 Agents！）

> **雙主軸教學設計（皆可在 2 小時內完整實作、零外部 `npm install` 依賴！）**
> - **🎯 主軸 A（軟硬體整合 × 穿戴表演與生理探測篇 — 對齊 115-1 材料包與課綱！）**：直接回答**「桌上的 ESP32-C3 SuperMini、姿態／三大生理感測器（MAX30102 心率、KIT0012 EMG 肌電、FSR 呼吸帶與導電膠布膚電）跟燈條要怎麼接在電腦軟體（Max/MSP · PureData · Processing · TouchDesigner）上？」**，並親手建構 **「1 個主控 Agent 控制 3 個專職 Agents」** 一起解決現場穿戴接線、運動偽影與軟硬體聯調問題！
>   👉 立即開啟教案：**[2 小時軟硬體整合主軸教案](./curriculum/HARDWARE_SOFTWARE_2HR_WORKSHOP.md)** ｜ **[ESP-NOW 雙人多合一實作課 (Module 6)](./curriculum/06-espnow-duet-multi-component-lab.md)** ｜ **[六道 ESP-NOW 多合一雙人題庫](./wearable-esp32c3/ESPNOW_DUET_CHALLENGES.md)** ｜ **[三大生理探測案例集](./wearable-esp32c3/BIOSENSOR_CASES_115_1.md)** ｜ **[115-1 全材料包 17 元件接線總表](./wearable-esp32c3/KIT_115_1_COMPONENT_WIRING_ATLAS.md)**
> - **📽️ 課堂理論與架構簡報（28 頁完整投影片 + 講者備忘稿）**：從生成式 AI、NLP、RNN、LSTM、Transformer、LLM 一路講到 **AI Agents 開發四大元素** 與 **Paseo 1 控 3 軟硬體整合心法**！
>   👉 直接下載簡報：**[PowerPoint (.pptx 含備忘稿)](./slides/advanced-vibe-coding-to-agents.pptx)** ｜ **[Marp 投影片源檔 (.md)](./slides/advanced-vibe-coding-to-agents.md)** ｜ **[28 頁講者提示卡](./slides/speaker_notes.md)**
> - **💻 主軸 B（純軟體對照基礎篇）**：在不帶任何硬體的環境下，以輕量看板沙盒對照「標準原生 Subagent / 手動 Git Worktree」與「Paseo CLI / MCP 跨模型編排」。
>   👉 開啟基礎課綱：**[curriculum/00-prep-and-quickstart.md](./curriculum/00-prep-and-quickstart.md)**

---

## 焦點架構：如何建構「1 個主控 Agent 控制 3 個 Agents」打通軟硬體？

```mermaid
flowchart TB
    Creator["創作者 / 學生\n（桌上有 ESP32-C3 + MPU6050 + 彎曲感測 + WS2812B 燈條）"] --> Lead["👑 主控 Agent：軟硬體整合總指揮\n(prompts/1-controls-3/00-commander-lead.md)"]
    Lead -->|"1. 掃描 USB Port 與診斷分壓/共地/I2C"| A1["🔌 Agent 1：硬體接線診斷師\n執行 hw_doctor.js 抓出實體插錯哪條線"]
    Lead -->|"2. 鎖定腳位與一行 JSON 契約"| A2["⚡ Agent 2：ESP32-C3 韌體師\n非阻塞感測濾波 + Serial/UDP 雙向收發"]
    Lead -->|"3. 同步對齊接收端與反向控燈"| A3["🎭 Agent 3：舞台軟體橋接師\nserial_osc_bridge.js 轉發 TouchDesigner OSC :7000"]
```

### 軟硬體整合 30 秒快速體驗指令
```bash
# 1. 掃描電腦目前已插上的實體 ESP32-C3 USB 連接埠 (Windows COMx / macOS cu.usbmodem / Linux ttyACM)
npm run hw:scan

# 2. 啟動「USB Serial + Wi-Fi UDP(:9000) ↔ TouchDesigner OSC(:7000) + 網頁雙向控燈台(:3200)」三合一橋接器
npm run bridge

# 3. 一鍵啟動「1 個主控 Agent 控制 3 個子 Agents」聯合排解軟硬體接線與通訊故障！
bash scripts/run-1-controls-3.sh mcp   # (或用 cli 模式逐步觀察 1 控 3 調度過程)
```

---

## 為什麼要用「對照式教學法」？

直接學多 Agent 編排工具時，最常見的問題是「不知道為什麼不開三個終端機就好」。本課程先讓學員用**標準原生方式**跑過一次多 Agent 協作，親身撞上四大瓶頸，再逐步引入 **Paseo CLI** 與 **Paseo MCP**：

| 維度 | 標準 AI Coding 多 Agents（原生 Subagent + 手動 Worktree） | Paseo 多 Agent 編排平台（Daemon + CLI + MCP） |
| :--- | :--- | :--- |
| **模型與供應商** | 受限於單一工具自身模型（單一盲點，自己寫自己審） | **跨供應商混編**（例如 Antigravity 指揮、Codex 寫扣、Claude 唯讀資安審查） |
| **工作區隔離** | 需手動 `git worktree add`、手動初始化與手動清除 | `paseo run --new-workspace worktree` 一鍵隔離，並自動執行 `paseo.json` setup |
| **開發伺服器衝突** | 多個 Worktree 同時啟動易撞 `EADDRINUSE` 連接埠衝突 | `paseo.json` 託管 `service` 腳本，統一管理生命週期、健康檢查與獨立終端 |
| **上下文交接** | **人腦剪貼簿瓶頸**：開發者在不同終端機間手動複製貼上 | 透過 `paseo send` 或 MCP `create_agent` / `send_agent_prompt` 結構化自動交接 |
| **背景與遠端監控** | 關掉終端機或斷線即中斷，難以跨裝置追蹤 | 本地/伺服器 Daemon 常駐，支援 CLI、Desktop、Web 與手機端即時監控與權限審批 |

---

## 雙軌架構全景圖

```mermaid
flowchart TB
    subgraph TrackA["階段一：標準多 Agents（Module 1 · 30 分鐘）"]
        DevA["開發者（人腦協調 / 複製貼上）"]
        DevA -->|"原生內建 Subagent"| SingleTool["單一 Agent 工具\n(同模型調查 + 修改)"]
        DevA -->|"手動 git worktree add"| WT1["終端機 1：手動跑 Agent A"]
        DevA -->|"手動 git worktree add"| WT2["終端機 2：手動跑 Agent B"]
    end

    subgraph TrackB["階段二 & 三：Paseo 跨模型編排（Module 2-3 · 65 分鐘）"]
        Human["開發者 / 架構師"] -->|"一句高階目標或 Paseo CLI"| Lead["前導指揮官 Agent\n(Orchestrator Profile)"]
        Lead -->|"MCP: create_workspace + create_agent"| Daemon["Paseo Daemon 控制平面\n(paseo.json 託管腳本 & Worktrees)"]
        Daemon -->|"Worktree 1"| Debugger["Debugger Agent\n(修復 ISSUE-01)"]
        Daemon -->|"Worktree 2"| Coder["Coder Agent\n(實作 ISSUE-02)"]
        Daemon -->|"Read-Only / Plan Mode"| Committee["跨模型唯讀審查委員會\n(審查 ISSUE-03 XSS 與邊界漏洞)"]
    end
```

---

## 120 分鐘課程時程表（可嚴格於 2 小時內操作完畢）

| 時間區段 | 單元名稱 | 實作重點與交付成果 | 教材連結 |
| :--- | :--- | :--- | :--- |
| **00:00 - 00:15** (15m) | **Module 0：環境檢查與沙盒計分板** | 啟動零依賴 PulseBoard、跑計分板 `npm run check`（初始 1/4 通過）、確認 `paseo provider ls` | [00-prep-and-quickstart.md](./curriculum/00-prep-and-quickstart.md) |
| **00:15 - 00:45** (30m) | **Module 1：標準多 Agents 協作實戰** | Lab 1A 原生 Subagent 唯讀調查 `ISSUE-01`；Lab 1B 手動 `git worktree` 雙終端機平行開發與痛點體驗 | [01-standard-multi-agents.md](./curriculum/01-standard-multi-agents.md) |
| **00:45 - 01:25** (40m) | **Module 2：Paseo CLI 平行派工與跨模型審查** | Lab 2A `paseo.json` 託管腳本；Lab 2B `paseo run` 背景雙開 Worktree、`paseo send` 即時糾偏、異質模型唯讀 Review | [02-paseo-cli-orchestration.md](./curriculum/02-paseo-cli-orchestration.md) |
| **01:25 - 01:50** (25m) | **Module 3：Paseo MCP 主帥自主編排與委員會** | 設定四大 Agent Profiles、由主帥 Agent 自動透過 MCP 拆解派工並組建雙模型唯讀審查攻克 `ISSUE-03` | [03-paseo-mcp-autonomous.md](./curriculum/03-paseo-mcp-autonomous.md) |
| **01:50 - 02:00** (10m) | **Module 4：合併驗收、排程巡檢與選型決策樹** | 分支合併、`npm run check` **4/4 全綠通關**、`paseo schedule` 自動巡檢延伸與架構選型總結 | [04-wrapup-and-patterns.md](./curriculum/04-wrapup-and-patterns.md) |
| **延伸專題** (45-60m) | **Module 5：穿戴裝置表演 ESP32-C3 × 多 Agents 實戰** | 三大舞台穿戴案例、ESP32-C3 腳位/電流/OTA 唯讀安全審查、雙軌搶修韌體與導演上位機模擬器 | [05-wearable-esp32c3-cases.md](./curriculum/05-wearable-esp32c3-cases.md) |

**輔助資源與穿戴專題案例庫：**
- [穿戴裝置表演 × ESP32-C3 多 Agents 應用案例集 (CASEBOOK.md)](./wearable-esp32c3/CASEBOOK.md)
- [ESP32-C3 穿戴硬體腳位與舞台安全契約 (ESP32C3_HARDWARE_RULES.md)](./wearable-esp32c3/ESP32C3_HARDWARE_RULES.md)
- [一頁式指令與架構速查表 (CHEATSHEET.md)](./curriculum/CHEATSHEET.md)
- [講師帶課與控場指南 (INSTRUCTOR_GUIDE.md)](./curriculum/INSTRUCTOR_GUIDE.md)
- [卡關救援參考解答 (SOLUTION_GUIDE.md)](./solutions/SOLUTION_GUIDE.md) ｜ [穿戴專題解答 (WEARABLE_SOLUTION_GUIDE.md)](./wearable-esp32c3/solutions/WEARABLE_SOLUTION_GUIDE.md)

---

## 30 秒快速啟動（零 `npm install`！）

### 1. 先決條件
- **Node.js `>= 18`**（使用純內建 `node:http` 與 `node:test`，不需安裝任何套件，離線亦可跑測試！）
- **Git `>= 2.30`**（支援 `git worktree`）
- **Paseo CLI**（若尚未安裝：`npm install -g @getpaseo/cli` 並執行 `paseo onboard`）
- 至少 **1～2 個已登入的 AI Coding Agent Provider**（如 Claude Code、Codex、GitHub Copilot、OpenCode 或 Antigravity）

### 2. 複製專案並啟動實戰計分板
```bash
git clone https://github.com/kenneth7198/paseo-multi-agent-workshop.git
cd paseo-multi-agent-workshop

# 1. 驗證基礎環境測試（應立即通過）
npm test

# 2. 查看實戰闖關計分板（初始狀態：基礎環境 PASS，三張實戰工單待解鎖！）
npm run check

# 3. 啟動 PulseBoard 網頁看板（預設 http://localhost:3000）
npm start
```

---

## 沙盒專案內建的三張實戰工單

學員將在 2 小時內指揮多 Agents 解鎖以下三個真實工程任務（詳見 `docs/issues/`）：

1. **[ISSUE-01：狀態篩選失靈與高優先級統計錯誤](./docs/issues/ISSUE-01-filter-and-stats.md)** *(Module 1 除錯實戰)*
   - 前後端對「已完成」狀態命名不一致（`completed` vs `done`），且統計卡片把已完成的任務也誤算進「待處理高優先級」。
2. **[ISSUE-02：新增關鍵字搜尋與標籤過濾功能](./docs/issues/ISSUE-02-search-and-tags.md)** *(Module 2 平行開發實戰)*
   - 擴充 `GET /api/tasks?q=<keyword>&tag=<tag>` 與前端即時搜尋/標籤篩選列。
3. **[ISSUE-03：API 輸入驗證缺失與前端 XSS 資安漏洞](./docs/issues/ISSUE-03-security-and-validation.md)** *(Module 2 審查 & Module 3 MCP 委員會修復實戰)*
   - `POST /api/tasks` 未擋空白/超長標題與非法優先級，且前端使用未跳脫的 `innerHTML` 渲染任務標題導致 DOM XSS。

---

## 穿戴裝置表演專題：ESP32-C3 × 感測器多 Agents 應用案例與舞台模擬沙盒

針對**數位表演藝術與穿戴互動設計**（`ESP32-C3` + `MPU6050` 六軸姿態 + `Flex` 彎曲 + `MAX30102` 生理訊號 + 導電織品 + `WS2812B` 燈帶 + 微型震動馬達 + 上位機 `TouchDesigner / Max/MSP` 連動），本專案額外設計完整的多 Agent 角色分工與零依賴虛擬舞台沙盒：

1. **三大舞台應用案例集（[wearable-esp32c3/CASEBOOK.md](./wearable-esp32c3/CASEBOOK.md)）**：
   - **案例一《脈動袖甲 PulseSleeve》**：單人舞者揮臂爆發光效 + 手肘彎曲色溫 + 暗場無聲觸覺節拍器（`Firmware-Coder` + `Hardware-Safety-Reviewer` + 排練數據調校代理）。
   - **案例二《心跳共振 DuoSync》**：雙人／群舞生理心率呼吸同步 + 導電布手掌接觸（避開 ESP32-C3 無 `touchRead()` 硬體陷阱）+ `ESP-NOW` 無路由器低延遲廣播（雙 Worktree + 封包對齊唯讀委員會）。
   - **案例三《舞台指揮家 StageLink》**：上位機 `UDP/OSC` 舞台投影連動 + **服裝縫死後的 OTA 無線更新保護** + **觀眾進場 Wi-Fi 斷線 3 秒自動降級本地自治模式（Show-Must-Go-On Fail-Safe）** + 開演前 5 分鐘低電量自動巡檢。
2. **沒有實體板子也能立刻演練的虛擬舞台與自動韌體審查器**：
   ```bash
   # 1. 掃描 ESP32-C3 韌體腳位幻覺、電池過流、delay() 阻塞與上位機巡檢狀態
   npm run check:wearable

   # 2. 啟動 StageLink 舞台導演上位機監控台 (預設 http://localhost:3100)
   npm run wearable:sim
   ```

---

## 專案目錄結構

```text
paseo-multi-agent-workshop/
├── AGENTS.md                  # 多 Agent 共享規範與角色契約
├── CLAUDE.md                  # Claude Code 自動載入入口
├── paseo.json                 # Paseo Worktree 初始化與託管腳本設定
├── curriculum/                # 00 ~ 04 完整兩小時課綱、速查表與講師指南
├── docs/issues/               # 三張標準化實戰工單 (ISSUE-01 ~ 03)
├── prompts/                   # 四大角色標準提示詞範本與 Paseo Profiles 設定參考
├── src/                       # PulseBoard 零依賴 Node.js API 與單頁前端
├── tests/                     # baseline 基礎測試與 acceptance 完整驗收測試
├── scripts/                   # scoreboard.js 闖關計分板與標準 worktree 示範腳本
└── solutions/                 # 講師與學員卡關救援解答指南
```
