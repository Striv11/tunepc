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
else
  echo "check.sh: wasm target or node missing; skipping WASM tests" >&2
fi
