const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

const DEFAULT_DANCERS = [
  {
    dancerId: 'dancer-01',
    role: '獨舞領舞 (PulseSleeve 右袖甲)',
    impactG: 1.05,
    flexNorm: 0.25,
    bpm: 96,
    batteryMv: 3920,
    rssi: -58,
    mode: 'STAGE_SYNC'
  },
  {
    dancerId: 'dancer-02',
    role: '雙人共鳴 A (DuoSync 光核胸章)',
    impactG: 1.12,
    flexNorm: 0.4,
    bpm: 108,
    batteryMv: 3810,
    rssi: -63,
    mode: 'STAGE_SYNC'
  },
  {
    dancerId: 'dancer-03',
    role: '雙人共鳴 B (DuoSync 導電布手套)',
    impactG: 0.98,
    flexNorm: 0.6,
    bpm: 110,
    batteryMv: 3740,
    rssi: -67,
    mode: 'STAGE_SYNC'
  }
];

function createStageBridge(seed = DEFAULT_DANCERS) {
  const dancers = new Map();
  let currentCue = 'CUE_BREATHE';
  const oscLog = [];

  const initNow = Date.now();
  for (const d of seed) {
    dancers.set(d.dancerId, {
      ...d,
      gestureTriggered: false,
      lowBattery: false,
      weakSignal: false,
      lastSeenMs: initNow
    });
  }

  /**
   * 接收並正規化來自舞者 ESP32-C3 的遙測封包
   * TODO [WEAR-03]:
   *   1. impactG >= 2.2 時設定 gestureTriggered: true（否則 false）
   *   2. batteryMv < 3600 時設定 lowBattery: true（否則 false）
   *   3. rssi < -75 時設定 weakSignal: true（否則 false）
   */
  function ingestTelemetry(packet = {}, now = Date.now()) {
    const dancerId = packet.dancerId || packet.id;
    if (!dancerId) return { error: 'Missing dancerId' };

    const prev = dancers.get(dancerId) || {
      dancerId,
      role: 'Wearable Node',
      impactG: 1.0,
      flexNorm: 0,
      bpm: 80,
      batteryMv: 3800,
      rssi: -60,
      mode: 'STAGE_SYNC'
    };

    const impactG = packet.impactG !== undefined ? Number(packet.impactG) : prev.impactG;
    const flexNorm = packet.flexNorm !== undefined ? Number(packet.flexNorm) : prev.flexNorm;
    const bpm = packet.bpm !== undefined ? Number(packet.bpm) : prev.bpm;
    const batteryMv = packet.batteryMv !== undefined ? Number(packet.batteryMv) : prev.batteryMv;
    const rssi = packet.rssi !== undefined ? Number(packet.rssi) : prev.rssi;
    const mode = packet.mode || prev.mode;

    const updated = {
      ...prev,
      dancerId,
      impactG,
      flexNorm,
      bpm,
      batteryMv,
      rssi,
      mode,
      gestureTriggered: false,
      lowBattery: false,
      weakSignal: false,
      lastSeenMs: now
    };

    dancers.set(dancerId, updated);

    if (impactG >= 2.2) {
      oscLog.unshift({
        ts: new Date(now).toISOString(),
        address: `/stage/${dancerId}/impact`,
        args: [Number(impactG.toFixed(2)), Number(flexNorm.toFixed(2))]
      });
      if (oscLog.length > 20) oscLog.pop();
    }

    return updated;
  }

  function listDancers(now = Date.now()) {
    return Array.from(dancers.values()).map((d) => {
      const offline = now - d.lastSeenMs > 3000;
      return {
        ...d,
        offline,
        effectiveMode: offline ? 'MODE_LOCAL_AUTONOMOUS' : d.mode
      };
    });
  }

  /**
   * 開演前 5 分鐘 Go/No-Go 自動巡檢
   * TODO [WEAR-03]: 檢查全體舞者是否有 offline (>3000ms)、lowBattery (<3600mV) 或 weakSignal (<-75dBm)
   */
  function runPreShowCheck(now = Date.now()) {
    return {
      ready: false,
      dancerCount: dancers.size,
      warnings: ['TODO [WEAR-03]: Pre-show check not implemented yet']
    };
  }

  function setCue(cue) {
    currentCue = cue;
    oscLog.unshift({
      ts: new Date().toISOString(),
      address: '/stage/director/cue',
      args: [cue]
    });
    if (oscLog.length > 20) oscLog.pop();
    return { currentCue };
  }

  return {
    ingestTelemetry,
    listDancers,
    runPreShowCheck,
    setCue,
    getState: (now = Date.now()) => ({
      currentCue,
      dancers: listDancers(now),
      oscLog
    })
  };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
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

function createStageServer(bridge = createStageBridge()) {
  const publicDir = path.join(__dirname, 'public');

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, service: 'wearable-stage-bridge' });
    }

    if (req.method === 'GET' && url.pathname === '/api/dancers') {
      return sendJson(res, 200, bridge.getState());
    }

    if (req.method === 'GET' && url.pathname === '/api/preshow-check') {
      return sendJson(res, 200, bridge.runPreShowCheck());
    }

    if (req.method === 'POST' && url.pathname === '/api/telemetry') {
      try {
        const body = await readJson(req);
        const result = bridge.ingestTelemetry(body);
        if (result.error) return sendJson(res, 400, result);
        return sendJson(res, 200, { dancer: result });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/cue') {
      try {
        const body = await readJson(req);
        return sendJson(res, 200, bridge.setCue(body.cue || 'CUE_BREATHE'));
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      const htmlPath = path.join(publicDir, 'index.html');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(htmlPath).pipe(res);
    }

    return sendJson(res, 404, { error: 'Not found' });
  });

  return { server, bridge };
}

if (require.main === module) {
  const port = Number(process.env.STAGE_PORT || process.env.PORT || 3100);
  const { server, bridge } = createStageServer();

  // 模擬背景舞者微幅呼吸感測更新（若某舞者被模擬斷線則暫停餵資料）
  const pausedDancers = new Set();
  server.on('request', (req) => {
    if (req.url === '/api/sim/drop-dancer03' && req.method === 'POST') {
      pausedDancers.add('dancer-03');
    } else if (req.url === '/api/sim/restore-dancer03' && req.method === 'POST') {
      pausedDancers.delete('dancer-03');
    }
  });

  setInterval(() => {
    for (const d of bridge.listDancers()) {
      if (pausedDancers.has(d.dancerId)) continue;
      if (Date.now() - d.lastSeenMs > 3000) continue;
      const jitter = (Math.random() - 0.5) * 0.12;
      bridge.ingestTelemetry({
        dancerId: d.dancerId,
        impactG: Math.max(0.85, Math.min(1.4, 1.02 + jitter)),
        flexNorm: d.flexNorm,
        bpm: d.bpm,
        batteryMv: d.batteryMv,
        rssi: d.rssi,
        mode: 'STAGE_SYNC'
      });
    }
  }, 800);

  server.listen(port, () => {
    console.log(`StageLink Wearable Director Console running at http://localhost:${port}`);
  });
}

module.exports = { createStageBridge, createStageServer };
