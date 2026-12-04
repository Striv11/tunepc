//! Throughput benchmark: `cargo run --release -p tunepc --example bench`
use std::time::Instant;
use tunepc::model::{Config, Model};

fn main() {
    let mut m = Model::new(Config::new(6));
    let n = 20_000usize;
    for i in 0..1000 {
        m.observe(i % 6);
    }
    let t = Instant::now();
    for i in 0..n {
        m.observe((i * 7 + (i >> 3)) % 6);
    }
    println!("{:.0} obs/s", n as f64 / t.elapsed().as_secs_f64());
}
