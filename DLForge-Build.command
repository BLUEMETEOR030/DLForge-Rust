#!/bin/zsh
set -euo pipefail

export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

if [[ ! -d "$SCRIPT_DIR/node_modules" ]]; then
  echo "📦 正在安裝前端套件 (npm install)..."
  npm install
fi

echo "🔨 正在打包獨立發佈版 DLForge (.app / .dmg)..."
npm run tauri build

BUNDLE_DIR="$SCRIPT_DIR/src-tauri/target/release/bundle"
if [[ -d "$BUNDLE_DIR" ]]; then
  echo "✅ 打包完成！正在開啟輸出資料夾：$BUNDLE_DIR"
  open "$BUNDLE_DIR"
fi
