# Plan

Seven-day arc. Every milestone has acceptance criteria that can be checked by a test or a command.

| Day | Milestone | Acceptance criteria | Status |
|-----|-----------|---------------------|--------|
| 1 | Rust core: deterministic RNG and predictive-coding model (relaxation inference, local learning) | `bash check.sh` passes; surprise falls on a repeated melody (<0.3 nats); context-dependent sequence learned (<0.15); broken pattern gives a surprise spike; same seed gives identical output | [x] |
| 2 | WASM build with a C-ABI export layer (no wasm-bindgen), JS loader | `cargo build --target wasm32-unknown-unknown --release` works in CI; a Node test loads the .wasm, feeds a melody and gets the same surprises as native Rust | [x] |
| 3 | Melody input and audio: note grid + piano keyboard, Web Audio playback of the sequence and of the model's predicted next note | Vitest tests on note/sequence encoding; Playwright: clicking keys appends notes and updates the sequence strip | [x] encoding + audio tests; click-to-append verified by `web/browser/smoke.mjs` (CDP, no Playwright) |
| 4 | Prediction visualisation: per-step probability bars, surprise timeline, latent-state heatmap | Canvas render tests on fixed data; surprise chart shows a spike when a learned pattern is broken (Playwright) | [~] partial: bars, timeline, heatmap, spike detection + fake-canvas tests done; Playwright pending |
| 5 | Product UI: landing section, empty state, light/dark design system, keyboard shortcuts, responsive on phone, error/loading states | Playwright at 390px and 1280px; shortcut tests; no console errors | [~] partial: landing text, empty/loading/error states, light/dark theme, shortcuts (tested), responsive CSS done; Playwright at 390/1280px and console-error check pending |
| 6 | Presets (scales, folk tunes, text mode), model save/load to localStorage, benchmark with perf budgets | Benchmark: >=20k observations/s in WASM at hidden=24; budget enforced in CI; roundtrip save/load test | [~] partial: core/FFI/JS save-load, presets + snapshot helpers, native bench, WASM budget test written (not run locally: no wasm target); preset picker + save/load buttons + text mode wired (UI untested in a browser; text codec and a native 32-vocab learning test done) |
| 7 | GitHub Pages deploy, screenshots, README polish, v1 release notes | `pages.yml` deploys; live link in README; Playwright core-flow suite green | [~] partial: browser core-flow smoke test done (CDP, in check.sh); `pages.yml` + `scripts/build_site.sh` (smoke-tested in check.sh) written; not yet run on GitHub; screenshots, release notes, Playwright pending |

## Stretch
- Two-layer hierarchy (a slow layer predicting the fast layer's state).
- Compare against an n-gram baseline on surprise.
- MIDI input via Web MIDI.
