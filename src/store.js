/**
 * PulseBoard In-Memory Task Store
 * 零外部依賴資料層（內含工作坊預設考題：ISSUE-01、ISSUE-02、ISSUE-03）
 */

const INITIAL_TASKS = [
  {
    id: '1',
    title: '完成 Paseo Daemon 環境連線與 Provider 檢查',
    priority: 'high',
    status: 'done',
    tags: ['paseo', 'setup'],
    createdAt: '2026-12-08T09:00:00.000Z'
  },
  {
    id: '2',
    title: '修復看板已完成狀態篩選與統計數字異常',
    priority: 'high',
    status: 'todo',
    tags: ['urgent', 'bugfix'],
    createdAt: '2026-12-08T09:15:00.000Z'
  },
  {
    id: '3',
    title: '實作 Paseo Worktree 平行開發關鍵字搜尋與標籤過濾',
    priority: 'medium',
    status: 'todo',
    tags: ['paseo', 'feature'],
    createdAt: '2026-12-08T09:30:00.000Z'
  },
  {
    id: '4',
    title: '執行跨模型唯讀資安審查與 XSS 修補',
    priority: 'low',
    status: 'todo',
    tags: ['security', 'frontend'],
    createdAt: '2026-12-08T09:45:00.000Z'
  }
];

function createStore(seed = INITIAL_TASKS) {
  let tasks = seed.map((t) => ({ ...t, tags: Array.isArray(t.tags) ? [...t.tags] : [] }));
  let nextId = tasks.length + 1;

  /**
   * 列出任務清單
   * TODO [ISSUE-01]: 前端點擊「已完成」時傳入的 status 值與資料層不一致
   * TODO [ISSUE-02]: 尚未支援 q (關鍵字) 與 tag (標籤) 不分大小寫過濾
   */
  function listTasks(filters = {}) {
    const { status } = filters;
    let result = [...tasks];

    if (status && status !== 'all') {
      result = result.filter((t) => t.status === status);
    }

    return result;
  }

  /**
   * 計算看板統計摘要
   * TODO [ISSUE-01]: highPriorityPending 誤將已完成的任務也計算進去
   */
  function getStats() {
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === 'done').length;
    const todo = tasks.filter((t) => t.status === 'todo').length;
    const highPriorityPending = tasks.filter((t) => t.priority === 'high').length;

    return {
      total,
      todo,
      done,
      highPriorityPending
    };
  }

  /**
   * 新增任務
   * TODO [ISSUE-02]: 支援 tags 陣列正規化
   * TODO [ISSUE-03]: 缺少 title 長度/空白驗證與 priority 白名單驗證
   */
  function createTask(input = {}) {
    const task = {
      id: String(nextId++),
      title: input.title ?? '',
      priority: input.priority || 'medium',
      status: 'todo',
      tags: Array.isArray(input.tags) ? input.tags : [],
      createdAt: new Date().toISOString()
    };
    tasks.push(task);
    return task;
  }

  /**
   * 更新任務狀態或屬性
   * TODO [ISSUE-03]: 缺少 status / priority / title 合法性驗證
   */
  function updateTask(id, patch = {}) {
    const idx = tasks.findIndex((t) => t.id === String(id));
    if (idx === -1) return null;

    const current = tasks[idx];
    const updated = {
      ...current,
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {})
    };
    tasks[idx] = updated;
    return updated;
  }

  function reset() {
    tasks = seed.map((t) => ({ ...t, tags: Array.isArray(t.tags) ? [...t.tags] : [] }));
    nextId = tasks.length + 1;
  }

  return {
    listTasks,
    getStats,
    createTask,
    updateTask,
    reset
  };
}

module.exports = {
  INITIAL_TASKS,
  createStore
};
