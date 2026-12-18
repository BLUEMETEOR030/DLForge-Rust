#!/bin/zsh
set -euo pipefail

export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "❌ 尚未偵測到 Node.js (npm)。"
  echo "請先安裝 Node.js LTS（https://nodejs.org 或執行 brew install node），安裝完再雙擊本檔案。"
  read -r "?按 Enter 鍵關閉..."
  exit 1
fi

if ! command -v cargo >/dev/null 2>&1; then
  echo "⚠️ 尚未偵測到 Rust 編譯環境 (cargo)，Tauri 需要 Rust 來編譯輕量原生核心。"
  read -r "ans?是否現在自動執行官方 rustup 安裝 Rust？(y/N): "
  if [[ "${ans:-n}" == [yY]* ]]; then
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
    export PATH="$HOME/.cargo/bin:$PATH"
  else
    echo "你可以隨時執行以下指令安裝 Rust："
    echo "  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
    read -r "?按 Enter 鍵關閉..."
    exit 1
  fi
fi

if [[ ! -d "$SCRIPT_DIR/node_modules" ]]; then
  echo "📦 首次啟動：正在安裝前端套件 (npm install)..."
  npm install
fi

echo "🚀 正在啟動 DLForge (Tauri v2)..."
npm run tauri dev
