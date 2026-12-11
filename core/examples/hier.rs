//! Single-layer vs two-layer (slow layer) model on sequences with phrase-level structure:
//! `cargo run --release -p tunepc --example hier`
use tunepc::{Config, Model};

fn run(
    seq: &[usize],
    vocab: usize,
    slow: usize,
    rate: f32,
    decay: f32,
    reps: usize,
    seed: u64,
) -> (f32, f32) {
    let mut cfg = Config::new(vocab);
    cfg.slow = slow;
    cfg.slow_rate = rate;
    cfg.slow_decay = decay;
    cfg.seed = seed;
    let mut m = Model::new(cfg);
    let (mut early, mut late) = (0.0, 0.0);
    for rep in 0..reps {
        let mut sum = 0.0;
        for &s in seq {
            sum += m.observe(s).surprise;
        }
        if rep < 30 {
            early += sum;
        }
        if rep >= reps - 10 {
            late += sum;
        }
    }
    (
        early / (30 * seq.len()) as f32,
        late / (10 * seq.len()) as f32,
    )
}

fn main() {
    // Phrase A = 0 1 2 3, phrase B = 0 1 2 4 (same prefix; only the phrase index disambiguates).
    let (a, b) = ([0, 1, 2, 3], [0, 1, 2, 4]);
    let block = |pat: &[&[usize; 4]]| -> Vec<usize> {
        pat.iter().flat_map(|p| p.iter().copied()).collect()
    };
    let tasks = [
        ("AABB", block(&[&a, &a, &b, &b])),
        (
            "A6B6",
            block(&[&a, &a, &a, &a, &a, &a, &b, &b, &b, &b, &b, &b]),
        ),
        ("AAAB", block(&[&a, &a, &a, &b])),
        ("AABAB B", block(&[&a, &a, &b, &a, &b, &b])),
    ];
    println!("mean surprise (nats), mean of 5 seeds: first 30 reps / last 10 of 400");
    println!("{:<10}{:>8}{:>10}{:>10}", "task", "slow", "early", "late");
    for (name, seq) in &tasks {
        for (slow, rate, decay) in [
            (0usize, 0.5f32, 0.9f32),
            (8, 0.5, 0.9),
            (8, 2.0, 0.95),
            (8, 5.0, 0.98),
        ] {
            let (mut e, mut l) = (0.0, 0.0);
            for seed in 1..=5 {
                let (x, y) = run(seq, 5, slow, rate, decay, 400, seed);
                e += x / 5.0;
                l += y / 5.0;
            }
            println!(
                "{:<10}{:>4}{:>6}{:>6}{:>10.3}{:>10.3}",
                name, slow, rate, decay, e, l
            );
        }
    }
}
