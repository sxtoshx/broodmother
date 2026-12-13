#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

device=$(xcrun devicectl list devices 2>/dev/null | awk '/physical/ && /connected/ {for (i = 1; i <= NF; i++) if ($i ~ /^[0-9A-F]{8}-[0-9A-F]{16}$/) print $i}' | head -1)
if [[ -z "$device" ]]; then
  echo "Подключи iPhone кабелем или по той же сети Wi-Fi и разблокируй его." >&2
  exit 1
fi

command -v xcodegen >/dev/null && xcodegen generate --quiet
xcodebuild -project Kalorii.xcodeproj -scheme Kalorii -configuration Debug -destination "id=$device" \
  -derivedDataPath build/device -allowProvisioningUpdates build
app=$(ls -d build/device/Build/Products/Debug-iphoneos/Kalorii.app)
xcrun devicectl device install app --device "$device" "$app"
xcrun devicectl device process launch --device "$device" "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")" || true
