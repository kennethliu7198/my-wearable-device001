# ISSUE-01：狀態篩選失靈與高優先級待辦統計錯誤

- **類型**：Bug Fix（前後端契約不一致 + 統計邏輯瑕疵）
- **建議指派角色**：`Debugger（根因除錯員）`
- **對應教學單元**：Module 1（標準內建 Subagent 唯讀調查 → 修復）或 Module 2（Paseo 背景除錯）

## 現象描述
1. 在前端看板點擊 **「已完成 (Done)」** 篩選按鈕時，明明清單中有已勾選完成的任務，畫面卻顯示「目前沒有符合條件的任務」（API 回傳空陣列）。
2. 頂部統計列的 **「高優先級待辦 (High Priority Pending)」** 數字異常偏高：即使將高優先級任務標記為已完成（`done`），該統計數字仍未扣除。

## 重現步驟
1. 啟動伺服器 `npm start` 或執行 `npm run check`。
2. 呼叫 `GET /api/tasks?status=completed`（前端按鈕實際發送的查詢參數），觀察回傳結果與 `src/store.js` 內儲存的 `status` 值（`"todo"` / `"done"`）。
3. 呼叫 `GET /api/stats`（或檢視 `getStats()` 回傳值），觀察 `highPriorityPending` 的過濾條件。

## 驗收標準 (Acceptance Criteria)
1. **狀態篩選相容與對齊**：
   - 前端點擊「已完成」應統一發送 `?status=done`（同時後端 `listTasks({ status })` 建議優雅相容 `status=completed` 自動映射為 `done`，確保向後相容）。
2. **高優先級待辦統計正確**：
   - `getStats()` 中的 `highPriorityPending` 僅能計算 `priority === "high"` **且** `status !== "done"` 的未完成任務。
3. **測試通過**：
   - `npm run check` 中的 `ISSUE-01` 檢查項轉為 `[PASS]`，且不破壞既有測試。
