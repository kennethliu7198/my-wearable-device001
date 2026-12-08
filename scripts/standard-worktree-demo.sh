#!/usr/bin/env bash
# Module 1B 輔助示範腳本：標準手動 Git Worktree 建立與清理
# 用法：
#   bash scripts/standard-worktree-demo.sh create
#   bash scripts/standard-worktree-demo.sh clean

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WT_BASE="${REPO_ROOT}/.worktrees"

cmd="${1:-help}"

case "$cmd" in
  create)
    mkdir -p "$WT_BASE"
    echo "[Standard Multi-Agent] 建立兩個平行隔離的 Git Worktrees..."
    git -C "$REPO_ROOT" worktree add -b fix/issue-01-standard "$WT_BASE/agent-debugger" HEAD
    git -C "$REPO_ROOT" worktree add -b feat/issue-02-standard "$WT_BASE/agent-coder" HEAD
    echo ""
    echo "✅ 建立完成！目前 Worktree 列表："
    git -C "$REPO_ROOT" worktree list
    echo ""
    echo "👉 現在用「標準手動方式」你需要："
    echo "   1. 開終端機 A：cd $WT_BASE/agent-debugger && 啟動你的 Coding Agent 修 ISSUE-01"
    echo "   2. 開終端機 B：cd $WT_BASE/agent-coder    && 啟動你的 Coding Agent 做 ISSUE-02"
    echo "   ⚠️ 試試看在兩個終端機同時執行 npm start —— 你會立刻遇到 Port 3000 衝突！"
    ;;
  clean)
    echo "[Standard Multi-Agent] 清理手動建立的 Git Worktrees..."
    git -C "$REPO_ROOT" worktree remove --force "$WT_BASE/agent-debugger" 2>/dev/null || true
    git -C "$REPO_ROOT" worktree remove --force "$WT_BASE/agent-coder" 2>/dev/null || true
    git -C "$REPO_ROOT" branch -D fix/issue-01-standard feat/issue-02-standard 2>/dev/null || true
    rm -rf "$WT_BASE"
    echo "✅ 清理完畢！"
    git -C "$REPO_ROOT" worktree list
    ;;
  *)
    echo "用法: bash scripts/standard-worktree-demo.sh [create|clean]"
    exit 1
    ;;
esac
