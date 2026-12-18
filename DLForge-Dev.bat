@echo off
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
    echo [Error] Node.js / npm not found. Please install Node.js LTS from https://nodejs.org
    pause
    exit /b 1
)

where cargo >nul 2>nul
if errorlevel 1 (
    echo [Error] Rust / cargo not found. Please install Rust from https://rustup.rs
    pause
    exit /b 1
)

if not exist "%~dp0node_modules" (
    echo Installing frontend dependencies...
    call npm install
)

call npm run tauri dev
if errorlevel 1 pause
