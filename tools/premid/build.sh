#!/bin/sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
premid=${PREMID:-$HOME/.cache/broodmother/premid}
if [ ! -f "$premid/premid/src/index.ts" ]; then
  git clone -q --depth 1 --filter=blob:none --sparse https://github.com/PreMiD/Presences.git "$premid"
  git -C "$premid" sparse-checkout set premid
fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$here/presence.ts" "$work/"
printf '{"compilerOptions":{"paths":{"premid":["%s/premid/src/index.ts"]}}}\n' "$premid" > "$work/tsconfig.json"
bun build "$work/presence.ts" --target=browser --format=iife --minify --outfile "$work/dist/presence.js"
cp "$here/metadata.json" "$work/dist/"
rm -f "$here/broodmother.zip"
(cd "$work/dist" && zip -q -X "$here/broodmother.zip" presence.js metadata.json)
unzip -l "$here/broodmother.zip"
