# Module 1：標準 AI Coding Agents 多代理協作實戰（00:15 - 00:45 · 30 分鐘）

## 本單元目標
1. 掌握不依賴特定框架的 **標準 Multi-Agent 四大設計模式**。
2. **Lab 1A（單一工具內建 Subagent）**：用「唯讀調查 Subagent → 主 Agent 修復」兩段式流程解決 `ISSUE-01`。
3. **Lab 1B（標準手動 `git worktree` + 多終端機）**：親手建立雙 Worktree 平行環境，實際體會標準手動多 Agent 的**四大工程瓶頸**。

---

## 核心觀念：標準 Multi-Agent 四大設計模式（8 分鐘）

無論使用哪一套 AI Coding 工具或 SDK，成熟的多 Agent 協作都離不開這四種基本原子模式：

```mermaid
flowchart LR
    subgraph P1["1. Orchestrator-Worker (主從拆解)"]
        O1["主帥"] --> W1["子代理 A"]
        O1 --> W2["子代理 B"]
    end
    subgraph P2["2. Handoff (階段交接)"]
        H1["調查/規劃"] --> H2["實作"] --> H3["測試"]
    end
    subgraph P3["3. Parallel Worktree (平行隔離)"]
        G["主分支 main"] --> B1["Worktree A (修 Bug)"]
        G --> B2["Worktree B (新功能)"]
    end
    subgraph P4["4. Evaluator / Review (獨立唯讀審查)"]
        C1["Coder 產出 Diff"] --> R1["唯讀 Reviewer 挑錯"]
    end
```

1. **為什麼不要一個 Agent 從頭做到尾？**
   - **Context 污染（Context Pollution）**：搜尋幾十個檔案的過程會佔滿上下文，導致後續寫扣注意力下降。把「探索/定位」外包給子代理，只回傳 10 行根因摘要給主代理，精準度最高！
   - **確認偏誤（Confirmation Bias）**：同一個對話上下文自己寫的程式碼，叫它自己檢查，通常會說「看起來沒問題」。必須用**全新上下文 + 唯讀權限**扮演審查員。

---

## Lab 1A：使用原生內建 Subagent 攻克 `ISSUE-01`（12 分鐘）

現在請打開您平常最熟悉的一套 AI Coding Agent（例如 `claude`、`codex` 或 `antigravity`），在專案根目錄啟動對話。

### 動作 1：先派原生 Subagent 做「唯讀根因調查」（禁止直接改檔！）
將以下提示詞複製貼給您的 Coding Agent：

```text
請先閱讀 AGENTS.md 與 docs/issues/ISSUE-01-filter-and-stats.md。
請啟動一個唯讀探索 Subagent（不要修改任何檔案），幫我同時追蹤前端 (src/public/) 與後端 (src/)，找出 ISSUE-01 兩個問題的確切檔案、行號與根因，回傳精簡診斷報告給我確認。
```

觀察重點：
- 主 Agent 會派生一個內建 `research` / `explore` 子代理去翻找 `index.html`、`app.js` 與 `store.js`，主對話視窗保持非常乾淨，只收到精準的根因報告（`data-status="completed"` vs `"done"`，以及 `highPriorityPending` 漏掉 `status !== 'done'`）。

### 動作 2：確認報告無誤後，授權修復並跑計分板
接著在同一個對話輸入：

```text
診斷正確！請依照 prompts/roles/debugger.md 的最小變更原則修復 ISSUE-01（建議前端改用 done，後端 listTasks 也相容 completed 別名），完成後執行 npm test 與 npm run check 驗證。
```

### 動作 3：驗證進度並提交 Commit
當 Agent 回報完成後，在終端機確認：

```bash
npm run check
# 預期看到 ISSUE-01 轉為 [PASS]，目前進度：2 / 4 通過！

git add -A
git commit -m "fix(issue-01): align done filter status and pending high-priority stats"
```

---

## Lab 1B：標準手動 `git worktree` 雙終端機平行實驗（10 分鐘）

如果今天團隊同時要開發 `ISSUE-02`（搜尋與標籤新功能）又要做 `ISSUE-03`（資安審查與修補），單一工作目錄會互相覆蓋檔案。**標準作法**是手動搭配 `git worktree`。

### 動作 1：執行標準 Worktree 體驗腳本
```bash
bash scripts/standard-worktree-demo.sh create
```
這會在 `.worktrees/` 下建立兩個獨立分支目錄：`agent-debugger` 與 `agent-coder`。

### 動作 2：親手驗證「標準手動多 Agents」的四大痛點（花 3 分鐘體驗！）
1. **痛點一：連接埠與環境衝突（Port Collision）**
   - 試著在主目錄執行 `npm start &`，再到 `.worktrees/agent-coder` 執行 `npm start` —— 立刻炸出 `Error: listen EADDRINUSE: address already in use :::3000`！
2. **痛點二：人腦剪貼簿瓶頸（Human Clipboard Bottleneck）**
   - 當你在終端機 A 跑審查 Agent 抓出 XSS 漏洞後，你必須自己用滑鼠複製輸出、切到終端機 B 貼給實作 Agent。Agent 與 Agent 之間沒有直接通訊協定。
3. **痛點三：單一工具同模型盲點（Homogeneous Blindness）**
   - 在 Claude Code 裡面叫原生 Subagent，生出來的還是 Claude；在 Codex 裡面叫 Subagent，生出來的還是 GPT/Codex。無法做到「用 Codex 寫扣 + 自動叫 Claude 做異質資安審查」。
4. **痛點四：孤兒程序與目錄清理麻煩**
   - 任務結束後必須手動殺掉背景 server、手動 `git worktree remove` 與刪除分支。

體驗完畢後，請執行清理指令，準備進入 Paseo 編排世界（若剛才有背景 `npm start`，請一併關閉）：

```bash
bash scripts/standard-worktree-demo.sh clean
```

---

## Module 1 過關檢核點 (Checkpoint)
- [ ] 已透過「唯讀調查 → 最小修復」解鎖 `ISSUE-01`（`npm run check` 達 `2 / 4`）並完成 `git commit`。
- [ ] 已清理 `.worktrees` 實驗目錄（`git worktree list` 僅剩主目錄）。

👉 **下一站**：進入 [Module 2：Paseo CLI 平行派工與跨模型唯讀審查](./02-paseo-cli-orchestration.md)，看 Paseo 如何一次解決上述四大痛點！
