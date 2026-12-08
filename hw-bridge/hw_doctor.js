#!/usr/bin/env node
/**
 * hw_doctor.js — Agent 1 (硬體接線與電氣診斷師) 專用的硬體探針工具
 * 零外部 npm 套件依賴，跨平台支援 Linux / macOS / Windows 序列埠掃描與軟硬體接線故障診斷
 *
 * 用法：
 *   node hw-bridge/hw_doctor.js --scan
 *   node hw-bridge/hw_doctor.js --probe [--port /dev/ttyACM0] [--mock]
 *   node hw-bridge/hw_doctor.js --simulate-fault mixed
 *   node hw-bridge/hw_doctor.js --diagnose-fault
 */

const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const FAULT_FILE = path.join(__dirname, 'fault-capture.json');

function scanSerialPorts() {
  const platform = process.platform;
  const ports = [];

  if (platform === 'linux') {
    const candidates = fs.readdirSync('/dev').filter((f) => /^tty(ACM|USB)\d+$/.test(f));
    for (const c of candidates) ports.push(`/dev/${c}`);
  } else if (platform === 'darwin') {
    const candidates = fs.readdirSync('/dev').filter((f) => /^cu\.(usbmodem|usbserial)/.test(f));
    for (const c of candidates) ports.push(`/dev/${c}`);
  } else if (platform === 'win32') {
    try {
      const out = execSync(
        'powershell -NoProfile -Command "[System.IO.Ports.SerialPort]::GetPortNames()"',
        { encoding: 'utf8', timeout: 3000 }
      );
      for (const line of out.split(/\r?\n/)) {
        if (/^COM\d+$/i.test(line.trim())) ports.push(line.trim());
      }
    } catch {
      // ignore if powershell restricted
    }
  }

  return ports;
}

function analyzeFrames(frames, meta = {}) {
  const findings = [];
  if (!frames || frames.length === 0) {
    findings.push({
      layer: 'HARDWARE_USB',
      severity: 'CRITICAL',
      symptom: '在序列埠未讀到任何資料行',
      wiringAction:
        '1) 確認使用的是「可傳資料的 USB-C 線」而非純充電線；2) 確認 Arduino IDE 燒錄時已開啟 Tools -> USB CDC On Boot: Enabled；3) 確認鮑率皆為 115200。'
    });
    return { healthy: false, sampleCount: 0, findings };
  }

  // 1. I2C MPU6050 檢查
  const imuFailures = frames.filter((f) => f.imuOk === false).length;
  if (imuFailures > 0) {
    findings.push({
      layer: 'HARDWARE_WIRING_I2C',
      severity: 'HIGH',
      symptom: `MPU6050 (0x68) I2C 通訊失敗 (${imuFailures}/${frames.length} 筆回報 imuOk: false)`,
      wiringAction:
        '請檢查麵包板杜邦線：1) MPU6050 的 SDA 必須接 ESP32-C3 的 GPIO6、SCL 接 GPIO7（最常見為兩條線插反！）；2) VCC 接 3.3V 且 GND 與 ESP32-C3 共地。'
    });
  }

  // 2. 類比感測器浮接 (Floating Pin / 忘接分壓下拉電阻) 檢查
  const adcs = frames.map((f) => Number(f.rawAdc)).filter((n) => !Number.isNaN(n));
  if (adcs.length >= 4) {
    const min = Math.min(...adcs);
    const max = Math.max(...adcs);
    const extremeCount = adcs.filter((v) => v <= 25 || v >= 4070).length;
    if (max - min > 3500 && extremeCount >= Math.floor(adcs.length * 0.6)) {
      findings.push({
        layer: 'HARDWARE_WIRING_ADC',
        severity: 'HIGH',
        symptom: `GPIO0 類比讀值在極端值 (${min} ~ ${max}) 間劇烈跳動，呈現浮接天線效應 (Floating ADC)`,
        wiringAction:
          '彎曲/光敏/導電布感測器不能只接 3.3V 與 GPIO0！請在 GPIO0 與 GND 之間補接一顆 10kΩ 分壓下拉電阻，並確認所有外部電源與 ESP32-C3 已共地 (Common GND)。'
      });
    }
  }

  // 3. 韌體採樣率 / 阻塞 delay() 檢查
  if (meta.avgIntervalMs && meta.avgIntervalMs > 120) {
    findings.push({
      layer: 'FIRMWARE_TIMING',
      severity: 'HIGH',
      symptom: `韌體平均送包間隔高達 ${meta.avgIntervalMs}ms (僅約 ${(1000 / meta.avgIntervalMs).toFixed(1)}Hz)，遠低於舞台互動所需的 25Hz (40ms)`,
      firmwareAction:
        '請 Agent 2 (韌體工程師) 移除 loop() 與燈效函式中的阻塞式 delay()，改用 millis() 非阻塞計時，否則揮手瞬間峰值與電腦反向點燈指令都會漏接！'
    });
  }

  // 4. 軟硬體欄位契約對齊檢查
  const sample = frames[0];
  if (sample.impactG === undefined && sample.g_val !== undefined) {
    findings.push({
      layer: 'SOFTWARE_CONTRACT_MISMATCH',
      severity: 'HIGH',
      symptom: '韌體送出的加速度欄位名稱為 "g_val"，但電腦舞台橋接器與 TouchDesigner OSC 預期欄位為 "impactG"',
      contractAction:
        '請主控 Agent 統一軟硬體契約：要求 Agent 2 韌體統一輸出 "impactG"（且 Agent 3 橋接器向下相容 g_val -> impactG）。'
    });
  }

  // 5. 生理探測一：MAX30102 心率光學貼合與運動偽影檢查
  const lowIrFrames = frames.filter((f) => f.irRaw !== undefined && Number(f.irRaw) < 50000);
  const spikeBpmFrames = frames.filter((f) => f.bpm !== undefined && (Number(f.bpm) > 200 || Number(f.bpm) <= 0));
  if (lowIrFrames.length >= Math.ceil(frames.length * 0.5) || spikeBpmFrames.length > 0) {
    findings.push({
      layer: 'BIO_PPG_MAX30102',
      severity: 'HIGH',
      symptom: `MAX30102 光學脈搏異常 (紅外光 irRaw < 50000 共 ${lowIrFrames.length} 筆；BPM 異常突波/歸零共 ${spikeBpmFrames.length} 筆)`,
      wiringAction:
        '1) 請用黑色魔鬼氈指套包覆 MAX30102 遮擋舞台燈紅外線干擾，鬆緊度以貼合不壓白微血管為準；2) 請 Agent 2 加入 MPU6050 運動遮罩與 Coasting BPM 慣性記憶心跳，避免跳舞晃動爆衝至 200+ BPM 使 Max/MSP 爆音。'
    });
  }

  // 6. 生理探測二：KIT0012 EMG 肌電參考電極與飽和檢查
  const emgRaws = frames.map((f) => Number(f.emgRaw)).filter((n) => !Number.isNaN(n));
  if (emgRaws.length >= 4 && emgRaws.every((v) => v >= 3980)) {
    findings.push({
      layer: 'BIO_EMG_KIT0012',
      severity: 'HIGH',
      symptom: 'KIT0012 EMG 肌電原始值持續滿格飽和 (>= 3980)，無法分辨肌肉放鬆與出力',
      wiringAction:
        '1) 檢查三顆電極貼位：兩顆貼前臂握拳鼓起的肌腹，第三顆參考電極 (REF) 必須貼在「無肌肉的手肘或手腕骨頭突出處」；2) 確認 EMG GND 與 ESP32-C3 共地並串接 1KΩ 保護電阻進 GPIO1，再執行 6 秒個人化自動校正 (RECALIB_EMG)。'
    });
  }

  // 7. 生理探測三：胸廓呼吸帶 FSR 預壓過緊飽和檢查
  const breathAdcs = frames.map((f) => Number(f.breathAdc)).filter((n) => !Number.isNaN(n));
  if (breathAdcs.length >= 4 && breathAdcs.every((v) => v >= 3950)) {
    findings.push({
      layer: 'BIO_BREATH_FSR',
      severity: 'HIGH',
      symptom: '胸帶 FSR 薄膜壓力讀值持續卡在頂端 (>= 3950)，吸氣與吐氣毫無動態起伏',
      wiringAction:
        '1) 確認 GPIO0 與 GND 之間已接上材料包的 10KΩ 分壓下拉電阻；2) 胸口彈性魔鬼氈綁太緊導致 FSR 預壓飽和（或 FSR 被對折短路），請放鬆魔鬼氈約 1.5 公分讓吐氣時讀值落回 800~1600。'
    });
  }

  return {
    healthy: findings.length === 0,
    sampleCount: frames.length,
    port: meta.port || 'unknown',
    avgIntervalMs: meta.avgIntervalMs || 40,
    findings
  };
}

function readRealLinuxOrMacSerial(portPath, durationMs = 1500) {
  const flag = process.platform === 'darwin' ? '-f' : '-F';
  execSync(`stty ${flag} ${portPath} 115200 raw -echo`, { stdio: 'ignore' });
  const fd = fs.openSync(portPath, 'r');
  const buf = Buffer.alloc(4096);
  let raw = '';
  const start = Date.now();
  try {
    while (Date.now() - start < durationMs) {
      try {
        const bytes = fs.readSync(fd, buf, 0, buf.length, null);
        if (bytes > 0) raw += buf.subarray(0, bytes).toString('utf8');
      } catch {
        // non-blocking retry
      }
    }
  } finally {
    fs.closeSync(fd);
  }
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('{') && l.endsWith('}'));
  const frames = [];
  for (const l of lines) {
    try {
      frames.push(JSON.parse(l));
    } catch {
      // skip partial frame
    }
  }
  const avgIntervalMs = frames.length > 1 ? Math.round(durationMs / frames.length) : 40;
  return { frames, avgIntervalMs };
}

function main() {
  const args = process.argv.slice(2);

  if (args.includes('--scan')) {
    const ports = scanSerialPorts();
    console.log(JSON.stringify({ platform: process.platform, detectedPorts: ports }, null, 2));
    if (ports.length === 0) {
      console.log(
        '\n💡 尚未偵測到實體 USB 開發板。若已插上 ESP32-C3，請檢查：\n' +
          '   1. 是否誤用「純充電線」（請換有資料傳輸功能的 USB-C 線）\n' +
          '   2. 初次燒錄可按住板子上的 BOOT(GPIO9) 不放，按一下 RESET 再放開 BOOT\n' +
          '   3. 課堂無實體板演練可加上 --mock 或 --simulate-fault mixed'
      );
    }
    return;
  }

  if (args.includes('--simulate-fault')) {
    const faultIdx = args.indexOf('--simulate-fault');
    const faultType = args[faultIdx + 1] || 'mixed';

    const capture =
      faultType === 'bio'
        ? {
            capturedAt: new Date().toISOString(),
            port: '/dev/ttyACM0 (Simulated 115-1 Biosensor Bench)',
            avgIntervalMs: 40,
            frames: [
              { id: 'c3-01', irRaw: 12400, bpm: 238, emgRaw: 4092, breathAdc: 4010, gsr: 0.25 },
              { id: 'c3-01', irRaw: 9800, bpm: 0, emgRaw: 4095, breathAdc: 4022, gsr: 0.26 },
              { id: 'c3-01', irRaw: 14200, bpm: 245, emgRaw: 4088, breathAdc: 4005, gsr: 0.24 },
              { id: 'c3-01', irRaw: 11000, bpm: 0, emgRaw: 4095, breathAdc: 4018, gsr: 0.25 }
            ]
          }
        : {
            capturedAt: new Date().toISOString(),
            port: '/dev/ttyACM0 (Simulated Classroom Bench)',
            avgIntervalMs: 245,
            frames: [
              { id: 'c3-01', imuOk: false, g_val: 1.0, flex: 0.0, rawAdc: 4095, btn: 0 },
              { id: 'c3-01', imuOk: false, g_val: 1.0, flex: 1.0, rawAdc: 4, btn: 0 },
              { id: 'c3-01', imuOk: false, g_val: 1.0, flex: 0.99, rawAdc: 4091, btn: 0 },
              { id: 'c3-01', imuOk: false, g_val: 1.0, flex: 0.0, rawAdc: 0, btn: 0 },
              { id: 'c3-01', imuOk: false, g_val: 1.0, flex: 1.0, rawAdc: 4095, btn: 0 }
            ]
          };
    fs.writeFileSync(FAULT_FILE, JSON.stringify(capture, null, 2));
    console.log(`✅ 已產生 [${faultType}] 軟硬體故障現場紀錄：${FAULT_FILE}`);
    console.log('👉 現在可交由「1 主控 Agent 控制 3 子 Agents」執行 --diagnose-fault 進行跨界會診！');
    return;
  }

  if (args.includes('--diagnose-fault')) {
    if (!fs.existsSync(FAULT_FILE)) {
      console.error('請先執行: node hw-bridge/hw_doctor.js --simulate-fault mixed');
      process.exitCode = 1;
      return;
    }
    const capture = JSON.parse(fs.readFileSync(FAULT_FILE, 'utf8'));
    const report = analyzeFrames(capture.frames, {
      port: capture.port,
      avgIntervalMs: capture.avgIntervalMs
    });
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  // --probe
  const useMock = args.includes('--mock');
  const portIdx = args.indexOf('--port');
  let targetPort = portIdx >= 0 ? args[portIdx + 1] : null;

  if (useMock) {
    const mockFrames = [
      { id: 'c3-01', imuOk: true, ax: 0.04, ay: -0.02, az: 0.99, impactG: 1.01, flex: 0.32, rawAdc: 1310, btn: 0, batMv: 3890 },
      { id: 'c3-01', imuOk: true, ax: 1.65, ay: 1.22, az: 1.35, impactG: 2.46, flex: 0.68, rawAdc: 2785, btn: 1, batMv: 3885 },
      { id: 'c3-01', imuOk: true, ax: 0.11, ay: 0.05, az: 0.98, impactG: 1.02, flex: 0.45, rawAdc: 1840, btn: 0, batMv: 3888 },
      { id: 'c3-01', imuOk: true, ax: 0.03, ay: -0.01, az: 1.0, impactG: 1.0, flex: 0.3, rawAdc: 1230, btn: 0, batMv: 3890 }
    ];
    console.log(JSON.stringify(analyzeFrames(mockFrames, { port: 'mock://esp32c3-usb', avgIntervalMs: 40 }), null, 2));
    return;
  }

  if (!targetPort) {
    const detected = scanSerialPorts();
    if (detected.length === 0) {
      console.log(
        JSON.stringify(
          {
            healthy: false,
            detectedPorts: [],
            hint: '未偵測到實體 ESP32-C3 USB 連接埠；若要測試模擬硬體流請加上 --mock'
          },
          null,
          2
        )
      );
      return;
    }
    targetPort = detected[0];
  }

  const { frames, avgIntervalMs } = readRealLinuxOrMacSerial(targetPort, 1500);
  console.log(JSON.stringify(analyzeFrames(frames, { port: targetPort, avgIntervalMs }), null, 2));
}

if (require.main === module) {
  main();
}

module.exports = { scanSerialPorts, analyzeFrames };
