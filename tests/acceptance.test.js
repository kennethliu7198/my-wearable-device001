const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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

test('ISSUE-01: 已完成狀態篩選前後端對齊，且 highPriorityPending 僅統計未完成高優先任務', async () => {
  await withServer(async ({ baseUrl }) => {
    // 檢查前端「已完成」按鈕送出的 data-status 能實際從後端取回 done 任務
    const html = await (await fetch(`${baseUrl}/`)).text();
    const match = html.match(/data-status="([^"]+)"[^>]*>\s*已完成/);
    assert.ok(match, 'index.html 應保留已完成篩選按鈕');
    const doneFilterValue = match[1];

    const filterRes = await fetch(`${baseUrl}/api/tasks?status=${encodeURIComponent(doneFilterValue)}`);
    assert.equal(filterRes.status, 200);
    const filterBody = await filterRes.json();
    assert.ok(filterBody.tasks.length >= 1, `使用前端狀態參數 status=${doneFilterValue} 應能查到已完成任務`);
    assert.ok(filterBody.tasks.every((t) => t.status === 'done'));

    // 檢查 highPriorityPending 僅計算未完成 (status !== 'done') 的高優先級任務
    // 預設種子資料有 2 筆 high，其中 id=1 為 done，id=2 為 todo，因此應為 1
    const statsRes = await fetch(`${baseUrl}/api/stats`);
    const stats = await statsRes.json();
    assert.equal(stats.highPriorityPending, 1, '已完成的高優先級任務不應計入 highPriorityPending');
  });
});

test('ISSUE-02: 支援不分大小寫的關鍵字 (?q=) 與標籤 (?tag=) 組合過濾及前端 #search-input', async () => {
  await withServer(async ({ baseUrl }) => {
    const qRes = await fetch(`${baseUrl}/api/tasks?q=PASEO`);
    assert.equal(qRes.status, 200);
    const qBody = await qRes.json();
    assert.equal(qBody.tasks.length, 2, '?q=PASEO 應不分大小寫匹配兩筆標題含 Paseo 的任務');

    const tagRes = await fetch(`${baseUrl}/api/tasks?tag=URGENT`);
    assert.equal(tagRes.status, 200);
    const tagBody = await tagRes.json();
    assert.equal(tagBody.tasks.length, 1, '?tag=URGENT 應不分大小寫匹配含 urgent 標籤的任務');

    // 新增含大寫與空白標籤的任務後，應能用小寫標籤查詢到
    const createRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Multi-Agent Committee Review',
        priority: 'high',
        tags: [' Committee ', 'MCP']
      })
    });
    assert.equal(createRes.status, 201);

    const comboRes = await fetch(`${baseUrl}/api/tasks?status=todo&q=committee&tag=mcp`);
    const comboBody = await comboRes.json();
    assert.equal(comboBody.tasks.length, 1);

    // 檢查前端是否已加入 id="search-input"
    const html = await (await fetch(`${baseUrl}/`)).text();
    assert.match(html, /id=["']search-input["']/, 'index.html 應包含 id="search-input" 搜尋輸入框');
  });
});

test('ISSUE-03: 後端 API 阻擋非法輸入 (HTTP 400) 且前端移除未跳脫的 innerHTML XSS 風險', async () => {
  await withServer(async ({ baseUrl }) => {
    // 1. 空白標題 -> 400
    const emptyTitleRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ', priority: 'low' })
    });
    assert.equal(emptyTitleRes.status, 400, '空白標題應回傳 400');

    // 2. 超長標題 (>120 字) -> 400
    const longTitleRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'A'.repeat(121), priority: 'low' })
    });
    assert.equal(longTitleRes.status, 400, '超過 120 字元標題應回傳 400');

    // 3. 非法 priority -> 400
    const badPriorityRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Valid Title', priority: 'super-critical' })
    });
    assert.equal(badPriorityRes.status, 400, '非法 priority 應回傳 400');

    // 4. PATCH 非法 status -> 400
    const badStatusRes = await fetch(`${baseUrl}/api/tasks/2`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'archived' })
    });
    assert.equal(badStatusRes.status, 400, 'PATCH 非法 status 應回傳 400');

    // 5. 前端 XSS 防護檢查
    const appJs = fs.readFileSync(path.join(__dirname, '../src/public/app.js'), 'utf8');
    const hasRawTitleInInnerHtml = /innerHTML\s*=\s*`[\s\S]*?\$\{\s*(?:task|t)\.title\s*\}`/.test(appJs);
    assert.equal(hasRawTitleInInnerHtml, false, 'app.js 不可將未跳脫的 task.title 直接拼入 innerHTML');

    const usesDynamicInnerHtml = /innerHTML\s*=\s*`[\s\S]*?\$\{/.test(appJs);
    if (usesDynamicInnerHtml) {
      assert.match(appJs, /&lt;/, '若仍使用 innerHTML 樣板字串，必須實作 HTML 字元跳脫 (&lt;)');
    }
  });
});
