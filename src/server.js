const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { createStore } = require('./store');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 64 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function createAppServer(store = createStore()) {
  const publicDir = path.join(__dirname, 'public');

  const server = http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    // 1. Health Check
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, service: 'pulseboard' });
    }

    // 2. Stats Endpoint
    if (req.method === 'GET' && pathname === '/api/stats') {
      return sendJson(res, 200, store.getStats());
    }

    // 3. List Tasks (TODO [ISSUE-02]: 將 q 與 tag 查詢參數傳遞給 store.listTasks)
    if (req.method === 'GET' && pathname === '/api/tasks') {
      const status = parsedUrl.searchParams.get('status') || 'all';
      const q = parsedUrl.searchParams.get('q') || '';
      const tag = parsedUrl.searchParams.get('tag') || '';
      const tasks = store.listTasks({ status, q, tag });
      return sendJson(res, 200, { tasks });
    }

    // 4. Create Task
    if (req.method === 'POST' && pathname === '/api/tasks') {
      try {
        const body = await readJsonBody(req);
        const created = store.createTask(body);
        if (created && created.error) {
          return sendJson(res, 400, { error: created.error });
        }
        return sendJson(res, 201, { task: created });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // 5. Update Task
    const patchMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
    if (req.method === 'PATCH' && patchMatch) {
      try {
        const body = await readJsonBody(req);
        const updated = store.updateTask(patchMatch[1], body);
        if (!updated) {
          return sendJson(res, 404, { error: 'Task not found' });
        }
        if (updated.error) {
          return sendJson(res, 400, { error: updated.error });
        }
        return sendJson(res, 200, { task: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // 6. Static Frontend Files
    if (req.method === 'GET') {
      const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const safePath = path.normalize(path.join(publicDir, relPath));
      if (!safePath.startsWith(publicDir)) {
        return sendJson(res, 403, { error: 'Forbidden' });
      }
      if (fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
        const ext = path.extname(safePath);
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        return fs.createReadStream(safePath).pipe(res);
      }
    }

    return sendJson(res, 404, { error: 'Not found' });
  });

  return { server, store };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const { server } = createAppServer();
  server.listen(port, () => {
    console.log(`PulseBoard server listening on http://localhost:${port}`);
  });
}

module.exports = { createAppServer };
