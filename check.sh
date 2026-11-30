#!/usr/bin/env bash
# Single quality gate used by CI and by build-lab before every push.
set -euo pipefail
cd "$(dirname "$0")"
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings
cargo test --all
# WASM build + Node parity test (skipped only if the wasm target or node is missing).
if rustup target list --installed 2>/dev/null | grep -q wasm32-unknown-unknown && command -v node >/dev/null; then
  cargo build -p tunepc --target wasm32-unknown-unknown --release
  node --test web/test/*.test.mjs
else
  echo "check.sh: wasm target or node missing; skipping WASM tests" >&2
fi
