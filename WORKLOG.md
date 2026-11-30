# Work log

Newest entries at the bottom. Each entry records what actually changed, what was learned, and what comes next.

## 2026-11-30 — Day 1
- Chose a Rust→WASM predictive-coding sequence learner (backlog: Cognition & AI).
- Implemented `tunepc` core: SplitMix64 RNG and a model with relaxation inference and local learning rules; 9 unit tests.
- Learned: the first parameters (small recurrent weights, prior weight 0.5) gave no context memory — surprise matched a memoryless predictor. Larger initial `A` (1.5/√h) and prior weight 1.0 fixed it, but it needs ~3000 repetitions on the toy context task.
- Next: WASM C-ABI exports and a Node test comparing against native output.
