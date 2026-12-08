#!/usr/bin/env bash
# ==============================================================================
# setup-workshop.sh — 學生端 1 分鐘環境與 Paseo 多 Agents 起手式健檢腳本
# 用法：bash scripts/setup-workshop.sh
# ==============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

echo "======================================================================"
echo "  🚀 Paseo × ESP32-C3 穿戴表演多 Agents 工作坊 — 環境起手式健檢"
echo "======================================================================"

echo ""
echo "[1/5] 檢查基礎工具 (Node.js / Git / Paseo)..."
printf "  • Node.js : %s\n" "$(node -v 2>/dev/null || echo '❌ 未安裝，請安裝 Node.js >= 18')"
printf "  • Git     : %s\n" "$(git --version 2>/dev/null || echo '❌ 未安裝')"
printf "  • Paseo   : %s\n" "$(paseo --version 2>/dev/null || echo '⚠️ 未安裝，請執行 npm install -g @getpaseo/cli')"

echo ""
echo "[2/5] 檢查 Paseo Daemon 與可用 AI Providers..."
if command -v paseo >/dev/null 2>&1; then
  paseo provider ls 2>/dev/null | head -n 15 || echo "  ⚠️ Paseo Daemon 未啟動，請執行: paseo onboard 或 paseo start"
else
  echo "  ⚠️ 略過（尚未安裝 Paseo CLI）"
fi

echo ""
echo "[3/5] 執行零依賴基礎與軟硬體雙向 OSC 橋接測試 (npm test)..."
npm test

echo ""
echo "[4/5] 掃描目前電腦已插上的實體 ESP32-C3 USB 序列埠..."
node hw-bridge/hw_doctor.js --scan

echo ""
echo "[5/5] 檢查 Paseo Workspace 託管腳本 (paseo.json)..."
if command -v paseo >/dev/null 2>&1; then
  paseo script ls --cwd "$REPO_ROOT" 2>/dev/null || echo "  💡 此目錄尚未註冊為 Paseo Workspace，可執行：paseo workspace create --isolation local --title \"我的穿戴表演 Workshop\""
fi

echo ""
echo "======================================================================"
echo "  ✅ 環境起手式檢查完成！下一步請閱讀 STUDENT_START_HERE.md"
echo "     • 啟動軟硬體雙向 OSC 橋接台 : npm run bridge"
echo "     • 啟動 1 控 3 生理故障會診 : bash scripts/run-1-controls-3.sh mcp bio"
echo "======================================================================"
