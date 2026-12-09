# tunepc v1 (draft)

A predictive-coding sequence learner in Rust, compiled to dependency-free WASM, with an in-browser UI.

## What's in it
- Rust core: seeded SplitMix64 RNG, single-hidden-layer predictive-coding model with iterative relaxation and local (error x activity) learning; deterministic for a seed.
- C-ABI WASM exports plus a small JS loader (no wasm-bindgen, no npm dependencies).
- Versioned, validated model save/load (`TPC1`), also persisted to localStorage from the UI.
- Browser UI: piano keyboard, melody strip, Web Audio playback of the melody and the predicted next note, preset melodies, next-note probability bars, surprise timeline with spike markers, latent-state heatmap, text mode (32-symbol vocabulary), keyboard shortcuts, light/dark theme, responsive down to 390px.
- Quality gate `check.sh`: fmt, clippy, Rust tests, JS unit tests, WASM parity with native, a >= 20k obs/s perf budget (measured ~278k obs/s), headless-Chromium core-flow test with a zero-console-error check, and site packaging test.

## Known limits
- Tuned on small sequences only; one hidden layer, no hierarchy.
- The browser test is a CDP script, not Playwright; it does not assert the surprise spike in the page (covered by unit tests of the spike logic).
- The GitHub Pages deploy workflow exists but its first run is unconfirmed, so the README links no live demo yet.
