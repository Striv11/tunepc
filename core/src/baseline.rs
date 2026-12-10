//! Online order-`k` n-gram baseline with add-`alpha` smoothing.
//!
//! Used to put the predictive-coding model's surprise in context: a counting
//! model is the obvious thing to beat on repeated sequences.

use std::collections::HashMap;

pub struct NGram {
    vocab: usize,
    order: usize,
    alpha: f32,
    counts: HashMap<Vec<usize>, Vec<f32>>,
    history: Vec<usize>,
}

impl NGram {
    /// `order` = number of previous symbols used as context (0 = unigram).
    pub fn new(vocab: usize, order: usize, alpha: f32) -> Self {
        assert!(vocab > 0 && alpha > 0.0);
        NGram {
            vocab,
            order,
            alpha,
            counts: HashMap::new(),
            history: Vec::new(),
        }
    }

    fn context(&self) -> &[usize] {
        let n = self.history.len();
        &self.history[n.saturating_sub(self.order)..]
    }

    /// Current predictive distribution over the next symbol.
    pub fn prediction(&self) -> Vec<f32> {
        let zero = vec![0.0; self.vocab];
        let c = self.counts.get(self.context()).unwrap_or(&zero);
        let total: f32 = c.iter().sum::<f32>() + self.alpha * self.vocab as f32;
        c.iter().map(|&x| (x + self.alpha) / total).collect()
    }

    /// Returns surprise (-ln p) of `symbol`, then learns from it.
    pub fn observe(&mut self, symbol: usize) -> f32 {
        assert!(symbol < self.vocab);
        let s = -self.prediction()[symbol].ln();
        let vocab = self.vocab;
        let ctx = self.context().to_vec();
        self.counts.entry(ctx).or_insert_with(|| vec![0.0; vocab])[symbol] += 1.0;
        self.history.push(symbol);
        s
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prediction_is_a_distribution() {
        let mut g = NGram::new(5, 2, 0.5);
        for s in [1, 2, 3, 1, 2] {
            g.observe(s);
        }
        let p = g.prediction();
        assert!((p.iter().sum::<f32>() - 1.0).abs() < 1e-5);
    }

    #[test]
    fn untrained_surprise_is_log_vocab() {
        let mut g = NGram::new(8, 1, 1.0);
        assert!((g.observe(3) - 8f32.ln()).abs() < 1e-5);
    }

    #[test]
    fn order_zero_cannot_resolve_context_but_order_one_can() {
        let seq = [0, 1, 0, 2, 3, 2];
        let run = |order| {
            let mut g = NGram::new(4, order, 0.1);
            let mut last = 0.0;
            for r in 0..50 {
                let mut t = 0.0;
                for &s in &seq {
                    t += g.observe(s);
                }
                if r == 49 {
                    last = t / seq.len() as f32;
                }
            }
            last
        };
        // 0 -> {1,2} is ambiguous at order 1 but resolved at order 2.
        assert!(run(2) < 0.1, "order2 {}", run(2));
        assert!(run(1) > run(2) + 0.1);
        assert!(run(0) > run(1));
    }
}
