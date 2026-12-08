#!/usr/bin/env node
/**
 * 視覺化實戰計分板 (Workshop Scoreboard)
 * 供學員與 Agent 隨時執行 `npm run check` 查看 4 道關卡解鎖進度
 */

const fs = require('node:fs');
const path = require('node:path');
const { createAppServer } = require('../src/server');

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const YELLOW = '\x1b[33m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

async function runChecks() {
  const results = [];
  const { server } = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Check 0: Baseline
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      const data = await res.json();
      if (res.status === 200 && data.ok === true) {
        results.push({
          name: 'Stage 0 — 基礎沙盒環境與 API 伺服器健康檢查',
          passed: true
        });
      } else {
        throw new Error('Health endpoint returned unexpected payload');
      }
    } catch (err) {
      results.push({
        name: 'Stage 0 — 基礎沙盒環境與 API 伺服器健康檢查',
        passed: false,
        hint: err.message
      });
    }

    // Check 1: ISSUE-01
    try {
      const html = await (await fetch(`${baseUrl}/`)).text();
      const match = html.match(/data-status="([^"]+)"[^>]*>\s*已完成/);
      if (!match) throw new Error('找不到前端「已完成」篩選按鈕');

      const filterRes = await fetch(`${baseUrl}/api/tasks?status=${encodeURIComponent(match[1])}`);
      const filterBody = await filterRes.json();
      if (!filterBody.tasks || filterBody.tasks.length < 1) {
        throw new Error(`點擊「已完成」(status=${match[1]}) 回傳 0 筆任務`);
      }

      const stats = await (await fetch(`${baseUrl}/api/stats`)).json();
      if (stats.highPriorityPending !== 1) {
        throw new Error(`highPriorityPending 應為 1（排除已完成任務），目前為 ${stats.highPriorityPending}`);
      }

      results.push({
        name: 'ISSUE-01 — 狀態篩選對齊與高優先級待辦統計修復 (Debugger)',
        passed: true
      });
    } catch (err) {
      results.push({
        name: 'ISSUE-01 — 狀態篩選對齊與高優先級待辦統計修復 (Debugger)',
        passed: false,
        hint: err.message
      });
    }

    // Check 2: ISSUE-02
    try {
      const qBody = await (await fetch(`${baseUrl}/api/tasks?q=PASEO`)).json();
      if (!qBody.tasks || qBody.tasks.length !== 2) {
        throw new Error(`GET /api/tasks?q=PASEO 預期回傳 2 筆，目前回傳 ${qBody.tasks ? qBody.tasks.length : 0} 筆`);
      }

      const tagBody = await (await fetch(`${baseUrl}/api/tasks?tag=URGENT`)).json();
      if (!tagBody.tasks || tagBody.tasks.length !== 1) {
        throw new Error(`GET /api/tasks?tag=URGENT 預期回傳 1 筆，目前回傳 ${tagBody.tasks ? tagBody.tasks.length : 0} 筆`);
      }

      const html = await (await fetch(`${baseUrl}/`)).text();
      if (!/id=["']search-input["']/.test(html)) {
        throw new Error('前端 index.html 尚未加入 id="search-input" 搜尋框');
      }

      results.push({
        name: 'ISSUE-02 — 關鍵字搜尋 (?q=) 與標籤過濾 (?tag=) (Coder)',
        passed: true
      });
    } catch (err) {
      results.push({
        name: 'ISSUE-02 — 關鍵字搜尋 (?q=) 與標籤過濾 (?tag=) (Coder)',
        passed: false,
        hint: err.message
      });
    }

    // Check 3: ISSUE-03
    try {
      const emptyRes = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: '   ', priority: 'low' })
      });
      if (emptyRes.status !== 400) {
        throw new Error(`空白標題 POST /api/tasks 應回傳 400，目前回傳 ${emptyRes.status}`);
      }

      const badPrioRes = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Valid', priority: 'invalid-prio' })
      });
      if (badPrioRes.status !== 400) {
        throw new Error(`非法 priority POST /api/tasks 應回傳 400，目前回傳 ${badPrioRes.status}`);
      }

      const badPatchRes = await fetch(`${baseUrl}/api/tasks/2`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'archived' })
      });
      if (badPatchRes.status !== 400) {
        throw new Error(`非法 status PATCH /api/tasks/:id 應回傳 400，目前回傳 ${badPatchRes.status}`);
      }

      const appJs = fs.readFileSync(path.join(__dirname, '../src/public/app.js'), 'utf8');
      const hasRawTitleInInnerHtml = /innerHTML\s*=\s*`[\s\S]*?\$\{\s*(?:task|t)\.title\s*\}`/.test(appJs);
      const usesDynamicInnerHtml = /innerHTML\s*=\s*`[\s\S]*?\$\{/.test(appJs);
      if (hasRawTitleInInnerHtml || (usesDynamicInnerHtml && !/&lt;/.test(appJs))) {
        throw new Error('前端 src/public/app.js 仍存在未跳脫的 innerHTML DOM XSS 風險');
      }

      results.push({
        name: 'ISSUE-03 — API 輸入驗證與前端 DOM XSS 資安修補 (Reviewer + Coder)',
        passed: true
      });
    } catch (err) {
      results.push({
        name: 'ISSUE-03 — API 輸入驗證與前端 DOM XSS 資安修補 (Reviewer + Coder)',
        passed: false,
        hint: err.message
      });
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`\n${CYAN}${BOLD}====================================================================${RESET}`);
  console.log(`${CYAN}${BOLD}  PulseBoard 多 Agent 實戰工作坊 — 闖關計分板 (Workshop Scoreboard)${RESET}`);
  console.log(`${CYAN}${BOLD}====================================================================${RESET}\n`);

  let passedCount = 0;
  for (const item of results) {
    if (item.passed) {
      passedCount++;
      console.log(`  ${GREEN}${BOLD}[PASS]${RESET} ${item.name}`);
    } else {
      console.log(`  ${RED}${BOLD}[FAIL]${RESET} ${item.name}`);
      console.log(`         ${YELLOW}↳ 待解鎖原因：${item.hint}${RESET}`);
    }
  }

  console.log(`\n${CYAN}--------------------------------------------------------------------${RESET}`);
  if (passedCount === results.length) {
    console.log(`  ${GREEN}${BOLD}恭喜通關！進度：${passedCount} / ${results.length} 全數通過！請執行 npm run test:all 做最終確認。${RESET}`);
  } else {
    console.log(`  ${BOLD}目前進度：${passedCount} / ${results.length} 通過${RESET}（請依 curriculum/ 講義指揮多 Agents 解鎖剩餘關卡）`);
  }
  console.log(`${CYAN}====================================================================${RESET}\n`);

  if (process.argv.includes('--strict') && passedCount !== results.length) {
    process.exitCode = 1;
  }
}

runChecks();
