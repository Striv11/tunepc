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

## 2026-12-01 — Day 3
- Added dependency-free `web/src/notes.mjs` (symbol↔name/MIDI/frequency, sequence parsing, top-k, bounded `Sequence` with undo) and `web/src/audio.mjs` (Web Audio scheduling with an injected context), with node:test tests including a fake AudioContext. Added `web/index.html` + `app.mjs`: piano keyboard, melody strip, play melody, play predicted next note (highlighted key), undo/clear (replays into a fresh model since learning is online).
- Deviation from plan: Vitest/Playwright need npm downloads, which I avoid (no network); encoding is tested with `node --test` instead. **The Playwright click-to-append test is not done** and the UI was not exercised in a browser.
- Also: the WASM target is not installed in this environment, so check.sh skipped the wasm parity tests; they were not run today.
- Next: Day 4 visualisations (probability bars, surprise timeline, latent heatmap); add the browser click test when a browser runner is available.

## 2026-12-02 — Day 4
- Added `web/src/viz.mjs`: `StepLog` (bounded per-step record of pre-observation prediction, surprise, state), `surpriseSpikes`, `heatColor`, and canvas drawers for probability bars, surprise timeline (spike markers) and latent-state heatmap. Wired into the app with three canvases; undo/clear replay rebuilds the log.
- Tests (`web/test/viz.test.mjs`, 8) use a recording fake 2D context, so rendering is checked on fixed data without a browser.
- Not done: the Playwright check that a real broken pattern produces a spike, and no browser run of the UI. The wasm target is still missing here, so check.sh skipped the WASM tests again (Node tests for notes/viz ran separately).
- Next: Day 5 product UI (layout, light/dark, shortcuts, responsive); install the wasm target / browser runner when possible to close the pending tests.

## 2026-12-03 — Day 5
- Fixed check.sh: the pure-JS tests (notes, viz, shortcuts) were silently skipped whenever the wasm target was missing, which hid them from the gate on the last two days. They now always run when node exists; only the WASM build and parity test are conditional.
- Product UI: landing blurb, empty/loading/error status, light/dark theme (follows OS, manual toggle persisted), shortcuts help panel, touch-sized buttons, responsive layout at <=480px. New pure `web/src/shortcuts.mjs` with 5 tests.
- Not done / unverified: nothing was run in a browser (no Playwright, no network), so the CSS/layout, theme toggle and key handling in `app.mjs` are untested beyond a syntax check. The wasm target is still not installed here, so the WASM parity test did not run today either.
- Next: Day 6 presets (scales, folk tunes, text mode), save/load to localStorage, benchmark with perf budget; browser tests as soon as a runner is available.

## 2026-12-04 — Day 6
- Core: `Model::to_bytes/from_bytes` (versioned format, rejects truncated/NaN/oversized input) with roundtrip-continues-identically and bad-data tests; FFI `tunepc_save_size/save/load` with an ABI test; JS `Model.save()` / `Model.load()`.
- Added `web/src/presets.mjs` (6 preset melodies, base64 and localStorage snapshot helpers that discard corrupt data) with 4 tests, and `core/examples/bench.rs` (native ~238k obs/s, so the 20k/s budget has wide margin).
- Not run: the new WASM tests (save/load roundtrip, 20k obs/s budget) because the wasm32 target is still not installed here; CI should run them. Preset picker, save/load buttons and text mode are NOT wired into the UI yet, and nothing was browser-tested.
- Next: wire presets + save/load into app.mjs, text mode (byte vocab), then Day 7 deploy; close the browser-test debt.

## 2026-12-05 — Day 7 prep
- Wired the preset picker and Save/Load buttons into the UI (`index.html`, `app.mjs`): choosing a preset replaces the melody and replays it into a fresh model; Save/Load use `saveSnapshot`/`loadSnapshot` on localStorage, with errors and corrupt data surfaced in the status line. After a load the per-step chart history restarts (it isn't stored).
- Not verified: only a syntax check of `app.mjs`; no browser or wasm target here, so the wiring is untested end to end. Text mode is still not done.
- Next: text mode (byte vocab), Pages deploy workflow + README live link, browser tests when a runner exists.

## 2026-12-06 — Day 7
- Added `scripts/build_site.sh` (packages web/ + the release wasm into `dist/site`, keeping the repo-relative wasm path the app fetches, excluding tests) and `.github/workflows/pages.yml` (check, build wasm, upload, deploy). check.sh smoke-tests the packaging with a dummy wasm so layout regressions are caught without a wasm target.
- Not verified: the workflow has never run (no GitHub access here); Pages must be enabled with source "GitHub Actions". README live link stays "planned" until a deploy succeeds. The wasm target is still missing locally, so WASM tests didn't run; no browser tests, text mode still not done.
- Next: confirm the deploy and add the live URL, text mode, Playwright core-flow once a runner exists, screenshots and release notes.

## 2026-12-07 — Day 7 (text mode)
- Added text mode: `web/src/text.mjs` (32-symbol codec, `trainOnText`, greedy `generate`) with 4 node tests, a native Rust test showing the core learns a repeated sentence over a 32-symbol vocab (surprise >2.0 → <0.5 nats), and a Text mode panel in the UI that trains a separate model and shows surprise before/after and a continuation.
- Not verified: the text panel wiring in `app.mjs` is syntax-checked only; no browser or wasm target here, so WASM tests still didn't run. Text mode does not yet show per-character charts.
- Next: confirm the Pages deploy and add the live URL, Playwright core-flow once a runner exists, screenshots, release notes.

## 2026-12-08 — Day 7 (browser verification)
- The wasm32 target installs fine now, so check.sh finally ran the WASM parity, save/load and perf tests: all pass, WASM throughput 278k obs/s against the 20k budget.
- Added `web/browser/smoke.mjs`: drives headless Chromium via the DevTools Protocol using only Node 22's built-in WebSocket (no npm). At 1280px and 390px it checks load, no horizontal overflow, key clicks/undo, text mode surprise falling, save/load, preset picker, and zero console errors. Wired into check.sh (skips with exit 77 if no chromium).
- It found one real bug straight away: `/favicon.ico` 404 console error. Fixed with an inline SVG favicon.
- Not done: the surprise-spike-on-broken-pattern browser check (app state isn't exposed to the page; spike logic is covered by viz unit tests), Pages deploy still unconfirmed, no screenshots or release notes.
- Next: screenshots (can reuse the CDP script via Page.captureScreenshot), release notes, confirm Pages deploy and add live URL.

## 2026-12-09 — Day 7 (screenshots, release notes)
- Added `SCREENSHOT_DIR` support to `web/browser/smoke.mjs`: after the normal flow it trains a repeated 4-note pattern, breaks it once, and saves full-page PNGs at 1280px and 390px to `docs/screenshots/`. First attempt showed an untrained model with flat bars, which is why the script now trains before capturing; the final image shows surprise falling then spiking.
- Added the screenshot to the README and a draft `RELEASE_NOTES.md` with known limits. Full `check.sh` passes including WASM tests and the browser smoke (wasm target was installable this run).
- Not done: Pages deploy still unconfirmed (can't verify without GitHub access), so no live link.
- Next: confirm the deploy and add the live URL; stretch goals (n-gram baseline comparison, two-layer hierarchy).

## 2026-12-10 — Stretch: n-gram baseline
- Plan was complete apart from the unconfirmable Pages deploy, so did the stretch item: `core/src/baseline.rs` (online order-k n-gram, add-alpha) with 3 tests, and `core/examples/compare.rs` comparing mean surprise against the PC model on three repeated sequences.
- Learned: the honest result is mixed. The n-gram is much faster early (reps 5-30), the PC model wins asymptotically (~0.005 vs 0.09-0.18 for order 2-3 on the long-range sequence). Documented in README without spin.
- WASM tests were skipped by check.sh today (wasm target missing this run); Rust and JS tests pass.
- Next: confirm Pages deploy and add the live URL; two-layer hierarchy stretch; maybe surface the baseline in the UI.

## 2026-12-11 — Stretch: MIDI input
- Added `web/src/midi.mjs` (pure note-on parser plus `attachMidi` with injectable `navigator`, hot-plug rebinding, no throw on unsupported/denied) with 5 tests, and a MIDI button in the UI that feeds notes through the same `press` path as the on-screen keys. Out-of-range pitches give a status message instead of being dropped silently.
- Not verified: no MIDI device, and the wasm target was missing again so the browser smoke test did not run; the button wiring is covered only by unit tests of the module. JS/Rust tests pass (33 JS).
- Next: confirm the Pages deploy and add the live URL; two-layer hierarchy stretch.

## 2026-12-12 — Stretch: two-layer hierarchy
- Added an optional slow layer to the core (`Config::slow`, `slow_decay`, `slow_rate`): a leaky slow state inferred from the fast layer's prediction error that feeds a top-down term into the fast prior. New `TPC2` save format when enabled; `TPC1` models unchanged and still load. 3 new tests (learning/bounded state, determinism/reset, roundtrip + truncation + format selection).
- `examples/hier.rs` compares slow=0 vs 8 over 5 seeds. Honest result: only a small gain on long phrase blocks (late surprise ~0.18 → ~0.165) and nothing on short alternations; larger slow_rate/decay slows early learning. Not a convincing win yet.
- The wasm target installed this run, so WASM tests and the browser smoke ran and passed. One earlier run showed a stray error from smoke.mjs that I couldn't reproduce in three reruns, so possibly a flake; worth watching.
- Next: confirm the Pages deploy and add the live URL; expose `slow` through the FFI/UI if a task shows a clearer benefit.

## 2026-12-13 — Slow layer in the FFI and JS loader
- Added `tunepc_new_layered` (validated: decay in [0,1), rate >= 0, slow <= 4096); `tunepc_new` now delegates to it with slow=0, so existing behaviour is unchanged. JS `Model` accepts `slow`, `slowDecay`, `slowRate`. Tests: native handle-vs-model equality and parameter validation; WASM test for invalid params, differing output from single-layer and TPC2 save/load continuing identically.
- Full `check.sh` ran with the wasm target (installed this run): all pass. Did not wire it into the UI since the measured benefit is small.
- Next: confirm the Pages deploy and add the live URL.
