const test = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const { analyzeFrames } = require('../hw-bridge/hw_doctor');
const { encodeOscMessage, createHardwareSoftwareBridge } = require('../hw-bridge/serial_osc_bridge');

test('HW-Doctor: 能精準診斷 I2C 接反、ADC 少接分壓電阻浮接、韌體 delay 過慢與軟硬體欄位不一致', () => {
  const faultFrames = [
    { id: 'c3-01', imuOk: false, g_val: 1.0, rawAdc: 4095 },
    { id: 'c3-01', imuOk: false, g_val: 1.0, rawAdc: 2 },
    { id: 'c3-01', imuOk: false, g_val: 1.0, rawAdc: 4090 },
    { id: 'c3-01', imuOk: false, g_val: 1.0, rawAdc: 0 }
  ];
  const report = analyzeFrames(faultFrames, { port: '/dev/ttyACM0', avgIntervalMs: 240 });
  assert.equal(report.healthy, false);

  const layers = report.findings.map((f) => f.layer);
  assert.ok(layers.includes('HARDWARE_WIRING_I2C'));
  assert.ok(layers.includes('HARDWARE_WIRING_ADC'));
  assert.ok(layers.includes('FIRMWARE_TIMING'));
  assert.ok(layers.includes('SOFTWARE_CONTRACT_MISMATCH'));
});

test('HW-Doctor (115-1 三大生理感測): 能診斷 MAX30102 漏光偽影、KIT0012 肌電參考電極飽和與胸帶 FSR 綁太緊', () => {
  const bioFaultFrames = [
    { id: 'c3-01', irRaw: 12000, bpm: 240, emgRaw: 4095, breathAdc: 4015 },
    { id: 'c3-01', irRaw: 9500, bpm: 0, emgRaw: 4092, breathAdc: 4020 },
    { id: 'c3-01', irRaw: 14000, bpm: 235, emgRaw: 4095, breathAdc: 4008 },
    { id: 'c3-01', irRaw: 10500, bpm: 0, emgRaw: 4090, breathAdc: 4012 }
  ];
  const report = analyzeFrames(bioFaultFrames, { port: '/dev/ttyACM0', avgIntervalMs: 40 });
  assert.equal(report.healthy, false);
  const layers = report.findings.map((f) => f.layer);
  assert.ok(layers.includes('BIO_PPG_MAX30102'));
  assert.ok(layers.includes('BIO_EMG_KIT0012'));
  assert.ok(layers.includes('BIO_BREATH_FSR'));
});

test('OSC Encoder: 產出符合 TouchDesigner / Max/MSP 規範的 4-byte 對齊二進位 OSC 封包', () => {
  const buf = encodeOscMessage('/wearable/c3-01/impactG', [2.5]);
  assert.equal(buf.length % 4, 0);
  assert.ok(buf.subarray(0, 24).toString('utf8').startsWith('/wearable/c3-01/impactG'));
  const floatVal = buf.readFloatBE(buf.length - 4);
  assert.equal(floatVal, 2.5);
});

test('End-to-End 軟硬體雙向閉環：ESP32-C3 硬體封包 -> 橋接器 -> TouchDesigner OSC & 電腦反向控燈回傳硬體', async () => {
  // 1. 建立模擬 TouchDesigner OSC In CHOP 的 UDP 接收端
  const tdOscSocket = dgram.createSocket('udp4');
  const receivedOsc = [];
  tdOscSocket.on('message', (msg) => receivedOsc.push(msg));
  await new Promise((r) => tdOscSocket.bind(0, '127.0.0.1', r));
  const oscPort = tdOscSocket.address().port;

  // 2. 啟動軟硬體橋接器 (動態分配連接埠)
  const bridge = createHardwareSoftwareBridge({ udpPort: 0, oscPort });
  const { httpPort, udpPort } = await bridge.start(0);

  // 3. 建立模擬實體 ESP32-C3 的雙向 UDP 節點
  const esp32Socket = dgram.createSocket('udp4');
  const commandsReceivedByEsp32 = [];
  esp32Socket.on('message', (msg) => commandsReceivedByEsp32.push(msg.toString('utf8').trim()));
  await new Promise((r) => esp32Socket.bind(0, '127.0.0.1', r));

  try {
    // A. 硬體 -> 軟體 -> TouchDesigner / Max/MSP OSC (含三大生理通道)
    const hwLine = JSON.stringify({
      id: 'c3-01',
      imuOk: true,
      impactG: 2.75,
      flex: 0.65,
      btn: 1,
      bpm: 84,
      beat: 1,
      emg: 0.72,
      breath: 0.55,
      gsr: 0.31,
      gsrTouch: 1
    });
    await new Promise((resolve) =>
      esp32Socket.send(Buffer.from(hwLine + '\n'), udpPort, '127.0.0.1', resolve)
    );

    // 等待 UDP 傳遞
    await new Promise((r) => setTimeout(r, 80));
    assert.ok(receivedOsc.length >= 8, 'Max/MSP & TouchDesigner 應同時收到姿態與三大生理 OSC 通道');

    const impactPacket = receivedOsc.find((b) => b.toString('utf8').includes('impactG'));
    assert.ok(impactPacket);
    assert.ok(Math.abs(impactPacket.readFloatBE(impactPacket.length - 4) - 2.75) < 0.001);

    const bpmPacket = receivedOsc.find((b) => b.toString('utf8').includes('/bio/c3-01/bpm'));
    assert.ok(bpmPacket, '應收到 /bio/c3-01/bpm OSC 封包');
    assert.ok(Math.abs(bpmPacket.readFloatBE(bpmPacket.length - 4) - 84.0) < 0.001);

    const emgPacket = receivedOsc.find((b) => b.toString('utf8').includes('/bio/c3-01/emg'));
    assert.ok(emgPacket, '應收到 /bio/c3-01/emg OSC 封包');
    assert.ok(Math.abs(emgPacket.readFloatBE(emgPacket.length - 4) - 0.72) < 0.001);

    const breathPacket = receivedOsc.find((b) => b.toString('utf8').includes('/bio/c3-01/breath'));
    assert.ok(breathPacket, '應收到 /bio/c3-01/breath OSC 封包');

    // A2. 測試雙人 ESP-NOW (G1-A & G1-B) 透過舞台 USB 接收盒進入橋接器，自動產出 /duet/G1/throw 與 /duet/G1/coherence！
    bridge.handleHardwareJsonLine(
      JSON.stringify({ id: 'G1-A', groupId: 1, role: 'A', event: 1, impactG: 2.6, flex: 0.7, gsrTouch: 1 }),
      'USB:StageDongle'
    );
    bridge.handleHardwareJsonLine(
      JSON.stringify({ id: 'G1-B', groupId: 1, role: 'B', event: 0, impactG: 1.1, flex: 0.65, gsrTouch: 1 }),
      'USB:StageDongle'
    );
    await new Promise((r) => setTimeout(r, 80));

    const throwPkt = receivedOsc.find((b) => b.toString('utf8').includes('/duet/G1/throw'));
    assert.ok(throwPkt, '應收到雙人拋球 /duet/G1/throw OSC 事件');
    const cohPkt = receivedOsc.find((b) => b.toString('utf8').includes('/duet/G1/coherence'));
    assert.ok(cohPkt, '應收到雙人同步率 /duet/G1/coherence OSC 通道');
    assert.ok(cohPkt.readFloatBE(cohPkt.length - 4) > 0.9, '兩人彎曲/呼吸相近時同步率應 > 0.9');

    // B. 舞台軟體 -> 橋接器 -> 反向點亮實體 ESP32-C3 燈條與震動馬達
    const cueRes = await fetch(`http://127.0.0.1:${httpPort}/api/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cmd: 'CUE', r: 255, g: 160, b: 20, vibeMs: 120 })
    });
    assert.equal(cueRes.status, 200);

    await new Promise((r) => setTimeout(r, 80));
    assert.equal(commandsReceivedByEsp32.length, 1, '實體 ESP32-C3 應收到電腦反向送回的控燈指令');
    const parsedCmd = JSON.parse(commandsReceivedByEsp32[0]);
    assert.equal(parsedCmd.cmd, 'CUE');
    assert.equal(parsedCmd.r, 255);
    assert.equal(parsedCmd.vibeMs, 120);
  } finally {
    await new Promise((r) => esp32Socket.close(() => r()));
    await new Promise((r) => tdOscSocket.close(() => r()));
    await bridge.close();
  }
});
