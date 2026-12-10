//! Online predictive-coding sequence learner.
//!
//! A latent state `r` generates a prediction of the next symbol through `W`
//! (softmax over the vocabulary) and is itself predicted from the previous
//! state through `A` (`r_hat = tanh(A r_prev)`). On every observation the
//! state is relaxed to reduce both prediction errors, then `W` and `A` are
//! updated with local, error-times-activity rules. No backprop through time.

pub mod baseline;
pub mod ffi;
pub mod model;
pub mod rng;

pub use model::{Config, Model, Step};
