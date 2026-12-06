#!/usr/bin/env bash
# Assemble the static GitHub Pages site into $1 (default: dist/site).
# Layout mirrors the repo so the app's relative wasm path keeps working:
#   <out>/index.html (redirect), <out>/web/**, <out>/target/wasm32-unknown-unknown/release/tunepc.wasm
# Test files are not published. WASM=<path> overrides the wasm location.
set -euo pipefail
cd "$(dirname "$0")/.."
out="${1:-dist/site}"
wasm="${WASM:-target/wasm32-unknown-unknown/release/tunepc.wasm}"
[ -f "$wasm" ] || { echo "build_site: missing $wasm (build the wasm first)" >&2; exit 1; }
rm -rf "$out"
mkdir -p "$out/web" "$out/target/wasm32-unknown-unknown/release"
cp -r web/index.html web/tunepc.mjs web/src "$out/web/"
cp "$wasm" "$out/target/wasm32-unknown-unknown/release/tunepc.wasm"
touch "$out/.nojekyll"
cat > "$out/index.html" <<'HTML'
<!doctype html>
<meta charset="utf-8">
<title>tunepc</title>
<meta http-equiv="refresh" content="0; url=web/">
<a href="web/">Open tunepc</a>
HTML
echo "site written to $out"
