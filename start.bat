@echo off
title AegisPay Launcher (QDay Aevum x402 + Stealth Vault)
echo ============================================================
echo   Starting AegisPay Rust Engine (Port 8402) + Next.js (3000)
echo ============================================================
echo.

start "AegisPay Rust Engine (8402)" cmd /k "cd /d %~dp0 && cargo run --manifest-path rust-engine\Cargo.toml"
start "AegisPay Web UI (3000)" cmd /k "cd /d %~dp0 && npm.cmd run dev --prefix web"

timeout /t 4 /nobreak >nul
start http://localhost:3000
echo Launched! Open http://localhost:3000 in your browser.
