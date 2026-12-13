#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

if ! grep -qE '^KAL_TEAM *= *[A-Z0-9]{10}' Config/Local.xcconfig 2>/dev/null; then
  echo "Впиши Team ID в ios/Config/Local.xcconfig (образец: Config/Local.example.xcconfig)." >&2
  exit 1
fi

build=$(git rev-list --count HEAD)
auth=()
if [[ -n "${ASC_KEY_PATH:-}" ]]; then
  auth=(-authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
fi

command -v xcodegen >/dev/null && xcodegen generate --quiet
rm -rf build/Kalorii.xcarchive build/export
xcodebuild -project Kalorii.xcodeproj -scheme Kalorii -configuration Release -destination 'generic/platform=iOS' \
  -archivePath build/Kalorii.xcarchive -allowProvisioningUpdates ${auth[@]+"${auth[@]}"} \
  CURRENT_PROJECT_VERSION="$build" archive
xcodebuild -exportArchive -archivePath build/Kalorii.xcarchive -exportOptionsPlist ExportOptions.plist \
  -exportPath build/export -allowProvisioningUpdates ${auth[@]+"${auth[@]}"}
echo "Сборка $build ушла в App Store Connect. Через 10–30 минут она появится в TestFlight."
