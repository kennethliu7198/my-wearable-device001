#!/usr/bin/env bash
# ==============================================================================
# 示範腳本：建構「1 個主控 Agent 控制 3 個子 Agents」解決 ESP32-C3 軟硬體整合問題
#
# 支援兩種教學展示模式：
#   1) bash scripts/run-1-controls-3.sh mcp  (預設：啟動 1 個主控 Agent，由它透過 Paseo MCP 自主建立並控制 3 個子 Agents)
#   2) bash scripts/run-1-controls-3.sh cli  (透明拆解版：在終端機逐步展示主控如何先派 Agent 1 探測硬體，再平行派 Agent 2 & 3 聯調)
# ==============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

MODE="${1:-mcp}"
FAULT_SCENARIO="${2:-mixed}" # 可選 mixed (姿態+分壓接線故障) 或 bio (三大生理感測器穿戴與雜訊故障)
PROVIDER_LEAD="${PASEO_LEAD_PROVIDER:-antigravity}"
PROVIDER_HW="${PASEO_HW_PROVIDER:-claude}"
PROVIDER_FW="${PASEO_FW_PROVIDER:-codex}"
PROVIDER_SW="${PASEO_SW_PROVIDER:-antigravity}"

echo "======================================================================"
echo "  🔌 準備軟硬體整合故障現場 (情境: $FAULT_SCENARIO)"
echo "======================================================================"
node hw-bridge/hw_doctor.js --simulate-fault "$FAULT_SCENARIO"
echo ""

if [ "$MODE" = "mcp" ]; then
  echo "👑 [模式 A：Paseo MCP 自主 1 控 3] 啟動總指揮 Agent (Provider: $PROVIDER_LEAD)..."
  echo "   (可另開終端機執行 'paseo ls' 即時觀看總指揮自動生出底下 3 個專職 Agents！)"
  echo ""
  paseo run \
    --title "Lead: 1-Controls-3 Hardware-Software Integrator" \
    --provider "$PROVIDER_LEAD" \
    "請讀取 prompts/1-controls-3/00-commander-lead.md，透過 Paseo MCP 建立並控制 3 個子 Agents（Agent 1 硬體接線診斷師、Agent 2 ESP32-C3 韌體師、Agent 3 舞台軟體 OSC 橋接師）：
1. 先派 Agent 1 執行 node hw-bridge/hw_doctor.js --diagnose-fault 找出目前桌面上 ESP32-C3 + MPU6050 + 彎曲感測器的實體接線錯誤與通訊異常。
2. 由你統一鎖定 ESP32-C3 安全腳位表與一行 JSON 雙向契約，平行派給 Agent 2（檢查 hw-bridge/esp32c3_bidirectional/esp32c3_bidirectional.ino 是否完全符合非阻塞與雙向規範）與 Agent 3（執行 npm run test:bridge 驗證 USB/UDP 到 TouchDesigner OSC :7000 雙向通路）。
3. 最後彙整一份給穿戴創作者的【實體杜邦線修正步驟 + 燒錄提醒 + 舞台軟體連線指南】。"
elif [ "$MODE" = "cli" ]; then
  echo "👑 [模式 B：CLI 透明編排 1 控 3] 開始執行四階段軟硬體會診..."

  echo "👉 [Step 1/4] 派出 Agent 1 (硬體接線診斷師) 實測序列埠與接線狀態..."
  A1_ID=$(paseo run -q --no-wait \
    --title "Agent 1: Hardware & Wiring Doctor" \
    --provider "$PROVIDER_HW" --mode plan \
    "請依 prompts/1-controls-3/01-agent1-hardware-wiring.md 執行 node hw-bridge/hw_doctor.js --diagnose-fault，列出學生麵包板上需要重插的杜邦線與建議鎖定的 ESP32-C3 腳位表。")
  echo "   Agent 1 已啟動 (ID: $A1_ID)，等待硬體診斷報告..."
  paseo wait "$A1_ID"

  echo "👉 [Step 2/4] 平行派出 Agent 2 (韌體感測師) 與 Agent 3 (舞台軟體 OSC 橋接師)..."
  A2_ID=$(paseo run -q --no-wait \
    --title "Agent 2: ESP32-C3 Firmware Engineer" \
    --provider "$PROVIDER_FW" --mode plan \
    "請依 prompts/1-controls-3/02-agent2-esp32c3-firmware.md 檢查 hw-bridge/esp32c3_bidirectional/esp32c3_bidirectional.ino，確認 I2C(6,7)、Flex(0)、NeoPixel(2, 亮度<=80)、非阻塞 millis() 與雙向 Serial/UDP JSON 格式皆正確，輸出燒錄與門檻校正摘要。")

  A3_ID=$(paseo run -q --no-wait \
    --title "Agent 3: Stage Bridge & OSC Integrator" \
    --provider "$PROVIDER_SW" \
    "請依 prompts/1-controls-3/03-agent3-stage-software-bridge.md 執行 npm run test:bridge，驗證硬體 JSON 進入 serial_osc_bridge.js 後能正確轉出 TouchDesigner OSC (:7000) 並支援反向控燈指令，輸出測試結果與 OSC 通道清單。")

  echo "   等待 Agent 2 ($A2_ID) 與 Agent 3 ($A3_ID) 完成聯調..."
  paseo wait "$A2_ID"
  paseo wait "$A3_ID"

  echo "👉 [Step 3/4] 由主控 Agent 彙整三個子代理成果，產出最終軟硬體聯調行動單..."
  paseo run \
    --title "Commander: Final Integration Summary" \
    --provider "$PROVIDER_LEAD" --mode plan \
    "以下是你底下三個子代理（Agent 1 ID=$A1_ID, Agent 2 ID=$A2_ID, Agent 3 ID=$A3_ID）剛完成的診斷與驗證。請讀取 hw-bridge/fault-capture.json 的問題背景，並結合 hw-bridge/esp32c3_bidirectional/esp32c3_bidirectional.ino 與 hw-bridge/serial_osc_bridge.js 的實作，輸出給學生的最終【1. 實體改線步驟、2. 韌體燒錄設定、3. 電腦與 TouchDesigner 雙向連線驗收清單】。"
else
  echo "用法: bash scripts/run-1-controls-3.sh [mcp|cli]"
  exit 1
fi
