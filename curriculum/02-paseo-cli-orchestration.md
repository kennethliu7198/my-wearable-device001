# Module 2：Paseo CLI 平行派工與跨模型唯讀審查（00:45 - 01:25 · 40 分鐘）

## 本單元目標
1. 理解 **Paseo Daemon** 如何接管多 Worktree 生命週期與 `paseo.json` 託管腳本。
2. **Lab 2A**：操作 Paseo Workspace 與受控腳本（`paseo script ls / start / stop`）。
3. **Lab 2B**：透過 `paseo run --new-workspace worktree` 在背景派出 **Coder Agent** 實作 `ISSUE-02`，同時派出**另一個模型家族的唯讀 Reviewer Agent** 針對 `ISSUE-03` 進行資安稽核！
4. 學會使用 `paseo ls`、`paseo logs`、`paseo send --behavior steer|queue` 即時調度運行中的 Agent。

---

## 核心觀念：Paseo 如何升級標準多 Agents？（8 分鐘）

Paseo 不取代你原本的 Claude Code、Codex 或 Antigravity，而是包在它們外層的**本地/自託管多代理控制平面（Orchestration Daemon）**：

```mermaid
sequenceDiagram
    participant Dev as 開發者 (Paseo CLI / UI)
    participant Daemon as Paseo Daemon
    participant Coder as Coder Agent (Worktree: feat/issue-02)
    participant Reviewer as Reviewer Agent (異質模型 · 唯讀模式)

    Dev->>Daemon: paseo run --new-workspace worktree --no-wait (ISSUE-02)
    Daemon->>Coder: 自動建立隔離 Worktree + 執行 paseo.json setup + 啟動任務
    Dev->>Daemon: paseo run --mode plan --no-wait (唯讀審查 ISSUE-03)
    Daemon->>Reviewer: 以唯讀模式平行掃描主專案資安風險
    Dev->>Daemon: paseo ls / paseo logs <id>
    Dev->>Coder: paseo send <coder-id> --behavior steer "補充提醒：記得處理標籤大小寫正規化"
    Coder-->>Daemon: 完成 ISSUE-02 並通過 npm run check
    Reviewer-->>Daemon: 產出 ISSUE-03 結構化資安審查報告 (XSS + 400 驗證缺口)
```

---

## Lab 2A：將專案註冊為 Paseo Workspace 並體驗託管腳本（10 分鐘）

在 `paseo-multi-agent-workshop` 目錄下執行：

```bash
# 1. 將目前專案目錄建立/註冊為 Paseo Local Workspace
paseo workspace create --isolation local --title "PulseBoard Workshop Main"

# 2. 查看 Paseo 自動從 paseo.json 讀取到的託管腳本
paseo script ls

# 3. 透過 Paseo 受控終端啟動 check 計分板腳本或 dev 服務
paseo script start dev
paseo script ls       # 觀察 LIFECYCLE、PORT 與 LOCAL URL！
paseo script stop dev # 測試完畢一鍵優雅關閉，不留孤兒程序
```

> **對照 Module 1B 痛點**：在 Paseo 中，每個 Worktree 的 `service` 腳本都由 Daemon 監督終端生命週期與連接埠狀態，再也不怕忘記關背景伺服器！

---

## Lab 2B：平行派出「跨模型雙 Agent」— 一邊開發新功能、一邊做唯讀資安稽核（22 分鐘）

請先看一眼 `paseo provider ls` 中您可用的供應商（以下範例假設您有 `codex` 與 `claude` 或 `antigravity`；若您只有單一供應商，也可將 `--provider` 改為該供應商的不同模型）。

### 動作 1：一鍵在隔離 Worktree 背景派出 `Coder Agent` 開發 `ISSUE-02`
注意 `--new-workspace worktree` 與 `--no-wait` 參數——指令會在 1 秒內返回，讓 Agent 在隔離分支背景施工！

```bash
# 請將 --provider 替換為您環境中 available 的供應商（如 codex、claude、antigravity、copilot）
paseo run \
  --title "Coder: ISSUE-02 Search & Tags" \
  --provider codex \
  --new-workspace worktree \
  --worktree-mode branch-off \
  --new-branch feat/issue-02-search-tags \
  --no-wait \
  "請閱讀 AGENTS.md、prompts/roles/coder.md 與 docs/issues/ISSUE-02-search-and-tags.md。請完整實作後端 GET /api/tasks 的 q 與 tag 不分大小寫過濾、createTask 標籤正規化，以及前端 index.html 的 #search-input 即時搜尋框與標籤顯示。完成後執行 npm test 與 npm run check 驗證 ISSUE-02 轉為 PASS，並在該分支提交 git commit。"
```

### 動作 2：不等 Coder 跑完，立刻平行派出「異質模型唯讀 Reviewer」稽核資安漏洞！
我們刻意選擇**不同供應商（或唯讀 `--mode plan`）**，避免同一模型的盲點，並嚴格限制唯讀不改檔：

```bash
# 若使用 claude 可加 --mode plan；若使用 antigravity 可加 --mode plan；其他供應商亦由提示詞雙重鎖定唯讀
paseo run \
  --title "Reviewer: ISSUE-03 Security Audit" \
  --provider claude \
  --mode plan \
  --no-wait \
  "請遵守 prompts/roles/reviewer.md 的唯讀鐵律（嚴禁修改任何檔案）。請全面審查 src/server.js、src/store.js 與 src/public/app.js 的資安漏洞與輸入驗證缺口（可對照 docs/issues/ISSUE-03-security-and-validation.md），輸出包含確切檔案行號與修補建議的結構化審查報告。"
```

### 動作 3：使用 Paseo CLI 監控、即時導引（Steer）與等待收斂

現在兩個 Agent 正在背景平行運作！試試以下調度指令：

```bash
# 1. 查看所有運行中 Agent 的狀態與 ID
paseo ls

# 2. 查看 Coder Agent 的即時活動軌跡（填入 paseo ls 看到的 ID 前綴即可）
paseo logs <coder-agent-id>

# 3. 【實戰技巧】半途動態補充提醒（Steer：不打斷整個任務，直接注入當前推理回合！）
paseo send <coder-agent-id> --behavior steer --no-wait \
  "補充提醒：請確認組合查詢 ?status=todo&q=...&tag=... 三個條件同時存在時為 AND 交集，且完成後記得在你的 worktree 分支 git commit。"

# 4. 等待兩個背景 Agent 完成工作（轉為 idle）
paseo wait <coder-agent-id>
paseo wait <reviewer-agent-id>

# 5. 檢視 Reviewer Agent 產出的資安審查報告，以及 Coder Agent 的執行結果
paseo inspect <reviewer-agent-id>
paseo logs <reviewer-agent-id>
```

### 動作 4：將 Coder Worktree 的成果合併回主分支並驗收！

因為 Coder Agent 已經在 `feat/issue-02-search-tags` 分支提交了乾淨的 Commit，我們在主目錄只需一行合併並跑計分板：

```bash
# 在主專案目錄合併 Coder 的分支
git merge feat/issue-02-search-tags --no-edit

# 跑闖關計分板驗收！
npm run check
# 預期看到 Stage 0、ISSUE-01、ISSUE-02 全數 [PASS]！目前進度：3 / 4 通過！
```

---

## Module 2 過關檢核點 (Checkpoint)
- [ ] 已學會使用 `paseo run --new-workspace worktree --no-wait` 背景平行派工。
- [ ] 已拿到異質模型 `Reviewer Agent` 的唯讀資安審查報告。
- [ ] 已合併 `feat/issue-02-search-tags`，`npm run check` 達 **`3 / 4 通過`**！

👉 **下一站**：剛才我們還是「由人敲 CLI 派兩個 Agent」。能不能**連派工、交叉審查到驗收都交給「主帥 Agent」透過 Paseo MCP 自動完成**？進入 [Module 3：Paseo MCP 主帥自主編排與委員會](./03-paseo-mcp-autonomous.md)！
