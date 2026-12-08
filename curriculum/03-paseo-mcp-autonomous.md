# Module 3：Paseo MCP 主帥自主編排與雙模型委員會（01:25 - 01:50 · 25 分鐘）

## 本單元目標
1. 理解 **Paseo MCP（Model Context Protocol）** 如何讓「Agent 自己指揮其他 Agents」。
2. 認識 **Agent Profiles（角色設定檔）** 與高階協作模式：**Handoff（跨模型交接）** 與 **Committee（雙模型唯讀委員會）**。
3. **Lab 3**：只給 **前導指揮官（Lead Orchestrator Agent）** 一段高階目標，讓它自動透過 Paseo MCP 建立隔離 Worktree、派出 Coder 修補 `ISSUE-03`，並召集異質模型唯讀 Reviewer 複驗放行！

---

## 核心觀念：從「人敲 CLI 管 Agents」到「主帥 Agent 透過 MCP 管團隊」（5 分鐘）

在 Paseo 中啟動的任何主 Agent，只要開啟 Paseo MCP，就能直接呼叫以下編排原語：

| Paseo MCP 工具名稱 | 用途說明 |
| :--- | :--- |
| `list_profiles` / `list_providers` | 查詢團隊預先定義好的專家角色（Profiles）與可用模型清單 |
| `create_workspace` | 動態為子任務建立隔離的 `worktree`（`mode: "branch-off"`） |
| `create_agent` | 指定 `provider/model`、`workspaceId` 與 `settings.modeId`（如唯讀 `plan`）建立子代理 |
| `send_agent_prompt` | 對子代理傳送後續指令（支援 `steer`、`queue`、`interrupt`）且 `notifyOnFinish: true` 自動喚醒主帥 |
| `get_agent_status` / `get_agent_activity` | 檢視子代理狀態與執行摘要（不需無窮迴圈 Polling，完成時自動推播通知！） |

### 進階模式：跨模型委員會（The Committee Pattern）
當面對資安修補（如 `ISSUE-03` 的 XSS 與邊界驗證）或棘手架構問題時，最穩健的做法是由主帥同時詢問**兩個不同供應商的唯讀審查代理**（例如 `Claude (plan)` + `Codex / Antigravity (plan)`），交叉比對兩者是否都判定 `APPROVE`，才會放行合併（Release Gate）。

---

## Lab 3：實戰「主帥自主編排」攻克最後一關 `ISSUE-03`（20 分鐘）

### Step 1：（選配，3 分鐘）檢視或設定 Paseo Agent Profiles
開啟 `prompts/paseo-profiles.json` 查看建議的四大標準角色（`Workshop-Lead`、`Workshop-Coder`、`Workshop-Debugger`、`Workshop-Reviewer`）。
- 若您有開啟 Paseo Desktop / Web UI，可在 **Settings → Agent Profiles** 新增這組角色；
- 若純用 CLI 操作也完全沒問題——主帥 Agent 會自動呼叫 `list_providers` 與 `list_models` 挑選可用的異質模型！

### Step 2：啟動「前導指揮官（Lead Orchestrator）」並下達一鍵編排指令（12 分鐘）

在主專案目錄啟動一個具備完整權限的主帥 Agent（可直接在 Paseo UI 開啟新對話，或用以下 CLI 啟動並附加觀看即時串流）：

```bash
paseo run \
  --title "Lead Orchestrator: ISSUE-03 Release Gate" \
  --provider antigravity \
  "你是本專案的前導指揮官（請先閱讀 AGENTS.md 與 prompts/roles/orchestrator.md）。

請透過 Paseo MCP 工具自動編排子代理團隊完成最後一道關卡 docs/issues/ISSUE-03-security-and-validation.md，請勿自己直接改寫業務程式碼：

1. 先呼叫 list_profiles 與 list_providers 盤點可用模型。
2. 呼叫 create_workspace 建立一個名為 fix/issue-03-security 的隔離 worktree（mode: branch-off）。
3. 在該 worktree 呼叫 create_agent 派出一位 Coder Agent，完整修補 ISSUE-03（後端 POST/PATCH 輸入驗證回傳 HTTP 400 + 前端 src/public/app.js 移除未跳脫 innerHTML 改用安全 DOM API 或完整 HTML 跳脫），並要求 Coder 在該分支跑過 npm run test:all 與 git commit。
4. 等 Coder 完成通知後，在同一個 worktree 派出至少一位（若環境有兩個以上供應商，請派出兩位不同供應商組成唯讀委員會）設定為唯讀模式（或不改檔鐵律）的 Reviewer Agent，依 prompts/roles/reviewer.md 審查 Coder 的 git diff 是否還有殘留的 XSS（例如 tag-chip 標籤渲染是否也安全？）或驗證漏洞。
5. 若 Reviewer 提出 REQUEST_CHANGES，請用 send_agent_prompt 要求 Coder 修正直到 Reviewer 判定 APPROVE。
6. 最後彙整【根因與修補摘要、跨模型委員會審查結論、測試結果】回報給我，並告訴我可合併的分支名稱。"
```

> *(註：若您的環境未啟用 `antigravity`，可將上方 `--provider` 改為 `claude` 或 `codex`)*

### Step 3：即時觀摩多 Agent 自動協作（5 分鐘）

在主帥執行期間，您可以開另一個終端機輸入：

```bash
# 即時觀看主帥自動建立出來的 Worktree 與子 Agents！
paseo workspace ls
paseo ls
```

您會親眼看到：
1. 主帥自動建出 `fix/issue-03-security` 隔離 Worktree；
2. `Coder Agent` 自動進駐修改 `src/store.js` 與 `src/public/app.js`（很多時候 Coder 修了 `task.title` 卻忘了 `task.tags` 也拼在 `innerHTML` 裡，這時唯讀 `Reviewer` 就會精準抓出來退件重修！）；
3. 審查全數 `APPROVE` 後，主帥向您呈交完整的 Release Gate 報告！

---

## Module 3 過關檢核點 (Checkpoint)
- [ ] 主帥 Agent 成功透過 Paseo MCP 自動建立 Worktree、派出 Coder 與唯讀 Reviewer。
- [ ] `fix/issue-03-security` 分支已在隔離環境內通過 `npm run test:all` 與唯讀審查。

👉 **最後一哩路**：進入 [Module 4：合併總驗收、排程自動化與選型決策樹](./04-wrapup-and-patterns.md)，把計分板衝上 **4 / 4 全綠通關**！
