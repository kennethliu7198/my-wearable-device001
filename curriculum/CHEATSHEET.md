# 一頁式速查表：標準多 Agents vs Paseo CLI vs Paseo MCP

## 1. 核心操作三軌對照表

| 協作需求 | 標準手動 Git + 原生 Agent | Paseo CLI 指令編排 | Paseo MCP（主帥 Agent 自主呼叫） |
| :--- | :--- | :--- | :--- |
| **盤點可用模型/角色** | 手動切換不同 CLI 工具 | `paseo provider ls` | `list_providers` / `list_profiles` |
| **建立隔離開發分支** | `git worktree add ../wt-x -b feat/x` | `paseo workspace create --isolation worktree --mode branch-off --new-branch feat/x` | `create_workspace({ isolation: "worktree", mode: "branch-off", branchName: "feat/x" })` |
| **背景平行派工** | 開新終端機視窗手動跑 CLI | `paseo run --new-workspace worktree --worktree-mode branch-off --new-branch feat/x --no-wait "<prompt>"` | `create_agent({ workspaceId, provider, title, initialPrompt, notifyOnFinish: true })` |
| **唯讀資安/架構審查** | 在提示詞叮囑「請不要改檔案」 | `paseo run --provider claude --mode plan "<audit prompt>"` | `create_agent({ ..., settings: { modeId: "plan" } })` |
| **中途動態補充/糾偏** | 按 `Esc` / `Ctrl+C` 打斷重講 | `paseo send <id> --behavior steer "<msg>"` | `send_agent_prompt({ agentId, activeTurnBehavior: "steer", prompt })` |
| **監控進度與日誌** | 肉眼巡視多個終端機分頁 | `paseo ls` / `paseo logs <id>` / `paseo attach <id>` | `get_agent_status` / `get_agent_activity`（或等待完成自動喚醒） |
| **管理開發伺服器** | 手動指定 `PORT=3001 npm start` | `paseo script ls` / `paseo script start dev` / `stop dev` | `list_workspace_scripts` / `start_workspace_script` / `stop_workspace_script` |
| **清理隔離環境** | `git worktree remove` + 殺背景程序 | `paseo workspace archive <wks-id>` / `paseo archive <agent-id>` | `archive_workspace` / `archive_agent` |
| **定時自動巡檢** | 自己寫系統 `crontab` + shell script | `paseo schedule create --cron "0 9 * * *" "<prompt>"` | `create_schedule` / `create_heartbeat` |

---

## 2. `paseo send` / `send_agent_prompt` 三種訊息行為差異

- **`steer`（導引，Agent 對 Agent 預設）**：不中斷當前執行回合，直接把補充條件注入正在運行的 Agent 上下文中（若該 Provider 不支援即時 steer 則自動排隊至回合結束）。適合**動態補充規格提醒**。
- **`queue`（排隊）**：等目標 Agent 把手邊這輪任務完全做完後，再開啟下一輪處理新訊息。適合**追加下一步驗收任務**。
- **`interrupt`（中斷，人類 CLI 預設）**：立刻喊停目標 Agent 正在走歪的方向，用新指令取代之。適合**緊急止損糾偏**。

---

## 3. 本工作坊常用驗證指令

```bash
npm test            # 跑 4 題基礎健康測試 (tests/baseline.test.js)
npm run check       # 顯示視覺化闖關計分板 (Stage 0 + ISSUE-01 ~ 03)
npm run test:all    # 跑完整驗收測試套件 (CI 嚴格模式，全過才回傳 exit 0)
```
