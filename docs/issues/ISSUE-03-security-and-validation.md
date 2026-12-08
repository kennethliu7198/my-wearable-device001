# ISSUE-03：API 輸入驗證缺失與前端 DOM XSS 資安漏洞

- **類型**：Security & Validation（資安修補與防禦性程式設計）
- **建議指派角色**：先由 `Reviewer（唯讀審查員 / 跨模型委員會）` 出具審查報告，再交由 `Coder` 修補
- **對應教學單元**：Module 2B（跨模型唯讀審查）& Module 3（Paseo MCP 主帥編排 + 雙模型 Committee）

## 風險背景
目前專案為了快速原型開發，存在兩處明顯的資安與穩定性缺口：
1. **前端 DOM XSS 風險**：`src/public/app.js` 在渲染任務清單時，直接將任務的 `title` 與欄位拼接進 `innerHTML`，若任務標題含有 `<img src=x onerror=alert(1)>` 等惡意字串將觸發腳本執行。
2. **後端輸入驗證缺失**：`POST /api/tasks` 與 `PATCH /api/tasks/:id` 缺乏嚴格的欄位檢查，允許空字串標題、超長字串或非法的 `priority` / `status` 值寫入記憶體。

## 修補規格
1. **後端 API 輸入驗證（回傳 HTTP `400 Bad Request` 與 `{ error: "..." }`）**：
   - `POST /api/tasks`：
     - `title` 必填，去除前後空白（`trim()`）後長度須介於 `1` ～ `120` 字元之間；否則回傳 `400`。
     - `priority` 若有提供，僅允許 `"low"` | `"medium"` | `"high"`（未提供則預設 `"medium"`）；若為其他非法值則回傳 `400`。
   - `PATCH /api/tasks/:id`：
     - `status` 若有提供，僅允許 `"todo"` | `"done"`；非法值回傳 `400`。
     - `priority` 若有提供，僅允許 `"low"` | `"medium"` | `"high"`；非法值回傳 `400`。
     - `title` 若有提供，`trim()` 後長度須介於 `1` ～ `120` 字元；否則回傳 `400`。
2. **前端 XSS 防護 (`src/public/app.js`)**：
   - 移除未跳脫的 `innerHTML` 字串拼接：改用安全的 DOM API（`document.createElement` + `textContent`），或實作完整的 `escapeHtml()` 跳脫 `&`, `<`, `>`, `"`, `'` 後再渲染（自動化測試將靜態與動態檢查 `escapeHtml` / `textContent` 安全處理）。

## 驗收標準 (Acceptance Criteria)
1. 傳送空白標題、超過 120 字標題或 `priority: "critical"` 至 `POST /api/tasks` 時，皆回傳 HTTP `400`。
2. 傳送非法 `status: "archived"` 至 `PATCH /api/tasks/:id` 時，回傳 HTTP `400`。
3. 前端 `src/public/app.js` 不再將未跳脫的使用者資料直接注入 `innerHTML`。
4. `npm run check` 中的 `ISSUE-03` 檢查項轉為 `[PASS]`，達成 **4/4 全綠通關**！
