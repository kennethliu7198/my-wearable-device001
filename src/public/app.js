const state = {
  status: 'all',
  q: '',
  tag: ''
};

async function fetchStats() {
  const res = await fetch('/api/stats');
  const stats = await res.json();
  document.getElementById('stat-total').textContent = stats.total;
  document.getElementById('stat-todo').textContent = stats.todo;
  document.getElementById('stat-done').textContent = stats.done;
  document.getElementById('stat-high-pending').textContent = stats.highPriorityPending;
}

async function fetchTasks() {
  const params = new URLSearchParams();
  if (state.status && state.status !== 'all') params.set('status', state.status);
  if (state.q) params.set('q', state.q);
  if (state.tag) params.set('tag', state.tag);

  const res = await fetch(`/api/tasks?${params.toString()}`);
  const data = await res.json();
  renderTasks(data.tasks || []);
}

/**
 * 渲染任務清單
 * ⚠️ TODO [ISSUE-03]: 此處直接將未跳脫的 task.title 與標籤拼入 innerHTML，存在 DOM XSS 漏洞！
 */
function renderTasks(tasks) {
  const listEl = document.getElementById('task-list');
  listEl.replaceChildren();

  if (tasks.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent = '目前沒有符合條件的任務';
    listEl.appendChild(empty);
    return;
  }

  for (const task of tasks) {
    const li = document.createElement('li');
    li.className = `task-item ${task.status === 'done' ? 'done' : ''}`;

    const tagsHtml = (task.tags || [])
      .map((t) => `<span class="tag-chip">#${t}</span>`)
      .join('');

    li.innerHTML = `
      <div class="task-main">
        <input type="checkbox" class="toggle-status" data-id="${task.id}" ${task.status === 'done' ? 'checked' : ''} />
        <span class="task-title">${task.title}</span>
        ${tagsHtml}
      </div>
      <span class="badge priority-${task.priority}">${task.priority}</span>
    `;

    listEl.appendChild(li);
  }
}

async function refreshAll() {
  await Promise.all([fetchStats(), fetchTasks()]);
}

document.getElementById('task-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errorEl = document.getElementById('form-error');
  errorEl.hidden = true;

  const title = document.getElementById('task-title').value;
  const priority = document.getElementById('task-priority').value;
  const rawTags = document.getElementById('task-tags').value;
  const tags = rawTags
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const res = await fetch('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, priority, tags })
  });

  const data = await res.json();
  if (!res.ok) {
    errorEl.textContent = data.error || '新增任務失敗';
    errorEl.hidden = false;
    return;
  }

  e.target.reset();
  await refreshAll();
});

document.getElementById('task-list').addEventListener('change', async (e) => {
  if (!e.target.classList.contains('toggle-status')) return;
  const id = e.target.dataset.id;
  const status = e.target.checked ? 'done' : 'todo';

  await fetch(`/api/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
  await refreshAll();
});

document.querySelectorAll('.filter-btn').forEach((btn) => {
  btn.addEventListener('click', async () => {
    document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.status = btn.dataset.status;
    await fetchTasks();
  });
});

refreshAll();
