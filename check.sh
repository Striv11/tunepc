#!/usr/bin/env bash
# Single quality gate used by CI and by build-lab before every push.
set -euo pipefail
cd "$(dirname "$0")"
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings
cargo test --all
# Pure-JS tests need only node, so they always run when node exists.
if command -v node >/dev/null; then
  node --test $(ls web/test/*.test.mjs | grep -v wasm.test.mjs)
else
  echo "check.sh: node missing; skipping JS tests" >&2
fi
# WASM build + parity test (skipped only if the wasm target or node is missing).
if rustup target list --installed 2>/dev/null | grep -q wasm32-unknown-unknown && command -v node >/dev/null; then
  cargo build -p tunepc --target wasm32-unknown-unknown --release
  node --test web/test/wasm.test.mjs
  # Headless-browser core-flow test (exit 77 = no chromium available, which is not a failure).
  rc=0; node web/browser/smoke.mjs || rc=$?
  if [ "$rc" = 77 ]; then echo "check.sh: no chromium; skipping browser smoke test" >&2; elif [ "$rc" != 0 ]; then exit "$rc"; fi
else
  echo "check.sh: wasm target or node missing; skipping WASM tests" >&2
fi
# Pages packaging smoke test with a dummy wasm (layout must keep the app's relative wasm path).
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
printf '\0asm' > "$tmp/t.wasm"
WASM="$tmp/t.wasm" bash scripts/build_site.sh "$tmp/site" >/dev/null
for f in index.html web/index.html web/tunepc.mjs web/src/app.mjs target/wasm32-unknown-unknown/release/tunepc.wasm; do
  [ -f "$tmp/site/$f" ] || { echo "check.sh: site is missing $f" >&2; exit 1; }
done
[ ! -e "$tmp/site/web/test" ] || { echo "check.sh: tests leaked into site" >&2; exit 1; }
