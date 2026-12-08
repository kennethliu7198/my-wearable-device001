# 🚀 學生 10 分鐘起手式指南：用 GitHub 範本 + Paseo 建立你的「1 控 3」多 Agents 穿戴工作站

歡迎來到 **穿戴裝置表演 × Paseo 多 Agents 實戰工作坊**！
照著這份起手式做完 **5 個步驟（約 10 分鐘）**，你的電腦就能直接用「1 個總指揮 Agent 控制 3 個專職 Agents」開發 ESP32-C3 軟硬體整合作品。

---

## 步驟 0（老師開課前 1 分鐘設定 GitHub 權限）

目前教材庫位址：`https://github.com/kenneth7198/paseo-multi-agent-workshop`

- **建議作法 A（讓學生一鍵複製成自己的期末專題庫）**：
  1. 進入 GitHub Repo 的 **`Settings` → `General`**。
  2. 勾選 **`Template repository`**（讓頁面出現綠色的 `Use this template` 按鈕）。
  3. 將可見度改為 **Public**（若希望維持 **Private**，請至 `Settings` → `Collaborators` 加入學生或助教的 GitHub 帳號）。
- **學生取得個人專屬範本的方式**：
  - 點擊網頁右上角綠色 **`Use this template` → `Create a new repository`**，命名為例如 `my-wearable-performance`，就有屬於自己這組的獨立 GitHub 儲存庫！

---

## 步驟 1：安裝先決條件（課前完成）

1. **Node.js `>= 18`**（零外部套件下載，本專案完全不需跑 `npm install`！）
2. **Git** 與 **Arduino IDE 2.x**（已安裝 ESP32 Board Manager 與 `Adafruit NeoPixel`）
3. **安裝並啟動 Paseo CLI**：
   ```bash
   npm install -g @getpaseo/cli
   paseo onboard
   ```
   *(啟動後確認至少登入 1～2 個 AI Coding Provider，例如 Claude Code、Codex、Antigravity、Copilot 或 OpenCode，可用 `paseo provider ls` 檢查)*

---

## 步驟 2：在 Paseo 裡面一鍵開一個全新的 Workshop Workspace！

打開終端機，使用 **`paseo clone`** 直接把 GitHub 範本複製下來並自動註冊成 Paseo 裡的新 Workspace：

```bash
# 直接使用老師的教學範本（或替換成你按 Use this template 建好的 <你的帳號>/my-wearable-performance）
paseo clone kenneth7198/paseo-multi-agent-workshop
```

> **如果已經先用 `git clone` 下載到本地資料夾**，只需進入資料夾執行一行註冊即可：
> ```bash
> cd paseo-multi-agent-workshop
> paseo workspace create --isolation local --title "我的穿戴表演 1控3 Workshop"
> ```

打開 Paseo Desktop / Web 介面，左側立刻會出現你的新 Workspace，而且會自動載入 `paseo.json` 裡的快捷服務腳本（`bridge`、`wearable:sim`、`hw:scan`）！

---

## 步驟 3：執行「一鍵環境起手式檢查」

進入剛剛建立的專案資料夾，執行環境健檢腳本：

```bash
bash scripts/setup-workshop.sh
```

腳本會自動幫你確認五件事：
1. Node.js、Git 與 Paseo Daemon 狀態
2. 目前已就緒的 AI Providers（`paseo provider ls`）
3. 專案基礎測試與雙向 OSC 橋接測試（`npm test` 應 8/8 全綠）
4. 目前電腦插上的實體 ESP32-C3 USB 連接埠（`npm run hw:scan`）
5. 顯示可用的 Paseo 託管腳本（`paseo script ls`）

---

## 步驟 4：在 Paseo 設置你的「1 控 3」多 Agents 角色（Profiles）

打開 Paseo UI → **`Settings` → `Agent Profiles`**，對照 [prompts/paseo-profiles.json](./prompts/paseo-profiles.json) 建立以下四個角色（模型可自由替換為你帳號已啟用的供應商）：

| Profile 名稱 | 建議模式 (`modeId`) | 填寫在 `Notes`（讓總指揮自動知道何時派給誰！） |
| :--- | :--- | :--- |
| **`Wearable-Lead（軟硬體總指揮）`** | `full-access` / `auto` | 主控 Agent：鎖定 ESP32-C3 腳位表與一行 JSON 契約，建立 Worktree 並同時調度底下 3 個專職 Agents。 |
| **`Wearable-HW（硬體接線診斷師）`** | **`plan`（唯讀）** | Agent 1：只看不改檔；依 `KIT_115_1_COMPONENT_WIRING_ATLAS.md` 規劃杜邦線與電阻，執行 `hw_doctor.js` 診斷實體接線與生理訊號雜訊。 |
| **`Wearable-FW（ESP32-C3 韌體師）`** | `full-access` / `auto` | Agent 2：撰寫非阻塞 `millis()` ESP32-C3 韌體、生理自動校正狀態機與免抄 MAC 的 ESP-NOW 雙人對傳。 |
| **`Wearable-Stage（舞台 OSC 橋接師）`** | `full-access` / `auto` | Agent 3：維護 `serial_osc_bridge.js`，打通 USB Serial / UDP 到 Max/MSP、PureData、Processing、TouchDesigner (`OSC :7000`) 雙向控燈。 |

> 💡 **來不及在 UI 手動建 Profiles 也完全沒關係！** 直接跳到步驟 5，我們的總指揮提示詞也會自動呼叫 `list_providers` 挑選你電腦已啟用的模型來建立 3 個子 Agents。

---

## 步驟 5：起手式第一句指令 — 啟動「1 控 3」戰隊暖機！

在 Paseo 裡打開剛剛建好的新 Workspace，點開一個新對話（選用 `Wearable-Lead` 或任一可用 Agent），**複製貼上這段「起手式開機咒語」**：

```text
你是我們這組的【軟硬體整合總指揮 (Lead Integrator)】。
請先閱讀 AGENTS.md、prompts/1-controls-3/00-commander-lead.md 與 wearable-esp32c3/KIT_115_1_COMPONENT_WIRING_ATLAS.md。

現在請你完成「1 控 3 多 Agents 環境起手式」：
1. 呼叫 list_profiles 與 list_providers，列出我這台電腦目前可用的 AI 模型，並規劃你要把 Agent 1 (硬體接線診斷師)、Agent 2 (ESP32-C3 韌體師)、Agent 3 (舞台軟體 OSC 橋接師) 分別指派給哪個模型（盡量讓 Agent 1 審查員鎖定唯讀模式）。
2. 先執行一次 npm run hw:scan 幫我看看桌上目前有沒有插上 ESP32-C3 板子。
3. 接著條列出 wearable-esp32c3/ESPNOW_DUET_CHALLENGES.md 的六道雙人多合一題目，以及 wearable-esp32c3/BIOSENSOR_CASES_115_1.md 的三個生理探測案例，問我們這組今天想做哪一題與組別編號 (GROUP_ID)，等我選定後你就正式啟動 3 個子 Agents 帶我們從接線一路做到舞台連動！
```

---

## 延伸：想一鍵看「1 控 3」自動聯調 Demo？
在終端機直接跑以下任一行：
```bash
bash scripts/run-1-controls-3.sh mcp mixed  # 1 控 3 會診「姿態 + 分壓接線」複合故障
bash scripts/run-1-controls-3.sh mcp bio    # 1 控 3 會診「MAX30102 + EMG + FSR 呼吸」三大生理故障
npm run bridge                              # 啟動 USB/UDP ↔ TouchDesigner/Max OSC (:7000) 與網頁雙向控燈台 (:3200)
```
