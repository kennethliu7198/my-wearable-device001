# ISSUE-02：新增關鍵字搜尋 (?q=) 與標籤過濾 (?tag=) 功能

- **類型**：New Feature（全端功能擴充）
- **建議指派角色**：`Coder（功能實作員）`
- **對應教學單元**：Module 1B / Module 2B（平行隔離 Worktree 開發）

## 需求背景
目前 `GET /api/tasks` 僅支援 `?status=` 篩選。使用者希望能在任務變多時，透過關鍵字（比對標題 `title`）與標籤（比對 `tags` 陣列）快速過濾任務，並可與 `status` 條件同時組合使用。

## 規格需求
1. **資料模型相容**：
   - 每筆任務物件皆支援 `tags: string[]` 欄位（預設範例資料已含 `tags`，新建任務若未傳 `tags` 則預設為空陣列 `[]`；若傳入字串陣列則轉小寫並去除空白）。
2. **後端查詢參數擴充 (`GET /api/tasks`)**：
   - `?q=<keyword>`：不分大小寫（case-insensitive），比對 `task.title` 是否包含該關鍵字（忽略前後空白）。
   - `?tag=<tag>`：不分大小寫，比對 `task.tags` 是否包含該標籤。
   - 支援多重條件交集（AND），例如：`GET /api/tasks?status=todo&q=api&tag=backend`。
3. **前端介面擴充 (`src/public/index.html` & `src/public/app.js`)**：
   - 在篩選列新增一個搜尋輸入框（`id="search-input"`，輸入時重新載入任務清單）與標籤輸入/選擇支援，並在任務卡片上顯示 `tags` 標籤徽章。

## 驗收標準 (Acceptance Criteria)
1. `GET /api/tasks?q=paseo` 能不分大小寫回傳標題含 `paseo` 的任務。
2. `GET /api/tasks?tag=urgent` 能不分大小寫回傳包含 `urgent` 標籤的任務。
3. `POST /api/tasks` 傳入 `{ "title": "Write docs", "priority": "medium", "tags": ["Docs", "Team"] }` 時，回傳任務包含正規化後的 `tags: ["docs", "team"]`（或保留原大小寫但查詢時不分大小寫皆可，建議統一小寫去空白）。
4. `npm run check` 中的 `ISSUE-02` 檢查項轉為 `[PASS]`。
