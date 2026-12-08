const test = require('node:test');
const assert = require('node:assert/strict');
const { createAppServer } = require('../src/server');

async function withServer(fn) {
  const { server, store } = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn({ baseUrl, store });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('Baseline 1: GET /api/health 回傳服務正常', async () => {
  await withServer(async ({ baseUrl }) => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
  });
});

test('Baseline 2: GET /api/tasks 回傳預設種子任務清單', async () => {
  await withServer(async ({ baseUrl }) => {
    const res = await fetch(`${baseUrl}/api/tasks`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.tasks));
    assert.equal(body.tasks.length, 4);
  });
});

test('Baseline 3: POST /api/tasks 與 PATCH /api/tasks/:id 基礎流程可運作', async () => {
  await withServer(async ({ baseUrl }) => {
    const createRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Baseline task', priority: 'medium', tags: ['demo'] })
    });
    assert.equal(createRes.status, 201);
    const { task } = await createRes.json();
    assert.equal(task.title, 'Baseline task');

    const patchRes = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'done' })
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.task.status, 'done');
  });
});

test('Baseline 4: GET / 可正常提供前端 index.html', async () => {
  await withServer(async ({ baseUrl }) => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /PulseBoard/);
  });
});
