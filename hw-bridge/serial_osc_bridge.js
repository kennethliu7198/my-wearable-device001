#!/usr/bin/env node
/**
 * serial_osc_bridge.js — 零依賴「實體硬體 ↔ 舞台軟體 & TouchDesigner OSC」三合一雙向橋接器
 *
 * 同時打通三件事（不需 npm install 任何外部套件！）：
 *   1. 接收實體硬體輸入：
 *      - 有線 USB Serial (--serial /dev/ttyACM0 或 COM3，115200 baud)
 *      - 無線 Wi-Fi UDP (預設 Port 9000，舞者穿戴鋰電池上台直連)
 *   2. 轉發標準二進位 OSC 1.0 封包 (預設 UDP 127.0.0.1:7000)：
 *      - TouchDesigner 直接新增 `OSC In CHOP` (Port 7000) 即可看到 /wearable/<id>/impactG、/flex、/btn
 *      - Max/MSP 直接使用 `[udpreceive 7000]` 即可接收
 *   3. 雙向互動舞台與反向控燈測試台 (預設 http://localhost:3200)：
 *      - 即時顯示硬體接線健康度與感測器波形
 *      - 點擊按鈕即可反向送出 JSON 指令回實體 ESP32-C3 點亮 WS2812B 燈條或觸發震動馬達！
 */

const http = require('node:http');
const dgram = require('node:dgram');
const fs = require('node:fs');
const { execSync, spawn } = require('node:child_process');
const { URL } = require('node:url');
const { scanSerialPorts } = require('./hw_doctor');

function padOscString(str) {
  const raw = Buffer.from(str, 'utf8');
  const padLen = 4 - (raw.length % 4);
  return Buffer.concat([raw, Buffer.alloc(padLen, 0)]);
}

/**
 * 將位址與浮點數陣列編碼為標準 OSC 1.0 二進位封包 (供 TouchDesigner / Max/MSP 直接讀取)
 */
function encodeOscMessage(address, floatArgs = []) {
  const addrBuf = padOscString(address);
  const typeTag = ',' + 'f'.repeat(floatArgs.length);
  const tagBuf = padOscString(typeTag);
  const valBuf = Buffer.alloc(floatArgs.length * 4);
  floatArgs.forEach((v, idx) => {
    valBuf.writeFloatBE(Number(v) || 0, idx * 4);
  });
  return Buffer.concat([addrBuf, tagBuf, valBuf]);
}

function createHardwareSoftwareBridge(options = {}) {
  const udpListenPort = options.udpPort ?? 9000;
  const oscTargetHost = options.oscHost ?? '127.0.0.1';
  const oscTargetPort = options.oscPort ?? 7000;

  const udpSocket = dgram.createSocket('udp4');
  const devices = new Map();
  const recentEvents = [];
  let lastUdpRemote = null;
  let serialWriter = null;
  let activeSerialPort = null;

  function recordEvent(direction, channel, summary) {
    recentEvents.unshift({
      ts: new Date().toISOString().slice(11, 23),
      direction,
      channel,
      summary
    });
    if (recentEvents.length > 25) recentEvents.pop();
  }

  function handleHardwareJsonLine(rawLine, sourceChannel = 'UDP', rinfo = null) {
    const trimmed = String(rawLine).trim();
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;

    let pkt;
    try {
      pkt = JSON.parse(trimmed);
    } catch {
      return null;
    }

    if (pkt.ack === 'PONG') {
      recordEvent('HW -> SW', sourceChannel, `收到硬體自檢回應 PONG (id=${pkt.id}, imuOk=${pkt.imuOk})`);
      return pkt;
    }

    const id = pkt.id || pkt.dancerId || 'c3-01';
    // 相容韌體舊欄位 g_val 與標準欄位 impactG
    const impactG = Number(pkt.impactG ?? pkt.g_val ?? 1.0);
    const flex = Number(pkt.flex ?? pkt.flexNorm ?? 0.0);
    const btn = Number(pkt.btn ?? 0);
    const imuOk = pkt.imuOk !== undefined ? Boolean(pkt.imuOk) : true;
    const rawAdc = pkt.rawAdc !== undefined ? Number(pkt.rawAdc) : Math.round(flex * 4095);
    const batMv = Number(pkt.batMv ?? pkt.batteryMv ?? 3880);

    if (rinfo) {
      lastUdpRemote = { address: rinfo.address, port: rinfo.port };
    }

    const state = {
      id,
      groupId: pkt.groupId !== undefined ? Number(pkt.groupId) : null,
      role: pkt.role || null,
      event: pkt.event !== undefined ? Number(pkt.event) : 0,
      sourceChannel,
      imuOk,
      impactG,
      flex,
      btn,
      rawAdc,
      batMv,
      bpm: pkt.bpm !== undefined ? Number(pkt.bpm) : null,
      beat: pkt.beat !== undefined ? Number(pkt.beat) : 0,
      bioState: pkt.bioState || null,
      emg: pkt.emg !== undefined ? Number(pkt.emg) : null,
      breath: pkt.breath !== undefined ? Number(pkt.breath) : null,
      gsr: pkt.gsr !== undefined ? Number(pkt.gsr) : null,
      gsrTouch: pkt.gsrTouch !== undefined ? Number(pkt.gsrTouch) : 0,
      burst:
        impactG >= 2.2 ||
        btn === 1 ||
        Number(pkt.beat) === 1 ||
        Number(pkt.gsrTouch) === 1 ||
        Number(pkt.event) === 1,
      updatedAtMs: Date.now()
    };
    devices.set(id, state);

    // 轉發標準 OSC 1.0 封包至 TouchDesigner / Max/MSP / PureData / Processing (UDP :7000)
    const oscChannels = [
      [`/wearable/${id}/impactG`, [impactG]],
      [`/wearable/${id}/flex`, [flex]],
      [`/wearable/${id}/btn`, [btn]]
    ];
    // 若帶有三大生理探測欄位，同步轉發 /bio/<id>/* OSC 通道！
    if (state.bpm !== null) oscChannels.push([`/bio/${id}/bpm`, [state.bpm]]);
    if (pkt.beat !== undefined) oscChannels.push([`/bio/${id}/beat`, [state.beat]]);
    if (state.emg !== null) oscChannels.push([`/bio/${id}/emg`, [state.emg]]);
    if (state.breath !== null) oscChannels.push([`/bio/${id}/breath`, [state.breath]]);
    if (state.gsr !== null) oscChannels.push([`/bio/${id}/gsr`, [state.gsr]]);
    if (pkt.gsrTouch !== undefined) oscChannels.push([`/bio/${id}/gsrTouch`, [state.gsrTouch]]);

    // 若為 ESP-NOW 雙人分組封包 (G<n>-A & G<n>-B)，自動計算雙人同步率與拋球事件 OSC！
    if (state.groupId !== null) {
      const gid = `G${state.groupId}`;
      if (state.event === 1) {
        oscChannels.push([`/duet/${gid}/throw`, [1.0]]);
        recordEvent('ESPNOW -> OSC', gid, `🌠 ${id} 揮臂拋出光球! (/duet/${gid}/throw)`);
      } else if (state.event === 2) {
        oscChannels.push([`/duet/${gid}/stomp`, [1.0]]);
        recordEvent('ESPNOW -> OSC', gid, `💥 ${id} 壓電踏步/觸碰衝擊波! (/duet/${gid}/stomp)`);
      }
      const partnerA = devices.get(`${gid}-A`);
      const partnerB = devices.get(`${gid}-B`);
      if (partnerA && partnerB) {
        const coherence = Math.max(0, 1 - Math.abs(partnerA.flex - partnerB.flex));
        const touchSync = partnerA.gsrTouch === 1 && partnerB.gsrTouch === 1 ? 1 : 0;
        oscChannels.push([`/duet/${gid}/coherence`, [coherence]]);
        oscChannels.push([`/duet/${gid}/touchSync`, [touchSync]]);
      }
    }

    for (const [addr, vals] of oscChannels) {
      const oscBuf = encodeOscMessage(addr, vals);
      udpSocket.send(oscBuf, oscTargetPort, oscTargetHost);
    }

    if (state.burst) {
      recordEvent(
        'HW -> OSC',
        `${sourceChannel} -> OSC:${oscTargetPort}`,
        `⚡ 動作觸發 /wearable/${id}/impactG = ${impactG.toFixed(2)}G (flex=${flex.toFixed(2)})`
      );
    }

    return state;
  }

  /**
   * 電腦軟體反向控制實體硬體（同時往 USB Serial 與最近連線的 Wi-Fi UDP 舞衣發送！）
   */
  function sendCommandToHardware(cmdObj) {
    const line = JSON.stringify(cmdObj) + '\n';
    const sentChannels = [];

    if (serialWriter) {
      try {
        serialWriter(line);
        sentChannels.push(`Serial(${activeSerialPort})`);
      } catch {
        // ignore write error if unplugged
      }
    }

    if (lastUdpRemote) {
      udpSocket.send(Buffer.from(line, 'utf8'), lastUdpRemote.port, lastUdpRemote.address);
      sentChannels.push(`UDP(${lastUdpRemote.address}:${lastUdpRemote.port})`);
    }

    const chLabel = sentChannels.length > 0 ? sentChannels.join(' + ') : 'Loopback (尚無實體板連線)';
    recordEvent('SW -> HW', chLabel, `下發硬體控制指令: ${line.trim()}`);
    return { ok: true, deliveredVia: sentChannels, command: cmdObj };
  }

  function attachSerialPort(portPath) {
    if (!portPath) return false;
    activeSerialPort = portPath;

    if (process.platform === 'win32') {
      const psScript = `
        $p = New-Object System.IO.Ports.SerialPort '${portPath}',115200,'None',8,'One'
        $p.Open()
        while ($p.IsOpen) {
          try {
            if ($p.BytesToRead -gt 0) { Write-Output $p.ReadLine() }
            if ([Console]::In.Peek() -ne -1) { $p.WriteLine([Console]::In.ReadLine()) }
          } catch {}
          Start-Sleep -Milliseconds 10
        }
      `;
      const child = spawn('powershell', ['-NoProfile', '-Command', psScript], {
        stdio: ['pipe', 'pipe', 'ignore']
      });
      let buf = '';
      child.stdout.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() || '';
        for (const l of lines) handleHardwareJsonLine(l, `USB:${portPath}`);
      });
      serialWriter = (line) => child.stdin.write(line);
      recordEvent('SYSTEM', `USB:${portPath}`, '已連接 Windows USB Serial 雙向通道 (115200 baud)');
      return true;
    }

    // Linux & macOS native zero-dependency serial I/O
    const flag = process.platform === 'darwin' ? '-f' : '-F';
    execSync(`stty ${flag} ${portPath} 115200 raw -echo`, { stdio: 'ignore' });
    const fd = fs.openSync(portPath, 'r+');
    const readStream = fs.createReadStream(null, { fd, autoClose: false });
    let buf = '';
    readStream.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const l of lines) handleHardwareJsonLine(l, `USB:${portPath}`);
    });
    serialWriter = (line) => fs.writeSync(fd, line);
    recordEvent('SYSTEM', `USB:${portPath}`, '已連接 USB Serial 雙向硬體通道 (115200 baud)');
    return true;
  }

  udpSocket.on('message', (msg, rinfo) => {
    const lines = msg.toString('utf8').split(/\r?\n/);
    for (const l of lines) {
      handleHardwareJsonLine(l, `WiFi-UDP:${rinfo.address}`, rinfo);
    }
  });

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && url.pathname === '/api/state') {
      const payload = JSON.stringify({
        serialPort: activeSerialPort,
        udpListenPort,
        oscTarget: `${oscTargetHost}:${oscTargetPort}`,
        devices: Array.from(devices.values()),
        recentEvents
      });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(payload);
    }

    if (req.method === 'POST' && url.pathname === '/api/command') {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        try {
          const cmd = JSON.parse(raw || '{}');
          const out = sendCommandToHardware(cmd);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(out));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: err.message }));
        }
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/sim-hardware') {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        const state = handleHardwareJsonLine(raw, 'Virtual-Breadboard');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ state }));
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(RENDER_BENCH_HTML(udpListenPort, oscTargetPort));
    }

    res.writeHead(404);
    res.end('Not Found');
  });

  async function start(httpPort = 3200) {
    await new Promise((resolve) => udpSocket.bind(udpListenPort, '0.0.0.0', resolve));
    await new Promise((resolve) => server.listen(httpPort, '127.0.0.1', resolve));
    return {
      httpPort: server.address().port,
      udpPort: udpSocket.address().port
    };
  }

  async function close() {
    await new Promise((resolve) => udpSocket.close(() => resolve()));
    await new Promise((resolve) => server.close(() => resolve()));
  }

  return {
    start,
    close,
    attachSerialPort,
    handleHardwareJsonLine,
    sendCommandToHardware,
    udpSocket
  };
}

function RENDER_BENCH_HTML(udpPort, oscPort) {
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <title>ESP32-C3 軟硬體雙向聯調工作台 (Serial + UDP ↔ TouchDesigner OSC)</title>
  <style>
    body { margin:0; padding:1.5rem; background:#0b1120; color:#f1f5f9; font-family:system-ui,sans-serif; }
    .wrap { max-width:980px; margin:0 auto; }
    .card { background:#162033; border:1px solid #293b5c; border-radius:12px; padding:1rem 1.2rem; margin-bottom:1rem; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(300px,1fr)); gap:1rem; }
    button { background:#38bdf8; color:#082f49; border:none; border-radius:6px; padding:0.55rem 0.9rem; font-weight:700; cursor:pointer; margin:0.25rem 0.25rem 0 0; }
    button.amber { background:#fbbf24; color:#1e1b18; }
    button.red { background:#f43f5e; color:#fff; }
    .badge { display:inline-block; padding:0.2rem 0.6rem; border-radius:99px; font-size:0.8rem; font-weight:700; }
    .live { background:rgba(16,185,129,0.2); color:#34d399; }
    .wait { background:rgba(251,191,36,0.2); color:#fbbf24; }
    .bar-bg { height:14px; background:#0b1120; border-radius:7px; overflow:hidden; margin-top:4px; }
    .bar-fill { height:100%; background:#38bdf8; transition:width 0.1s; }
    .log { background:#060a14; padding:0.75rem; border-radius:8px; font-family:monospace; font-size:0.82rem; max-height:200px; overflow-y:auto; }
  </style>
</head>
<body>
  <div class="wrap">
    <h2>🔌 ESP32-C3 軟硬體雙向聯調台（實體 USB Serial / Wi-Fi UDP:${udpPort} ↔ TouchDesigner OSC:${oscPort}）</h2>
    <div id="conn-banner" class="card">正在偵測硬體訊號...</div>

    <div class="grid">
      <div class="card">
        <h3>① 硬體 → 軟體（即時感測器進入電腦 & OSC）</h3>
        <div id="sensor-panel">尚無硬體封包（可插上燒好韌體的 ESP32-C3，或使用右方麵包板模擬滑桿測試通路）</div>
      </div>

      <div class="card">
        <h3>② 軟體 → 硬體（反向控制桌上 ESP32-C3 燈條與馬達）</h3>
        <p style="font-size:0.88rem;color:#94a3b8;">點擊按鈕會直接透過 USB Serial 與 Wi-Fi UDP 發送 JSON 指令給實體板子：</p>
        <button onclick="sendHw({cmd:'PING'})">發送硬體自檢 (PING)</button>
        <button onclick="sendHw({cmd:'CUE',r:0,g:230,b:255,vibeMs:0})">點亮實體燈條：青藍光</button>
        <button class="amber" onclick="sendHw({cmd:'CUE',r:255,g:150,b:20,vibeMs:150})">琥珀光 + 震動馬達 150ms</button>
        <button onclick="sendHw({cmd:'RECALIB_EMG'})">重跑 6 秒 EMG 肌電校正</button>
        <button class="red" onclick="sendHw({cmd:'BLACKOUT'})">舞台全暗急停 (BLACKOUT)</button>
        <hr style="border-color:#293b5c;margin:1rem 0;" />
        <strong style="font-size:0.85rem;">無板子時測試軟體與 Max/MSP · Processing · TouchDesigner OSC 通路：</strong><br/>
        <button onclick="simBreadboard({id:'c3-01',imuOk:true,impactG:1.02,flex:0.35,bpm:76,beat:1,emg:0.22,breath:0.65,gsr:0.18,gsrTouch:0})">模擬生理脈搏+深呼吸 (/bio/* OSC)</button>
        <button class="amber" onclick="simBreadboard({id:'c3-01',imuOk:true,impactG:2.75,flex:0.85,bpm:128,beat:1,emg:0.94,breath:0.9,gsr:0.82,gsrTouch:1})">模擬肌電爆發+雙人牽手共鳴!</button>
      </div>
    </div>

    <div class="card">
      <strong>雙向訊號即時紀錄（HW ↔ SW ↔ OSC:${oscPort}）</strong>
      <div id="event-log" class="log" style="margin-top:0.5rem;"></div>
    </div>
  </div>

  <script>
    async function sendHw(cmd) {
      await fetch('/api/command', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify(cmd)
      });
      refresh();
    }
    async function simBreadboard(payload) {
      await fetch('/api/sim-hardware', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify(payload)
      });
      refresh();
    }
    async function refresh() {
      const res = await fetch('/api/state');
      const s = await res.json();
      const banner = document.getElementById('conn-banner');
      banner.innerHTML = s.serialPort
        ? '<span class="badge live">🟢 已連接實體 USB Serial: ' + s.serialPort + '</span> ｜ 無線 UDP 監聽: :' + s.udpListenPort + ' ｜ TouchDesigner OSC 輸出: ' + s.oscTarget
        : '<span class="badge wait">🟡 等待 USB Serial (或直接由 Wi-Fi UDP :' + s.udpListenPort + ' 無線連入)</span> ｜ TouchDesigner OSC 輸出: ' + s.oscTarget;

      const panel = document.getElementById('sensor-panel');
      if (s.devices && s.devices.length > 0) {
        const d = s.devices[0];
        const gPct = Math.min(100, Math.round((d.impactG / 3.5) * 100));
        const fPct = Math.round(d.flex * 100);
        const bioHtml = (d.bpm !== null || d.emg !== null || d.breath !== null)
          ? '<hr style="border-color:#293b5c;margin:0.8rem 0;" />' +
            '<div>❤️ 心率 MAX30102 (/bio/' + d.id + '/bpm): <strong>' + (d.bpm ?? '-') + ' BPM</strong> ' + (d.beat ? '💓 BEAT!' : '') + (d.bioState ? ' <span style="color:#94a3b8;font-size:0.8rem;">[' + d.bioState + ']</span>' : '') + '</div>' +
            '<div style="margin-top:0.5rem;">💪 肌電 KIT0012 EMG (/bio/' + d.id + '/emg): <strong>' + Math.round((d.emg || 0) * 100) + '%</strong>' +
            '<div class="bar-bg"><div class="bar-fill" style="width:' + Math.round((d.emg || 0) * 100) + '%;background:#f43f5e"></div></div></div>' +
            '<div style="margin-top:0.5rem;">🌬️ 胸帶 FSR 呼吸波 (/bio/' + d.id + '/breath): <strong>' + Math.round((d.breath || 0) * 100) + '%</strong> ｜ 🖐️ 導電膠布膚電觸碰: <strong>' + (d.gsrTouch ? '✅ 共鳴接觸!' : Math.round((d.gsr || 0) * 100) + '%') + '</strong>' +
            '<div class="bar-bg"><div class="bar-fill" style="width:' + Math.round((d.breath || 0) * 100) + '%;background:#34d399"></div></div></div>'
          : '';
        panel.innerHTML =
          '<div><strong>裝置 ID:</strong> ' + d.id + ' (' + d.sourceChannel + ') ｜ <strong>MPU6050 I2C:</strong> ' + (d.imuOk ? '✅ 正常 (0x68)' : '❌ 未偵測到 (檢查 SDA=6/SCL=7)') + '</div>' +
          '<div style="margin-top:0.7rem;">揮臂力道 impactG: <strong>' + d.impactG.toFixed(2) + ' G</strong> ' + (d.burst ? '⚡ OSC BURST!' : '') +
          '<div class="bar-bg"><div class="bar-fill" style="width:' + gPct + '%;background:' + (d.burst ? '#fbbf24' : '#38bdf8') + '"></div></div></div>' +
          '<div style="margin-top:0.7rem;">彎曲分壓 flex (GPIO0 ADC=' + d.rawAdc + '): <strong>' + fPct + '%</strong>' +
          '<div class="bar-bg"><div class="bar-fill" style="width:' + fPct + '%"></div></div></div>' +
          bioHtml;
      }

      const logEl = document.getElementById('event-log');
      logEl.replaceChildren();
      for (const e of s.recentEvents || []) {
        const row = document.createElement('div');
        row.textContent = '[' + e.ts + '] [' + e.direction + '] (' + e.channel + ') ' + e.summary;
        logEl.appendChild(row);
      }
    }
    setInterval(refresh, 400);
    refresh();
  </script>
</body>
</html>`;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const serialIdx = args.indexOf('--serial');
  let portToUse = serialIdx >= 0 ? args[serialIdx + 1] : null;
  if (!portToUse && !args.includes('--no-serial')) {
    const detected = scanSerialPorts();
    if (detected.length > 0) portToUse = detected[0];
  }

  const httpPort = Number(process.env.BRIDGE_PORT || 3200);
  const oscPort = Number(process.env.OSC_PORT || 7000);
  const udpPort = Number(process.env.UDP_PORT || 9000);

  const bridge = createHardwareSoftwareBridge({ udpPort, oscPort });
  if (portToUse) {
    try {
      bridge.attachSerialPort(portToUse);
    } catch (err) {
      console.warn(`⚠️ 無法開啟序列埠 ${portToUse}: ${err.message}（仍持續監聽 Wi-Fi UDP :${udpPort}）`);
    }
  }

  bridge.start(httpPort).then(({ httpPort: hp }) => {
    console.log('====================================================================');
    console.log('  🔌 ESP32-C3 軟硬體雙向聯調橋接器已啟動！');
    console.log(`  • 網頁雙向測試與控燈台 : http://localhost:${hp}`);
    console.log(`  • 實體 USB Serial 通道 : ${portToUse || '未插入 (插入後可加 --serial 指定，或直接用 Wi-Fi UDP)'}`);
    console.log(`  • 無線穿戴 Wi-Fi UDP   : 0.0.0.0:${udpPort}`);
    console.log(`  • TouchDesigner OSC    : 127.0.0.1:${oscPort} (OSC In CHOP 設 Port ${oscPort})`);
    console.log('====================================================================');
  });
}

module.exports = { encodeOscMessage, createHardwareSoftwareBridge };
