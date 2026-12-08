#!/usr/bin/env node
/**
 * 穿戴裝置表演 × ESP32-C3 自動審查計分板 (Wearable Stage Scoreboard)
 * 執行 `npm run check:wearable` 自動檢查 C3 韌體硬體安全、非阻塞 OTA 容錯與上位機巡檢
 */

const fs = require('node:fs');
const path = require('node:path');
const { createStageBridge, createStageServer } = require('../wearable-esp32c3/simulator/stage-bridge');

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const YELLOW = '\x1b[33m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

function stripCppComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
}

function auditEsp32C3Firmware(rawIno) {
  const code = stripCppComments(rawIno);
  const wear01Errors = [];
  const wear02Errors = [];

  // --- WEAR-01: ESP32-C3 Pinout, Peripheral & LiPo Power Safety ---
  const pinMatches = [
    ...code.matchAll(/#define\s+([A-Z0-9_]*PIN[A-Z0-9_]*)\s+(\d+)/g),
    ...code.matchAll(/const\s+(?:int|uint8_t)\s+([A-Za-z0-9_]*[Pp]in[A-Za-z0-9_]*)\s*=\s*(\d+)/g)
  ];

  const validC3Pins = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 20, 21]);
  for (const m of pinMatches) {
    const name = m[1];
    const pin = Number(m[2]);
    if (pin >= 22 || (pin > 10 && pin < 18)) {
      wear01Errors.push(`${name}=${pin} 在 ESP32-C3 晶片上不存在（舊版 ESP32 腳位幻覺）`);
    } else if (pin === 18 || pin === 19) {
      wear01Errors.push(`${name}=${pin} 佔用了 ESP32-C3 原生 USB CDC (GPIO18/19)`);
    } else if (pin === 9) {
      wear01Errors.push(`${name}=9 使用了 Strapping Pin GPIO9，外部拉低將導致開機卡在燒錄模式`);
    } else if (!validC3Pins.has(pin)) {
      wear01Errors.push(`${name}=${pin} 非建議安全腳位`);
    }
  }

  if (/\btouchRead\s*\(/.test(code)) {
    wear01Errors.push('呼叫了 touchRead()，但 ESP32-C3 無硬體電容觸控周邊（請改用分壓 analogRead 或外部觸控 IC）');
  }

  if (!/Wire\.begin\s*\(\s*[^)\s]+\s*,/.test(code)) {
    wear01Errors.push('Wire.begin() 未明確指定 ESP32-C3 的 (SDA, SCL) 腳位');
  }

  const brightDef = code.match(/#define\s+BRIGHTNESS\s+(\d+)/) || code.match(/BRIGHTNESS\s*=\s*(\d+)/);
  if (brightDef) {
    const bVal = Number(brightDef[1]);
    if (bVal > 80) {
      wear01Errors.push(`BRIGHTNESS=${bVal} 超過穿戴鋰電池安全上限 (<= 80)，易造成壓降重開機`);
    }
  } else {
    const directBright = code.match(/setBrightness\s*\(\s*(\d+)\s*\)/);
    if (!directBright || Number(directBright[1]) > 80) {
      wear01Errors.push('未設定安全的 strip.setBrightness(<= 80) 電流保護上限');
    }
  }

  // --- WEAR-02: Non-blocking loop, OTA Preservation & Stage Fail-Safe ---
  const delayCalls = [...code.matchAll(/\bdelay\s*\(\s*(\d+)\s*\)/g)];
  for (const d of delayCalls) {
    if (Number(d[1]) > 5) {
      wear02Errors.push(`偵測到阻塞式 delay(${d[1]})，將卡死手勢峰值採樣、舞台 Cue 與 OTA`);
      break;
    }
  }

  if (!/\bmillis\s*\(\s*\)/.test(code)) {
    wear02Errors.push('未使用 millis() 非阻塞時間狀態機');
  }

  if (!/ArduinoOTA\.begin\s*\(/.test(code) || !/ArduinoOTA\.handle\s*\(/.test(code)) {
    wear02Errors.push('缺少 ArduinoOTA.begin() 或 loop() 中的 ArduinoOTA.handle()，服裝縫合後將無法無線更新');
  }

  if (/while\s*\(\s*WiFi\.status\s*\(\s*\)\s*!=\s*WL_CONNECTED\s*\)/.test(code)) {
    wear02Errors.push('setup() 存在無逾時上限的 while (WiFi.status() != WL_CONNECTED)，無網路時將死當黑屏');
  }

  if (!/LOCAL_AUTONOMOUS/.test(code)) {
    wear02Errors.push('缺少舞台斷線自治降級模式 (MODE_LOCAL_AUTONOMOUS)');
  }

  for (const field of ['dancerId', 'impactG', 'batteryMv', 'mode']) {
    if (!code.includes(field)) {
      wear02Errors.push(`遙測 JSON 缺少與上位機對齊的欄位: ${field}`);
      break;
    }
  }

  return { wear01Errors, wear02Errors };
}

async function runWearableScoreboard() {
  const results = [];
  const inoPath = path.join(__dirname, '../wearable-esp32c3/firmware/pulse_sleeve_c3/pulse_sleeve_c3.ino');
  const rawIno = fs.readFileSync(inoPath, 'utf8');
  const { wear01Errors, wear02Errors } = auditEsp32C3Firmware(rawIno);

  const { server } = createStageServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Stage 0
    try {
      const health = await (await fetch(`${baseUrl}/api/health`)).json();
      const state = await (await fetch(`${baseUrl}/api/dancers`)).json();
      if (health.ok === true && Array.isArray(state.dancers) && state.dancers.length >= 3) {
        results.push({ name: 'Stage 0 — 舞台導演上位機與虛擬舞者遙測通道正常', passed: true });
      } else {
        throw new Error('Stage bridge returned invalid initial state');
      }
    } catch (err) {
      results.push({ name: 'Stage 0 — 舞台導演上位機與虛擬舞者遙測通道正常', passed: false, hint: err.message });
    }

    // WEAR-01
    if (wear01Errors.length === 0) {
      results.push({
        name: 'WEAR-01 — ESP32-C3 腳位白名單、無 touchRead 幻覺與鋰電池限流保護',
        passed: true
      });
    } else {
      results.push({
        name: 'WEAR-01 — ESP32-C3 腳位白名單、無 touchRead 幻覺與鋰電池限流保護',
        passed: false,
        hint: wear01Errors[0]
      });
    }

    // WEAR-02
    if (wear02Errors.length === 0) {
      results.push({
        name: 'WEAR-02 — 零阻塞 millis() 迴圈、縫製後 OTA 保護與 3 秒斷線自治降級',
        passed: true
      });
    } else {
      results.push({
        name: 'WEAR-02 — 零阻塞 millis() 迴圈、縫製後 OTA 保護與 3 秒斷線自治降級',
        passed: false,
        hint: wear02Errors[0]
      });
    }

    // WEAR-03
    try {
      const healthyBridge = createStageBridge();
      const healthyCheck = healthyBridge.runPreShowCheck();
      if (healthyCheck.ready !== true || healthyCheck.warnings.length !== 0) {
        throw new Error('全體舞者電量與訊號正常時，/api/preshow-check 應回傳 ready: true');
      }

      const teleRes = await fetch(`${baseUrl}/api/telemetry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dancerId: 'dancer-01',
          impactG: 2.65,
          batteryMv: 3490,
          rssi: -81
        })
      });
      const teleBody = await teleRes.json();
      const d = teleBody.dancer || {};
      if (!d.gestureTriggered || !d.lowBattery || !d.weakSignal) {
        throw new Error('ingestTelemetry 尚未正確標記 gestureTriggered / lowBattery / weakSignal');
      }

      const warnCheck = await (await fetch(`${baseUrl}/api/preshow-check`)).json();
      if (warnCheck.ready !== false || !Array.isArray(warnCheck.warnings) || warnCheck.warnings.length < 1) {
        throw new Error('舞者低電量或弱訊號時，/api/preshow-check 應回傳 ready: false 與警告訊息');
      }

      results.push({
        name: 'WEAR-03 — 上位機動作觸發辨識、低電量告警與開演前 Go/No-Go 自動巡檢',
        passed: true
      });
    } catch (err) {
      results.push({
        name: 'WEAR-03 — 上位機動作觸發辨識、低電量告警與開演前 Go/No-Go 自動巡檢',
        passed: false,
        hint: err.message
      });
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`\n${CYAN}${BOLD}========================================================================${RESET}`);
  console.log(`${CYAN}${BOLD}  StageLink 穿戴裝置表演 (ESP32-C3) — 多 Agent 舞台安全審查計分板${RESET}`);
  console.log(`${CYAN}${BOLD}========================================================================${RESET}\n`);

  let passedCount = 0;
  for (const r of results) {
    if (r.passed) {
      passedCount++;
      console.log(`  ${GREEN}${BOLD}[PASS]${RESET} ${r.name}`);
    } else {
      console.log(`  ${RED}${BOLD}[FAIL]${RESET} ${r.name}`);
      console.log(`         ${YELLOW}↳ 舞台風險：${r.hint}${RESET}`);
    }
  }

  console.log(`\n${CYAN}------------------------------------------------------------------------${RESET}`);
  if (passedCount === results.length) {
    console.log(`  ${GREEN}${BOLD}🎭 READY FOR STAGE！進度：${passedCount} / ${results.length} 全數通過舞台安全與連動驗收！${RESET}`);
  } else {
    console.log(`  ${BOLD}目前進度：${passedCount} / ${results.length} 通過${RESET}（請參考 curriculum/05-wearable-esp32c3-cases.md 搶修舞台風險）`);
  }
  console.log(`${CYAN}========================================================================${RESET}\n`);

  if (process.argv.includes('--strict') && passedCount !== results.length) {
    process.exitCode = 1;
  }
}

if (require.main === module) {
  runWearableScoreboard();
}

module.exports = { auditEsp32C3Firmware };
