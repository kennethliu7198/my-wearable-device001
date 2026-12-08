const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { auditEsp32C3Firmware } = require('../scripts/wearable-scoreboard');
const { createStageBridge, createStageServer } = require('../wearable-esp32c3/simulator/stage-bridge');

test('Wearable Baseline: StageLink 上位機伺服器與 3 位預設舞者狀態啟動正常', async () => {
  const { server } = createStageServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/dancers`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.dancers.length, 3);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('WEAR-01 & WEAR-02: ESP32-C3 韌體通過腳位白名單、電流限制、零阻塞與 OTA 舞台容錯審查', () => {
  const inoPath = path.join(__dirname, '../wearable-esp32c3/firmware/pulse_sleeve_c3/pulse_sleeve_c3.ino');
  const raw = fs.readFileSync(inoPath, 'utf8');
  const { wear01Errors, wear02Errors } = auditEsp32C3Firmware(raw);
  assert.deepEqual(wear01Errors, [], `WEAR-01 仍有硬體安全錯誤: ${wear01Errors.join('; ')}`);
  assert.deepEqual(wear02Errors, [], `WEAR-02 仍有舞台容錯錯誤: ${wear02Errors.join('; ')}`);
});

test('WEAR-03: 上位機辨識揮臂爆發、低電量/弱訊號與開演前 Pre-Show Go/No-Go 巡檢', () => {
  const bridge = createStageBridge();
  const baseNow = Date.now();

  // 初始全員健康 -> ready: true
  const initialCheck = bridge.runPreShowCheck(baseNow);
  assert.equal(initialCheck.ready, true);
  assert.equal(initialCheck.warnings.length, 0);

  // 送入爆發手勢 + 低電量 + 弱訊號
  const updated = bridge.ingestTelemetry(
    { dancerId: 'dancer-01', impactG: 2.75, batteryMv: 3500, rssi: -82 },
    baseNow + 100
  );
  assert.equal(updated.gestureTriggered, true);
  assert.equal(updated.lowBattery, true);
  assert.equal(updated.weakSignal, true);

  const failedCheck = bridge.runPreShowCheck(baseNow + 200);
  assert.equal(failedCheck.ready, false);
  assert.ok(failedCheck.warnings.length >= 2);

  // 模擬超過 3000ms 未回報 -> 離線告警
  const offlineCheck = bridge.runPreShowCheck(baseNow + 5000);
  assert.equal(offlineCheck.ready, false);
  assert.ok(offlineCheck.warnings.some((w) => /offline/i.test(w)));
});
