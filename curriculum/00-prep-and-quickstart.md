# Module 0：環境暖身、沙盒啟動與問題盤點（00:00 - 00:15 · 15 分鐘）

## 本單元目標
1. 確認本地 **Node.js**、**Git Worktree** 與 **Paseo Daemon / Providers** 皆可正常運作。
2. 啟動零依賴沙盒專案 **PulseBoard**，親眼觀察三個待解決的真實工程問題（`ISSUE-01` ～ `ISSUE-03`）。
3. 認識多 Agent 協作的「共同契約檔」：`AGENTS.md` 與 `paseo.json`。

---

## Step 1：環境健康快篩（5 分鐘）

打開終端機，依序執行以下檢查指令：

```bash
# 1. 檢查 Node.js (>= 18) 與 Git (>= 2.30)
node -v
git --version

# 2. 檢查 Paseo Daemon 連線狀態
paseo status

# 3. 檢查目前已啟用且可用的 AI Coding Agent Providers
paseo provider ls
```

> **提示**：在 `paseo provider ls` 的輸出中，請記下至少 **1～2 個 `STATUS` 為 `available` 的 Provider**（例如 `claude`、`codex`、`copilot`、`opencode` 或 `antigravity`）。後續跨模型協作時，我們會把不同角色交給不同供應商！

---

## Step 2：跑起沙盒專案與闖關計分板（5 分鐘）

確認您位於 `paseo-multi-agent-workshop` 目錄下：

```bash
# 1. 跑基礎健康測試（4 項測試應全數通過，耗時 < 1 秒）
npm test

# 2. 執行闖關計分板，確認起點分數為 1 / 4 通過
npm run check
```

您應該會看到計分板清楚列出目前待解鎖的三道關卡：
- `[PASS]` **Stage 0** — 基礎沙盒環境與 API 伺服器健康檢查
- `[FAIL]` **ISSUE-01** — 狀態篩選對齊與高優先級待辦統計修復 *(Debugger 任務)*
- `[FAIL]` **ISSUE-02** — 關鍵字搜尋 (`?q=`) 與標籤過濾 (`?tag=`) *(Coder 任務)*
- `[FAIL]` **ISSUE-03** — API 輸入驗證與前端 DOM XSS 資安修補 *(Reviewer + Coder 任務)*

（選配）若想在瀏覽器親眼看到 Bug 現象，可開另一個視窗執行 `npm start`，打開 `http://localhost:3000` 點擊「已完成」按鈕觀察空白畫面，確認完畢後按 `Ctrl+C` 關閉。

---

## Step 3：閱讀多 Agent 協作的兩大基石檔案（5 分鐘）

在派出多個 Agent 之前，為什麼許多團隊的多 Agent 會互相改壞程式碼？因為缺少**共享契約**與**環境規範**。請花 3 分鐘快速瀏覽專案根目錄的兩個檔案：

1. **[AGENTS.md](../AGENTS.md)**（以及相容入口 `CLAUDE.md`）：
   - 定義所有 Agent 必須遵守的邊界：**禁止安裝外部 npm 套件**、**必須支援 `process.env.PORT`**、**四大角色職責邊界**與**統一驗收指令（`npm run check`）**。
2. **[paseo.json](../paseo.json)**：
   - 定義 Paseo 建立新 Worktree 時自動執行的初始化指令（`worktree.setup`），以及受控腳本（`dev` 服務、`check` 計分板、`test:all` 完整驗收）。

---

## Module 0 過關檢核點 (Checkpoint)
- [ ] `paseo provider ls` 至少有一個 `available` 的供應商。
- [ ] `npm run check` 成功顯示 `目前進度：1 / 4 通過`。

👉 **下一站**：進入 [Module 1：標準 AI Coding Agents 多代理協作](./01-standard-multi-agents.md)，先用原生方式挑戰第一張工單！
