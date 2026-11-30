# Work log

Newest entries at the bottom. Each entry records what actually changed, what was learned, and what comes next.

## 2026-11-30 — Day 1
- Chose a Rust→WASM predictive-coding sequence learner (backlog: Cognition & AI).
- Implemented `tunepc` core: SplitMix64 RNG and a model with relaxation inference and local learning rules; 9 unit tests.
- Learned: the first parameters (small recurrent weights, prior weight 0.5) gave no context memory — surprise matched a memoryless predictor. Larger initial `A` (1.5/√h) and prior weight 1.0 fixed it, but it needs ~3000 repetitions on the toy context task.
- Next: WASM C-ABI exports and a Node test comparing against native output.

## 2026-11-30 — Day 2
- Added `core/src/ffi.rs`: handle-based C-ABI (no wasm-bindgen), batch `observe_all`, borrowed prediction/state views, alloc/dealloc for the host. Bad input yields NaN/null, never a panic across the boundary.
- Added `web/tunepc.mjs` loader and Node tests (`web/test/wasm.test.mjs`) comparing WASM surprises with native output from `core/examples/dump.rs`; `check.sh` now builds the wasm and runs them (CI already installs the target).
- Learned: WASM and native are not bit-identical (about 1 ulp from libm `exp`/`tanh`), so parity is asserted at 1e-4. Also `[profile.release]` in a member crate was silently ignored; moved to the workspace root. `node --test <dir>` fails on Node 22, so the test files are passed by glob.
- Next: Day 3 — melody input, piano keyboard, Web Audio playback.
