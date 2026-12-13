#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

device="${DEVICE:-iPhone 17}"
work=$(mktemp -d)
port=8790
trap 'kill "${server:-0}" 2>/dev/null || true; rm -rf "$work"' EXIT

swift e2e/plates.swift "$work/plates" 14 >/dev/null
PORT=$port node --disable-warning=ExperimentalWarning e2e/server.mjs "$work/plates" > "$work/server.log" 2>&1 &
server=$!
for _ in $(seq 1 50); do curl -sf "http://127.0.0.1:$port/healthz" >/dev/null && break; sleep 0.2; done

xcrun simctl boot "$device" 2>/dev/null || true
xcrun simctl addmedia "$device" "$work/plates/plate-10.jpg" "$work/plates/plate-11.jpg" "$work/plates/plate-12.jpg" "$work/plates/plate-13.jpg"

command -v xcodegen >/dev/null && xcodegen generate --quiet
TEST_RUNNER_KAL_ORIGIN="http://127.0.0.1:$port" TEST_RUNNER_KAL_SHOTS="${SHOTS:-$work}" \
  xcodebuild test -project Kalorii.xcodeproj -scheme Kalorii -destination "platform=iOS Simulator,name=$device" \
  -derivedDataPath build/e2e "$@"
