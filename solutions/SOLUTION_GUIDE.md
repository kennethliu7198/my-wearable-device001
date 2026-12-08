# 卡關救援參考解答指南 (SOLUTION_GUIDE.md)

> **使用時機**：本文件供講師控場救援，或學員在 2 小時工作坊中遇到個別模型卡關時對照參考。建議先讓您的多 Agent 團隊自行分析 `docs/issues/` 完成挑戰！

---

## 1. `ISSUE-01` 標準修復要點（狀態篩選與統計）

### 根因
1. `src/public/index.html` 的「已完成」按鈕寫成 `data-status="completed"`，而後端 `src/store.js` 的任務狀態值為 `"done"`。
2. `src/store.js` 的 `getStats()` 在計算 `highPriorityPending` 時漏掉 `t.status !== 'done'`。

### 參考修法
- **`src/public/index.html`**：將 `data-status="completed"` 改為 `data-status="done"`。
- **`src/store.js`**：
  ```js
  // listTasks 內相容 completed 別名並過濾 status
  const normalizedStatus = status === 'completed' ? 'done' : status;
  if (normalizedStatus && normalizedStatus !== 'all') {
    result = result.filter((t) => t.status === normalizedStatus);
  }

  // getStats 內排除已完成任務
  const highPriorityPending = tasks.filter(
    (t) => t.priority === 'high' && t.status !== 'done'
  ).length;
  ```

---

## 2. `ISSUE-02` 標準實作要點（搜尋 `?q=` 與標籤 `?tag=`）

### 參考修法
- **`src/store.js`**：
  - 在 `createTask()` 將 `tags` 正規化：
    ```js
    const tags = Array.isArray(input.tags)
      ? input.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
      : [];
    ```
  - 在 `listTasks({ status, q, tag })` 加入不分大小寫過濾：
    ```js
    if (q && String(q).trim()) {
      const keyword = String(q).trim().toLowerCase();
      result = result.filter((t) => t.title.toLowerCase().includes(keyword));
    }
    if (tag && String(tag).trim()) {
      const targetTag = String(tag).trim().toLowerCase();
      result = result.filter((t) =>
        (t.tags || []).some((item) => String(item).toLowerCase() === targetTag)
      );
    }
    ```
- **`src/public/index.html` & `src/public/app.js`**：
  - 在 `.toolbar` 內新增 `<input id="search-input" type="search" placeholder="搜尋任務關鍵字..." />`（可選配 `id="tag-filter"`）。
  - 在 `app.js` 監聽 `search-input` 的 `input` 事件，更新 `state.q = e.target.value.trim()` 並呼叫 `fetchTasks()`。

---

## 3. `ISSUE-03` 標準修補要點（輸入驗證與 DOM XSS 防護）

### 參考修法
- **`src/store.js`**（`src/server.js` 已支援當回傳 `{ error: '...' }` 時自動回應 HTTP `400`！）：
  ```js
  const VALID_PRIORITIES = new Set(['low', 'medium', 'high']);
  const VALID_STATUSES = new Set(['todo', 'done']);

  function createTask(input = {}) {
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    if (title.length < 1 || title.length > 120) {
      return { error: 'Title must be between 1 and 120 characters' };
    }
    const priority = input.priority === undefined ? 'medium' : input.priority;
    if (!VALID_PRIORITIES.has(priority)) {
      return { error: 'Invalid priority' };
    }
    // ...建立並回傳 task
  }

  function updateTask(id, patch = {}) {
    const idx = tasks.findIndex((t) => t.id === String(id));
    if (idx === -1) return null;

    if (patch.title !== undefined) {
      const trimmed = typeof patch.title === 'string' ? patch.title.trim() : '';
      if (trimmed.length < 1 || trimmed.length > 120) {
        return { error: 'Title must be between 1 and 120 characters' };
      }
      patch = { ...patch, title: trimmed };
    }
    if (patch.priority !== undefined && !VALID_PRIORITIES.has(patch.priority)) {
      return { error: 'Invalid priority' };
    }
    if (patch.status !== undefined && !VALID_STATUSES.has(patch.status)) {
      return { error: 'Invalid status' };
    }
    // ...更新並回傳 updated
  }
  ```
- **`src/public/app.js`**（改用安全 DOM API `createElement` + `textContent`，徹底根除 `innerHTML` XSS）：
  ```js
  const mainDiv = document.createElement('div');
  mainDiv.className = 'task-main';

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'toggle-status';
  checkbox.dataset.id = task.id;
  checkbox.checked = task.status === 'done';

  const titleSpan = document.createElement('span');
  titleSpan.className = 'task-title';
  titleSpan.textContent = task.title;

  mainDiv.append(checkbox, titleSpan);
  for (const tag of task.tags || []) {
    const chip = document.createElement('span');
    chip.className = 'tag-chip';
    chip.textContent = `#${tag}`;
    mainDiv.appendChild(chip);
  }

  const badge = document.createElement('span');
  badge.className = `badge priority-${task.priority}`;
  badge.textContent = task.priority;

  li.append(mainDiv, badge);
  ```
