# Module 4：分支合併總驗收、排程巡檢與選型決策樹（01:50 - 02:00 · 10 分鐘）

## 本單元目標
1. 將 `fix/issue-03-security` 合併回主分支，達成 **`npm run check` 4 / 4 全綠通關** 與 **`npm run test:all` 全數通過**。
2. 優雅封存（Archive）已完成任務的 Paseo Worktrees 與子 Agents。
3. 認識延伸自動化：**Paseo Schedule（定時巡檢 Agent）**，並帶走實務專案的**多 Agent 架構選型決策樹**。

---

## Step 1：合併最終分支並點亮 4 / 4 通關計分板（4 分鐘）

回到主專案目錄（`paseo-multi-agent-workshop`），執行最終合併與驗收：

```bash
# 1. 合併主帥團隊剛才驗收通過的資安修補分支
git merge fix/issue-03-security --no-edit

# 2. 執行實戰闖關計分板（見證 4 / 4 全數 [PASS]！）
npm run check

# 3. 執行完整自動化測試套件（4 題 Baseline + 3 題 Acceptance 全數通過）
npm run test:all
```

接著將剛才完成階段性任務的隔離 Worktrees 封存，保持工作區整潔：

```bash
# 列出所有 Paseo Workspaces 並封存已合併的子 Worktrees
paseo workspace ls
# 對已合併完成的 worktree workspaceId 執行封存：
# paseo workspace archive <workspace-id>
```

---

## Step 2：延伸彩蛋 — 用 `paseo schedule` 打造無人值守每日資安巡檢（3 分鐘）

除了互動式派工，Paseo Daemon 還能用 Cron 排程在隔離 Worktree 自動喚醒唯讀審查員（跑完自動封存 `archiveOnFinish`）：

```bash
# 範例：建立每天早上 09:00 自動在獨立 worktree 跑唯讀資安與測試巡檢的排程
paseo schedule create \
  --name "Daily PulseBoard Security & Test Sweep" \
  --cron "0 9 * * *" \
  --isolation worktree \
  "請執行 npm run test:all 並依 prompts/roles/reviewer.md 檢查最新 commit 是否有新增資安風險，輸出精簡日報。"

# 查看與手動觸發測試一次（體驗完可用 paseo schedule delete <id> 移除）
paseo schedule ls
```

---

## Step 3：總結 — 實務專案的「多 Agent 選型決策樹」（3 分鐘）

學完**標準多 Agents**與 **Paseo 跨模型編排**後，日常工作該怎麼選？請記住這張決策樹：

```mermaid
flowchart TD
    Start["收到一個開發 / 除錯任務"] --> Q1{"修改範圍是否單純\n(< 3 個檔案、單一職責)？"}
    Q1 -->|"是"| Single["單一 Coding Agent 直接完成\n(最快、最低 Token 成本)"]
    Q1 -->|"否"| Q2{"是否只需『先大範圍搜尋定位，\n再回同一個分支改碼』？"}
    Q2 -->|"是"| StdSub["標準內建 Subagent (Module 1A)\n唯讀探索子代理防 Context 污染"]
    Q2 -->|"否"| Q3{"是否需要多任務平行改碼、\n跨模型交叉審查或背景長時間執行？"}
    Q3 -->|"平行 2-3 個明確工單"| PaseoCLI["Paseo CLI + Worktree (Module 2)\npaseo run --new-workspace worktree"]
    Q3 -->|"複雜功能 / 資安把關 / 跨角色協作"| PaseoMCP["Paseo MCP 主帥編排 + 異質委員會 (Module 3)\nLead Profile + Coder + Read-Only Reviewers"]
```

### 帶回團隊落地的黃金三法則
1. **契約先行（`AGENTS.md` + `paseo.json`）**：沒有寫清楚禁止事項、驗證指令與服務腳本前，不要盲目開十個 Agents。
2. **讀寫分離（Write in Worktree, Review in Read-Only）**：凡是會改檔案的 Coder 一律進獨立 `worktree`；凡是做審查的 Reviewer 一律鎖唯讀（`plan` / read-only）且**換一個模型家族**。
3. **可執行驗收（Executable Gate）**：永遠給多 Agent 團隊一個像 `npm run check` / `npm run test:all` 的客觀驗證指令，取代主觀的「我覺得修好了」。
