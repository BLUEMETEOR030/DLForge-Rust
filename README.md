# DLForge (Tauri v2 Edition) — v0.2.0

面向一般大眾的跨平台（macOS / Windows）超輕量 **yt-dlp × FFmpeg** 圖形化桌面工具，採用 **Tauri v2 (Rust) + React + TypeScript + Tailwind CSS** 打造。

- **超輕量免裝環境**：打包後安裝包僅約 **10–15 MB**，使用者電腦**完全不需要安裝 Python**。
- **首次啟動一鍵準備**：內建自動下載與更新官方獨立執行檔 `yt-dlp` 與 `FFmpeg` / `ffprobe`。

---

## 核心介面亮點

1. **極簡兩步驟下載精靈**
   - 初始畫面僅保留乾淨網址列（角落附低調「批次輸入多個網址」切換），貼上網址即自動解析並滑出設定卡片。
   - **先選類型，再選規格**：先選擇「🎬 下載影片」或「🎵 下載音訊」，絕不混雜原始 format ID 列表。
   - **真實畫質智慧過濾**：自動偵測該影片實際擁有的解析度（例如影片最高僅 `1080p` 時絕不顯示 `4K` 或 `2K`），預設自動選取最高畫質。
   - **可搜尋的自動偵測字幕**：自動列出影片的官方字幕與自動字幕，支援輸入中文／英文／語言代碼即時搜尋（如 `繁體`、`日文`、`en`），並可選「直接嵌入影片」或「另存 `.srt`」。
2. **完整 5 頁功能**
   - **影音下載**、**格式轉檔（10 組 FFmpeg 範本＋CRF／目標大小壓縮＋拖曳匯入）**、**任務佇列（並行排程／暫停續傳／重試／白話錯誤提示）**、**歷史紀錄**、**系統設定（深淺色主題、繁中／英文、核心元件管理、遮罩安全日誌匯出）**。

---

## 本機開發與啟動

### 前置需求（僅開發者電腦需要，一般使用者下載打包檔免裝）
- **Node.js** 18+（含 `npm`）
- **Rust**（透過 `rustup` 安裝：`curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`）

### 啟動開發模式

```bash
git clone https://github.com/BLUEMETEOR030/DLForge-Rust.git
cd DLForge-Rust

# 給啟動腳本執行權限（僅首次需要）
chmod +x DLForge-Dev.command DLForge-Build.command

# 之後可直接雙擊 DLForge-Dev.command，或於終端機執行：
npm install
npm run tauri dev
```

### 執行 Rust 核心單元測試

```bash
cd src-tauri
cargo test
```

### 打包給一般使用者下載的獨立應用程式（`.app` / `.dmg` / `.exe`）

- **本機一鍵打包（macOS）**：執行 `chmod +x DLForge-Build.command` 後雙擊 `DLForge-Build.command`（或執行 `npm run tauri build`），產出物位於 `src-tauri/target/release/bundle/`。
- **自動跨平台打包（macOS + Windows）**：專案已內建 `.github/workflows/release.yml`，推送至 GitHub 後可直接透過 GitHub Actions 自動產出 macOS（Apple Silicon / Intel）與 Windows x64 安裝檔。
