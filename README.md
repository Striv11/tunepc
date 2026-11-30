# tunepc

> A brain-inspired predictive-coding model that learns melodies and text patterns online, written in Rust → WASM, with its predictions and surprise visualised in the browser.

![CI](https://github.com/Striv11/tunepc/actions/workflows/ci.yml/badge.svg)

**Live demo:** planned (GitHub Pages, Day 7)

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
- Planned: C-ABI WASM exports, TypeScript web UI (canvas visualisations, Web Audio).

Invariants: predictions always sum to 1; training is deterministic for a seed; no allocation-free guarantees yet.

## Setup
Prerequisites: Rust stable (and the `wasm32-unknown-unknown` target from Day 2).
```
bash check.sh        # fmt, clippy, tests
cargo test           # unit tests only
```

## Demo
Planned. Day 1 behaviour is visible through the tests, e.g. `cargo test learns_repeating_melody`: surprise on a repeated 8-note melody drops from ~ln(6) to under 0.3 nats.

## Design decisions & trade-offs
- Single hidden layer first; hierarchy is a stretch goal.
- Own PRNG instead of `rand` to keep WASM small and results reproducible.
- No wasm-bindgen: a tiny C-ABI keeps the build toolchain minimal.
- Learning rate and relaxation settings were tuned on small test sequences only.

## Roadmap
- [x] Day 1: core model and tests
- [ ] WASM build and loader
- [ ] Melody input and audio
- [ ] Visualisations
- [ ] Product UI and Pages deploy
- [ ] Benchmarks and presets

## License
MIT. See [LICENSE](LICENSE).
