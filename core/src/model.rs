use crate::rng::Rng;

#[derive(Clone, Debug)]
pub struct Config {
    pub vocab: usize,
    pub hidden: usize,
    /// Inference relaxation iterations per observation.
    pub infer_steps: usize,
    pub infer_rate: f32,
    /// Weight of the top-down (temporal prior) error during relaxation.
    pub prior_weight: f32,
    pub learn_rate: f32,
    pub seed: u64,
    /// Size of the optional slow layer (0 = disabled, the single-layer model).
    pub slow: usize,
    /// Per-step retention of the slow state (closer to 1 = slower timescale).
    pub slow_decay: f32,
    /// How strongly the fast layer's prediction error drives the slow state.
    pub slow_rate: f32,
}

impl Config {
    pub fn new(vocab: usize) -> Self {
        Config {
            vocab,
            hidden: 24,
            infer_steps: 10,
            infer_rate: 0.2,
            prior_weight: 1.0,
            learn_rate: 0.1,
            seed: 1,
            slow: 0,
            slow_decay: 0.9,
            slow_rate: 0.5,
        }
    }
}

/// Result of observing one symbol.
#[derive(Clone, Debug)]
pub struct Step {
    /// Surprise (-ln p) of the observed symbol under the pre-observation prediction.
    pub surprise: f32,
    /// Prediction error magnitude on the hidden state after relaxation.
    pub state_error: f32,
}

const MAGIC: &[u8; 4] = b"TPC1";
/// Format with a slow layer: TPC1 header, then slow/decay/rate, then the floats incl. B and s.
const MAGIC2: &[u8; 4] = b"TPC2";

pub struct Model {
    cfg: Config,
    /// Output weights, vocab x hidden.
    w: Vec<f32>,
    /// Transition weights, hidden x hidden.
    a: Vec<f32>,
    r: Vec<f32>,
    /// Top-down weights from the slow state to the fast prior, hidden x slow.
    b: Vec<f32>,
    /// Slow latent state (empty when the slow layer is disabled).
    s: Vec<f32>,
    /// Predicted distribution for the next symbol.
    pred: Vec<f32>,
}

fn softmax(logits: &[f32], out: &mut [f32]) {
    let max = logits.iter().cloned().fold(f32::NEG_INFINITY, f32::max);
    let mut sum = 0.0;
    for (o, &l) in out.iter_mut().zip(logits) {
        *o = (l - max).exp();
        sum += *o;
    }
    for o in out.iter_mut() {
        *o /= sum;
    }
}

impl Model {
    pub fn new(cfg: Config) -> Self {
        assert!(cfg.vocab >= 2 && cfg.hidden >= 1, "invalid config");
        let mut rng = Rng::new(cfg.seed);
        let (v, h) = (cfg.vocab, cfg.hidden);
        let w = (0..v * h).map(|_| rng.symmetric(0.1)).collect();
        let a = (0..h * h)
            .map(|_| rng.symmetric(1.5 / (h as f32).sqrt()))
            .collect();
        let hs = cfg.slow;
        let b = (0..h * hs).map(|_| rng.symmetric(0.5)).collect();
        let mut m = Model {
            cfg,
            w,
            a,
            r: vec![0.0; h],
            b,
            s: vec![0.0; hs],
            pred: vec![1.0 / v as f32; v],
        };
        m.refresh_prediction();
        m
    }

    pub fn vocab(&self) -> usize {
        self.cfg.vocab
    }

    /// Current predicted distribution over the next symbol.
    pub fn prediction(&self) -> &[f32] {
        &self.pred
    }

    /// Latent state (for visualisation).
    pub fn state(&self) -> &[f32] {
        &self.r
    }

    /// Slow latent state (empty without a slow layer).
    pub fn slow_state(&self) -> &[f32] {
        &self.s
    }

    pub fn reset_state(&mut self) {
        self.r.iter_mut().for_each(|x| *x = 0.0);
        self.s.iter_mut().for_each(|x| *x = 0.0);
        self.refresh_prediction();
    }

    fn prior(&self, r_prev: &[f32], s_prev: &[f32]) -> Vec<f32> {
        let (h, hs) = (self.cfg.hidden, self.cfg.slow);
        (0..h)
            .map(|i| {
                let row = &self.a[i * h..(i + 1) * h];
                let fast: f32 = row.iter().zip(r_prev).map(|(a, r)| a * r).sum();
                let top: f32 = self.b[i * hs..(i + 1) * hs]
                    .iter()
                    .zip(s_prev)
                    .map(|(b, s)| b * s)
                    .sum();
                (fast + top).tanh()
            })
            .collect()
    }

    fn output(&self, r: &[f32], probs: &mut [f32]) {
        let h = self.cfg.hidden;
        let logits: Vec<f32> = (0..self.cfg.vocab)
            .map(|k| {
                self.w[k * h..(k + 1) * h]
                    .iter()
                    .zip(r)
                    .map(|(w, r)| w * r)
                    .sum()
            })
            .collect();
        softmax(&logits, probs);
    }

    /// Predict the next symbol from the state *after* applying the temporal prior.
    fn refresh_prediction(&mut self) {
        let r_hat = self.prior(&self.r, &self.s);
        let mut p = vec![0.0; self.cfg.vocab];
        self.output(&r_hat, &mut p);
        self.pred = p;
    }

    /// Serialise config, weights and latent state (little-endian, versioned).
    pub fn to_bytes(&self) -> Vec<u8> {
        let c = &self.cfg;
        let mut out = Vec::with_capacity(
            56 + 4 * (self.w.len() + self.a.len() + self.r.len() + self.b.len() + self.s.len()),
        );
        out.extend_from_slice(if c.slow > 0 { MAGIC2 } else { MAGIC });
        out.extend_from_slice(&(c.vocab as u32).to_le_bytes());
        out.extend_from_slice(&(c.hidden as u32).to_le_bytes());
        out.extend_from_slice(&(c.infer_steps as u32).to_le_bytes());
        out.extend_from_slice(&c.infer_rate.to_le_bytes());
        out.extend_from_slice(&c.prior_weight.to_le_bytes());
        out.extend_from_slice(&c.learn_rate.to_le_bytes());
        out.extend_from_slice(&c.seed.to_le_bytes());
        if c.slow > 0 {
            out.extend_from_slice(&(c.slow as u32).to_le_bytes());
            out.extend_from_slice(&c.slow_decay.to_le_bytes());
            out.extend_from_slice(&c.slow_rate.to_le_bytes());
        }
        let floats = self.w.iter().chain(&self.a).chain(&self.r);
        for x in floats.chain(&self.b).chain(&self.s) {
            out.extend_from_slice(&x.to_le_bytes());
        }
        out
    }

    /// Restore a model saved with [`Model::to_bytes`]. Returns `None` for
    /// malformed, truncated, oversized or non-finite data.
    pub fn from_bytes(b: &[u8]) -> Option<Model> {
        if b.len() < 40 || (&b[..4] != MAGIC && &b[..4] != MAGIC2) {
            return None;
        }
        let two = &b[..4] == MAGIC2;
        if two && b.len() < 48 {
            return None;
        }
        let u32_at = |o: usize| u32::from_le_bytes(b[o..o + 4].try_into().unwrap());
        let f32_at = |o: usize| f32::from_le_bytes(b[o..o + 4].try_into().unwrap());
        let (vocab, hidden) = (u32_at(4) as usize, u32_at(8) as usize);
        if !(2..=4096).contains(&vocab) || !(1..=4096).contains(&hidden) {
            return None;
        }
        let cfg = Config {
            vocab,
            hidden,
            infer_steps: u32_at(12) as usize,
            infer_rate: f32_at(16),
            prior_weight: f32_at(20),
            learn_rate: f32_at(24),
            seed: u64::from_le_bytes(b[28..36].try_into().unwrap()),
            slow: if two { u32_at(36) as usize } else { 0 },
            slow_decay: if two { f32_at(40) } else { 0.9 },
            slow_rate: if two { f32_at(44) } else { 0.5 },
        };
        if two && !(1..=4096).contains(&cfg.slow) {
            return None;
        }
        let hs = cfg.slow;
        let (nw, na) = (vocab * hidden, hidden * hidden);
        let (nb, start) = (hidden * hs, if two { 48 } else { 36 });
        let total = nw + na + hidden + nb + hs;
        if cfg.infer_steps > 1000 || b.len() != start + 4 * total {
            return None;
        }
        let floats: Vec<f32> = (0..total).map(|i| f32_at(start + 4 * i)).collect();
        if floats.iter().any(|x| !x.is_finite())
            || ![
                cfg.infer_rate,
                cfg.prior_weight,
                cfg.learn_rate,
                cfg.slow_decay,
                cfg.slow_rate,
            ]
            .iter()
            .all(|x| x.is_finite())
        {
            return None;
        }
        let mut m = Model {
            w: floats[..nw].to_vec(),
            a: floats[nw..nw + na].to_vec(),
            r: floats[nw + na..nw + na + hidden].to_vec(),
            b: floats[nw + na + hidden..nw + na + hidden + nb].to_vec(),
            s: floats[nw + na + hidden + nb..].to_vec(),
            pred: vec![0.0; vocab],
            cfg,
        };
        m.refresh_prediction();
        Some(m)
    }

    /// Observe a symbol: score it, relax the state, learn, and predict the next one.
    pub fn observe(&mut self, symbol: usize) -> Step {
        assert!(symbol < self.cfg.vocab, "symbol out of range");
        let (v, h, hs) = (self.cfg.vocab, self.cfg.hidden, self.cfg.slow);
        let surprise = -(self.pred[symbol].max(1e-9)).ln();

        let r_prev = self.r.clone();
        let s_prev = self.s.clone();
        let r_hat = self.prior(&r_prev, &s_prev);
        let mut r = r_hat.clone();
        let mut probs = vec![0.0; v];

        for _ in 0..self.cfg.infer_steps {
            self.output(&r, &mut probs);
            for j in 0..h {
                // Bottom-up error through W, plus pull towards the temporal prior.
                let mut g = 0.0;
                for k in 0..v {
                    let e = (if k == symbol { 1.0 } else { 0.0 }) - probs[k];
                    g += self.w[k * h + j] * e;
                }
                g += self.cfg.prior_weight * (r_hat[j] - r[j]);
                r[j] += self.cfg.infer_rate * g;
            }
        }

        // Local learning rules.
        self.output(&r, &mut probs);
        let lr = self.cfg.learn_rate;
        for k in 0..v {
            let e = (if k == symbol { 1.0 } else { 0.0 }) - probs[k];
            for j in 0..h {
                self.w[k * h + j] += lr * e * r[j];
            }
        }
        self.s.iter_mut().for_each(|x| *x *= self.cfg.slow_decay);
        let mut state_error = 0.0;
        for i in 0..h {
            let eps = r[i] - r_hat[i];
            state_error += eps * eps;
            let d = eps * (1.0 - r_hat[i] * r_hat[i]);
            for j in 0..h {
                self.a[i * h + j] += lr * d * r_prev[j];
            }
            for j in 0..hs {
                self.b[i * hs + j] += lr * d * s_prev[j];
                // The slow state is inferred to explain the fast layer's error.
                self.s[j] += self.cfg.slow_rate * self.b[i * hs + j] * d;
            }
        }
        for x in self.s.iter_mut() {
            *x = x.tanh();
        }

        self.r = r;
        self.refresh_prediction();
        Step {
            surprise,
            state_error: state_error.sqrt(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mean_surprise(m: &mut Model, seq: &[usize], reps: usize) -> f32 {
        let mut total = 0.0;
        let mut n = 0;
        for _ in 0..reps {
            for &s in seq {
                total += m.observe(s).surprise;
                n += 1;
            }
        }
        total / n as f32
    }

    #[test]
    fn prediction_is_a_distribution() {
        let mut m = Model::new(Config::new(5));
        m.observe(3);
        let p = m.prediction();
        assert_eq!(p.len(), 5);
        assert!((p.iter().sum::<f32>() - 1.0).abs() < 1e-4);
        assert!(p.iter().all(|&x| x > 0.0));
    }

    #[test]
    fn untrained_surprise_is_near_log_vocab() {
        let mut m = Model::new(Config::new(8));
        let s = m.observe(2).surprise;
        assert!((s - 8f32.ln()).abs() < 0.3, "surprise {s}");
    }

    #[test]
    fn learns_repeating_melody() {
        let melody = [0, 2, 4, 2, 0, 3, 5, 3];
        let mut m = Model::new(Config::new(6));
        let early = mean_surprise(&mut m, &melody, 2);
        mean_surprise(&mut m, &melody, 150);
        let late = mean_surprise(&mut m, &melody, 5);
        assert!(early > 1.4, "early {early}");
        assert!(late < 0.3, "late {late}");
    }

    #[test]
    fn learns_repeating_text_with_a_32_symbol_vocab() {
        // "the cat. " encoded like web/src/text.mjs (a-z = 0..25, space = 26, '.' = 27).
        let enc = |c: char| match c {
            'a'..='z' => c as usize - 'a' as usize,
            ' ' => 26,
            _ => 27,
        };
        let text: Vec<usize> = "the cat. ".chars().map(enc).collect();
        let mut m = Model::new(Config::new(32));
        let early = mean_surprise(&mut m, &text, 1);
        mean_surprise(&mut m, &text, 200);
        let late = mean_surprise(&mut m, &text, 3);
        assert!(early > 2.0, "early {early}");
        assert!(late < 0.5, "late {late}");
    }

    #[test]
    fn uses_context_not_just_last_symbol() {
        // 0 is followed by 1 first, then by 2: needs state memory.
        let seq = [0, 1, 0, 2];
        let mut m = Model::new(Config::new(3));
        mean_surprise(&mut m, &seq, 3000);
        let late = mean_surprise(&mut m, &seq, 5);
        assert!(late < 0.15, "late {late}");
    }

    #[test]
    fn detects_a_broken_pattern() {
        let melody = [0, 1, 2, 3];
        let mut m = Model::new(Config::new(4));
        mean_surprise(&mut m, &melody, 200);
        m.observe(0);
        let ok = m.observe(1).surprise;
        m.observe(2);
        let wrong = m.observe(0).surprise; // expected 3
        assert!(wrong > ok + 2.0, "ok {ok} wrong {wrong}");
    }

    #[test]
    fn deterministic_for_a_seed() {
        let run = || {
            let mut m = Model::new(Config::new(4));
            (0..50)
                .map(|i| m.observe(i % 4).surprise)
                .collect::<Vec<_>>()
        };
        assert_eq!(run(), run());
    }

    #[test]
    fn save_load_roundtrip_continues_identically() {
        let mut a = Model::new(Config::new(5));
        mean_surprise(&mut a, &[0, 1, 2, 3, 4], 20);
        let mut b = Model::from_bytes(&a.to_bytes()).unwrap();
        assert_eq!(a.prediction(), b.prediction());
        assert_eq!(a.state(), b.state());
        for s in [1, 4, 2, 2, 0] {
            assert_eq!(a.observe(s).surprise, b.observe(s).surprise);
        }
    }

    #[test]
    fn load_rejects_bad_data() {
        let good = Model::new(Config::new(4)).to_bytes();
        assert!(Model::from_bytes(&[]).is_none());
        assert!(Model::from_bytes(&good[..good.len() - 1]).is_none());
        let mut bad_magic = good.clone();
        bad_magic[0] = b'X';
        assert!(Model::from_bytes(&bad_magic).is_none());
        let mut nan = good.clone();
        let n = nan.len();
        nan[n - 4..].copy_from_slice(&f32::NAN.to_le_bytes());
        assert!(Model::from_bytes(&nan).is_none());
        let mut huge = good;
        huge[4..8].copy_from_slice(&u32::MAX.to_le_bytes());
        assert!(Model::from_bytes(&huge).is_none());
    }

    #[test]
    #[should_panic]
    fn rejects_out_of_range_symbol() {
        Model::new(Config::new(3)).observe(3);
    }

    fn slow_cfg() -> Config {
        let mut c = Config::new(5);
        c.slow = 6;
        c
    }

    #[test]
    fn slow_layer_learns_and_stays_bounded() {
        let seq = [0, 1, 2, 3, 0, 1, 2, 4];
        let mut m = Model::new(slow_cfg());
        let early = mean_surprise(&mut m, &seq, 2);
        mean_surprise(&mut m, &seq, 200);
        let late = mean_surprise(&mut m, &seq, 5);
        assert!(late < 0.5 * early, "early {early} late {late}");
        assert_eq!(m.slow_state().len(), 6);
        assert!(m.slow_state().iter().any(|&x| x != 0.0));
        assert!(m.slow_state().iter().all(|x| x.abs() <= 1.0));
        let p = m.prediction();
        assert!((p.iter().sum::<f32>() - 1.0).abs() < 1e-4);
    }

    #[test]
    fn slow_layer_is_deterministic_and_reset_clears_it() {
        let run = || {
            let mut m = Model::new(slow_cfg());
            (0..50)
                .map(|i| m.observe(i % 5).surprise)
                .collect::<Vec<_>>()
        };
        assert_eq!(run(), run());
        let mut m = Model::new(slow_cfg());
        for i in 0..20 {
            m.observe(i % 5);
        }
        m.reset_state();
        assert!(m.slow_state().iter().all(|&x| x == 0.0));
    }

    #[test]
    fn slow_layer_roundtrips_and_single_layer_keeps_tpc1() {
        let mut m = Model::new(slow_cfg());
        for i in 0..40 {
            m.observe((i * 3) % 5);
        }
        let bytes = m.to_bytes();
        assert_eq!(&bytes[..4], b"TPC2");
        let mut m2 = Model::from_bytes(&bytes).expect("load");
        assert_eq!(m.slow_state(), m2.slow_state());
        assert_eq!(m.observe(2).surprise, m2.observe(2).surprise);
        assert!(Model::from_bytes(&bytes[..bytes.len() - 4]).is_none());

        let plain = Model::new(Config::new(5)).to_bytes();
        assert_eq!(&plain[..4], b"TPC1");
        assert!(Model::from_bytes(&plain).is_some());
    }
}
