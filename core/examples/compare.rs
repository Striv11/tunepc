//! Surprise of the predictive-coding model vs n-gram baselines on repeated sequences:
//! `cargo run --release -p tunepc --example compare`
use tunepc::baseline::NGram;
use tunepc::{Config, Model};

fn main() {
    let tasks: [(&str, usize, Vec<usize>); 3] = [
        ("melody (8 notes)", 6, vec![0, 2, 4, 2, 0, 3, 5, 3]),
        ("context (0 1 0 2)", 3, vec![0, 1, 0, 2]),
        (
            "long (0..5 twice, 5 0 3 1)",
            6,
            vec![0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 5, 0, 3, 1],
        ),
    ];
    println!("mean surprise (nats) in repetition windows; lower is better");
    println!(
        "{:<28}{:>8}{:>8}{:>8}{:>8}",
        "task / reps", "pc", "ng1", "ng2", "ng3"
    );
    for (name, vocab, seq) in &tasks {
        for &(from, to) in &[(0usize, 5usize), (5, 30), (200, 210)] {
            let mut pc = Model::new(Config::new(*vocab));
            let mut ng: Vec<NGram> = (1..=3).map(|o| NGram::new(*vocab, o, 0.1)).collect();
            let mut sums = [0f32; 4];
            let mut n = 0f32;
            for rep in 0..to {
                for &s in seq {
                    let a = pc.observe(s).surprise;
                    let b: Vec<f32> = ng.iter_mut().map(|g| g.observe(s)).collect();
                    if rep >= from {
                        sums[0] += a;
                        for i in 0..3 {
                            sums[i + 1] += b[i];
                        }
                        n += 1.0;
                    }
                }
            }
            println!(
                "{:<28}{:>8.3}{:>8.3}{:>8.3}{:>8.3}",
                format!("{name} {from}-{to}"),
                sums[0] / n,
                sums[1] / n,
                sums[2] / n,
                sums[3] / n
            );
        }
    }
}
