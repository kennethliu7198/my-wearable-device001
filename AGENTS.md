# AGENTS.md — 多 Agent 協作規範與專案契約

本專案為 **PulseBoard 輕量全端任務看板**（零外部依賴，純 Node.js 內建 `node:http` + 原生前端），專供「標準多 Agents vs Paseo 跨模型多 Agent 編排」2 小時實戰工作坊使用。

所有參與本專案的 AI Coding Agents（Claude Code、Codex、GitHub Copilot、OpenCode、Antigravity 等）皆須遵守以下契約：

## 1. 技術堆疊與禁止事項
- **零外部依賴原則**：禁止執行 `npm install` 新增任何第三方套件，僅可使用 Node.js 內建模組（`node:http`、`node:test`、`node:assert`、`node:url`、`node:fs`、`node:path`）。
- **連接埠規範**：`src/server.js` 必須優先讀取 `process.env.PORT`（預設 `3000`），避免多 Worktree 平行啟動時衝突。
- **不破壞既有 API 相容性**：既有 `GET /api/health`、`GET /api/tasks`、`POST /api/tasks`、`PATCH /api/tasks/:id` 路由結構與回傳格式須維持向後相容。

## 2. 驗證與計分指令
每次完成分析或修改後，請依序執行：
1. `npm test` — 驗證基礎伺服器健康測試（`tests/baseline.test.js`）。
2. `npm run check` — 執行實戰計分板（`scripts/scoreboard.js`），檢視 `ISSUE-01`、`ISSUE-02`、`ISSUE-03` 通過狀態。
3. `npm run test:all` — 執行完整驗收測試（`tests/acceptance.test.js`）。

## 3. 多 Agent 四大標準角色分工契約

| 角色 (Role) | 權限建議 | 職責邊界 | 對應提示詞範本 |
| :--- | :--- | :--- | :--- |
| **Orchestrator（前導指揮官）** | 可讀寫 / 可呼叫 Paseo MCP | 盤點工單、建立隔離 Worktree、分派任務、彙整審查結果與最終驗收，**不直接包辦所有業務程式碼** | `prompts/roles/orchestrator.md` |
| **Debugger（根因除錯員）** | 可讀寫（獨立分支） | 先重現問題、定位前後端不一致根因、補齊測試並做最小幅度修復 | `prompts/roles/debugger.md` |
| **Coder（功能實作員）** | 可讀寫（獨立分支） | 依工單規格實作新 API 與前端介面，確保零依賴與單元測試覆蓋 | `prompts/roles/coder.md` |
| **Reviewer（唯讀審查員）** | **唯讀模式 (Read-Only / Plan)** | **嚴禁直接改檔**；負責審查安全漏洞（如 XSS、輸入驗證缺失）、邏輯邊界與測試缺口，輸出結構化審查報告 | `prompts/roles/reviewer.md` |

## 4. 待處理工單清單
- `docs/issues/ISSUE-01-filter-and-stats.md`：修復狀態篩選（已完成任務無法顯示）與高優先級未完成統計錯誤。
- `docs/issues/ISSUE-02-search-and-tags.md`：新增關鍵字搜尋（`?q=`）與標籤過濾（`?tag=`）API 及前端搜尋列。
- `docs/issues/ISSUE-03-security-and-validation.md`：修補任務建立 API 欄位驗證缺失與前端 DOM XSS 渲染漏洞。

## 5. 穿戴裝置表演專題（ESP32-C3 × 感測器 × 舞台上位機）附加規範
若任務涉及 `wearable-esp32c3/` 目錄下的穿戴韌體（`.ino`）或舞台橋接模擬器（`stage-bridge.js`）：
- **必讀硬體安全契約**：修改或審查任何 ESP32-C3 程式碼前，**必須先完整閱讀 `wearable-esp32c3/ESP32C3_HARDWARE_RULES.md`**（嚴禁使用不存在的 `GPIO22~39`、嚴禁呼叫 C3 不支援的 `touchRead()`、避開 `GPIO9` Strapping 與 `GPIO18/19` USB CDC、限制 NeoPixel 亮度 `<= 80`、全程使用 `millis()` 零阻塞並保留 `ArduinoOTA.handle()` 與斷線自治模式）。
- **專用審查角色**：`prompts/roles/hardware-safety-reviewer.md`。
- **穿戴專題驗證指令**：`npm run check:wearable` 與 `npm run test:wearable`。
