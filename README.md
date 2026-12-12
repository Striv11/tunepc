# tunepc

> A brain-inspired predictive-coding model that learns melodies and text patterns online, written in Rust → WASM, with its predictions and surprise visualised in the browser.

![CI](https://github.com/Striv11/tunepc/actions/workflows/ci.yml/badge.svg)

**Live demo:** planned: `pages.yml` is written but has not deployed yet (Pages must be enabled with source "GitHub Actions")

![tunepc at 1280px: next-note probabilities, surprise falling then spiking on a broken pattern, latent state, text mode](docs/screenshots/app-1280.png)

*Trained on a repeated C-E-G-E pattern, then one note broken: surprise falls to near zero, then spikes. Regenerate with `SCREENSHOT_DIR=docs/screenshots node web/browser/smoke.mjs` (needs a built wasm and Chromium); a 390px phone shot is in `docs/screenshots/`.*

## Problem
Most sequence models are trained offline with backprop through time and are opaque. It is hard to *see* a learner form expectations, get surprised, and adapt as it listens. This project gives musicians, students and curious developers a small model that learns a tune in real time and shows what it expects next.

## Motivation
Predictive coding says the brain constantly predicts its input and learns from the prediction error. Building it from scratch, with no ML library, explores: local learning rules (error × activity, no BPTT), iterative state inference (relaxation), online learning, deterministic seeded training, and shipping Rust to the browser as a dependency-free WASM module.

## Architecture
```
 symbol x_t ──► relax latent state r (K steps) ──► learn W, A (local rules)
                    ▲                                   │
   prior r̂ = tanh(A r_{t-1})                           ▼
                                      prediction p(x_{t+1}) = softmax(W · tanh(A r_t))
```
- `core/` — Rust crate `tunepc`: `rng` (SplitMix64), `model` (`Model::observe` returns surprise and state error).
- `core/src/ffi.rs` — C-ABI exports (`tunepc_new/observe/observe_all/prediction/state/free`); invalid input returns NaN/null instead of unwinding.
- Persistence: `Model::to_bytes/from_bytes` (versioned `TPC1` format, validated on load) exposed as `tunepc_save_size/save/load`; JS `model.save()` / `Model.load(bytes)`. `web/src/presets.mjs` has preset melodies and localStorage snapshot helpers.
- Text mode: `web/src/text.mjs` maps a-z, space and `. , ' ! ?` to a 32-symbol vocabulary; the UI trains a separate model on repeated text and shows surprise before/after plus a greedy continuation.
- Baseline: `core/src/baseline.rs` is an online order-k n-gram with add-alpha smoothing; `cargo run --release -p tunepc --example compare` prints mean surprise (nats) for both. On repeated sequences the n-gram learns faster (order 2 is at ~0.04 after 5-30 repetitions; the PC model is at 0.4-0.7), but after 200 repetitions the PC model reaches ~0.005-0.008 while order-1 stalls near 0.5 on ambiguous contexts, and on a 16-note sequence with long-range repeats it reaches 0.005 against 0.09-0.18 for orders 2-3, because its recurrent state carries context beyond a fixed window. The n-gram is far more sample-efficient early; this is a tradeoff, not a win.
- Two-layer option: `Config::slow > 0` adds a slow latent state `s` (leaky, `slow_decay`) inferred to explain the fast layer's prediction error and feeding back as a top-down term in the fast prior, `tanh(A r + B s)`, learned with the same local error × activity rule. It is exposed through the C-ABI (`tunepc_new_layered`) and the JS `new Model({slow, slowDecay, slowRate})`, but not the UI; saved as `TPC2`, while single-layer models still save as `TPC1`. `cargo run --release -p tunepc --example hier` compares it: the gain is small. On 6 repeats of phrase A then 6 of B it lowers early surprise ~0.25 → ~0.22 and late ~0.18 → ~0.165; on short alternations (AABB, AAAB) there is no measurable difference, since the fast state already carries enough context.
- Benchmark: `cargo run --release -p tunepc --example bench` (native ~240k obs/s at hidden=24); the WASM test enforces >= 20k obs/s.
- `web/browser/smoke.mjs` — dependency-free headless Chromium test (Chrome DevTools Protocol over Node's WebSocket): loads the app at 1280px and 390px, clicks keys, undo, text mode, save/load, presets, and fails on any console error. Runs from `check.sh` when chromium and the wasm target exist.
- Screenshots: setting `SCREENSHOT_DIR` makes the smoke test save full-page PNGs per viewport.
- `scripts/build_site.sh` assembles the static site (web/ + wasm, no tests) into `dist/site`; `.github/workflows/pages.yml` builds and deploys it.
- MIDI input: `web/src/midi.mjs` parses note-on messages (C4-B5 maps to the 24 keys) and the header MIDI button asks for Web MIDI access on click; notes outside the range show a status message.
- `web/tunepc.mjs` — dependency-free JS loader wrapping the exports in a `Model` class.
- `web/src/notes.mjs` (note/sequence encoding), `web/src/audio.mjs` (Web Audio playback), `web/index.html` + `web/src/app.mjs` (piano keyboard, melody strip, predicted next note). `web/src/shortcuts.mjs` holds the keyboard map (`a w s e d f …` play notes, Space plays, Enter plays the prediction, Backspace undoes, Esc clears, `?` help). Serve the repo root with any static server and open `/web/`.

Invariants: predictions always sum to 1; training is deterministic for a seed; no allocation-free guarantees yet.

## Setup
Prerequisites: Rust stable with the `wasm32-unknown-unknown` target (`rustup target add wasm32-unknown-unknown`) and Node 20+.
```
bash check.sh        # fmt, clippy, Rust tests, WASM build + Node parity tests
cargo build -p tunepc --target wasm32-unknown-unknown --release   # -> target/wasm32-unknown-unknown/release/tunepc.wasm
cargo test           # unit tests only
```

## Demo
Planned. Day 1 behaviour is visible through the tests, e.g. `cargo test learns_repeating_melody`: surprise on a repeated 8-note melody drops from ~ln(6) to under 0.3 nats.

## Design decisions & trade-offs
- Single hidden layer first; hierarchy is a stretch goal.
- Own PRNG instead of `rand` to keep WASM small and results reproducible.
- No wasm-bindgen: a tiny C-ABI keeps the build toolchain minimal.
- Learning rate and relaxation settings were tuned on small test sequences only.

See [RELEASE_NOTES.md](RELEASE_NOTES.md) for what v1 contains and its known limits.

## Roadmap
- [x] Day 1: core model and tests
- [x] WASM build and loader
- [x] Melody input and audio (verified in headless Chromium)
- [~] Visualisations (charts built and unit-tested; browser test pending)
- [~] Product UI (theme, shortcuts, responsive CSS written; not yet browser-tested) and Pages deploy
- [x] Presets, save/load, text mode and benchmark (WASM ~278k obs/s vs 20k budget; flows verified in headless Chromium)

## License
MIT. See [LICENSE](LICENSE).
