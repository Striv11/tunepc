//! Prints per-step surprise for `dump <seed> <symbols...>` (vocab 6, hidden 24).
//! Used by the Node test to compare WASM against native output.
use tunepc::{Config, Model};

fn main() {
    let args: Vec<u64> = std::env::args()
        .skip(1)
        .map(|a| a.parse().unwrap())
        .collect();
    let mut cfg = Config::new(6);
    cfg.seed = args[0];
    let mut m = Model::new(cfg);
    for &s in &args[1..] {
        println!("{:?}", m.observe(s as usize).surprise);
    }
}
