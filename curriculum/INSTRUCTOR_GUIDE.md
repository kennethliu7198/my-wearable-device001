# 講師帶課與控場指南 (INSTRUCTOR_GUIDE.md)

本課程設計為 **120 分鐘（2 小時）高密度實作工作坊**，已經過時間壓縮與零依賴化設計，避免現場 Wi-Fi 塞車或套件安裝失敗拖慢節奏。

---

## 1. 課前準備清單（開課前 15 分鐘）
1. 請學員確認已安裝：
   - Node.js `v18+`（建議 `v20` 或 `v22`）
   - Paseo CLI（`@getpaseo/cli`）且 `paseo status` 為運行中
   - 至少 1 個已登入授權的 AI Coding Agent（強烈建議配對 **2 個不同供應商**，如 `Codex + Claude` 或 `Antigravity + Claude`，才能完整體驗跨模型唯讀審查威力）。
2. 講師機器可先打開 Paseo Desktop 或 Web UI 投影在主畫面：當進入 Module 2 與 Module 3 時，學員能直觀看到子 Agents 與 Worktrees 自動冒出來的拓撲視覺效果。

---

## 2. 120 分鐘精準控場節奏與教學亮點

| 時間點 | 單元 | 講師控場關鍵（Aha! Moments） |
| :--- | :--- | :--- |
| **00:00 - 00:15** | **Module 0** | **切忌花時間講解 Node.js 程式碼細節**！只要讓全班跑通 `npm run check` 看到 `1 / 4 通過` 的紅色待解鎖畫面，遊戲化動機就建立了。強調 `AGENTS.md` 是給 AI 看的團隊憲法。 |
| **00:15 - 00:45** | **Module 1** | **Lab 1A** 強調「先唯讀調查、後授權改碼」可節省一半以上的亂改回滾時間。<br>**Lab 1B** 務必讓學員執行 `bash scripts/standard-worktree-demo.sh create` 並故意撞一次 Port 3000 `EADDRINUSE` 錯誤——這會讓接下來 Paseo 的出場順理成章！ |
| **00:45 - 01:25** | **Module 2** | 全場第一個高潮：當學員敲下兩個 `paseo run ... --no-wait` 後，輸入 `paseo ls` 看見兩個不同模型的 Agent 同時在背景跑 `ISSUE-02` 與審查 `ISSUE-03`！<br>提醒學員觀察 Reviewer 是否抓出 `app.js` 中 `task.title` **以及 `task.tags`** 兩處 `innerHTML` XSS。 |
| **01:25 - 01:50** | **Module 3** | 全場第二個高潮：**手不碰程式碼、也不手動建 Worktree**，只丟一段高階指令給主帥 Agent，看著 `paseo ls` 自動長出 `fix/issue-03-security` Worktree、Coder 與唯讀 Reviewer 往返驗收！ |
| **01:50 - 02:00** | **Module 4** | 全班執行 `git merge` 與 `npm run check`，一起截圖 **`4 / 4 全數通過`** 畫面！最後用 `04-wrapup-and-patterns.md` 的決策樹收尾，告訴學員明天上班第一件事就是為自己的專案補上 `AGENTS.md`、`paseo.json` 與唯讀 Reviewer Profile。 |

---

## 3. 現場常見卡關與 30 秒救援錦囊

1. **Q：學員只有單一供應商帳號（例如只有 Claude 或只有 Codex），能做跨模型審查嗎？**
   - **A**：可以！將 Reviewer 的 `--provider` 設為同供應商（或較高推理等級的模型），並務必加上 `--mode plan`（或唯讀提示詞）在**全新獨立 Agent Session** 執行。雖然少了異質模型多樣性，但依然能消除「同一對話上下文的確認偏誤」。
2. **Q：Coder Agent 在 Worktree 改完檔案了，但忘記 `git commit`，導致主目錄 `git merge` 沒東西？**
   - **A**：請學員用 `paseo send <coder-id> "請在你的 worktree 確認 npm run check 通過並執行 git add -A && git commit"`，一秒補齊 Commit，正好示範 `paseo send` 的互動威力！
3. **Q：某位學員的 Agent 改歪了，時間快來不及跟上下一關怎麼辦？**
   - **A**：直接對照 `solutions/SOLUTION_GUIDE.md` 貼上該關標準解法（不到 30 秒即可讓計分板追上全班進度）。
