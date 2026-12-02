#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "============================================================"
echo "  Starting AegisPay Rust Engine (:8402) + Next.js (:3000)"
echo "============================================================"

cargo run --manifest-path rust-engine/Cargo.toml &
RUST_PID=$!

npm --prefix web run dev &
WEB_PID=$!

trap 'kill $RUST_PID $WEB_PID 2>/dev/null || true' INT TERM EXIT
wait
