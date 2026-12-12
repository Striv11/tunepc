//! Minimal C-ABI over [`Model`] for use from WASM (or any C caller).
//!
//! Handles are opaque pointers created by `tunepc_new` and released with
//! `tunepc_free`. Pointers returned by `tunepc_prediction` / `tunepc_state`
//! are borrowed views valid until the next call that mutates the model.
//! Errors never unwind across the boundary: invalid input yields NaN / null.

use crate::model::{Config, Model};

/// Create a single-layer model. Returns null on invalid parameters.
#[no_mangle]
pub extern "C" fn tunepc_new(vocab: u32, hidden: u32, seed: u32, learn_rate: f32) -> *mut Model {
    tunepc_new_layered(vocab, hidden, seed, learn_rate, 0, 0.9, 0.5)
}

/// Create a model with an optional slow layer (`slow` = 0 disables it).
/// `slow_decay` must be in [0, 1) and `slow_rate` finite and >= 0.
/// Returns null on invalid parameters.
#[no_mangle]
pub extern "C" fn tunepc_new_layered(
    vocab: u32,
    hidden: u32,
    seed: u32,
    learn_rate: f32,
    slow: u32,
    slow_decay: f32,
    slow_rate: f32,
) -> *mut Model {
    if vocab < 2
        || hidden < 1
        || vocab > 4096
        || hidden > 4096
        || slow > 4096
        || !learn_rate.is_finite()
        || learn_rate <= 0.0
        || !(0.0..1.0).contains(&slow_decay)
        || !slow_rate.is_finite()
        || slow_rate < 0.0
    {
        return std::ptr::null_mut();
    }
    let mut cfg = Config::new(vocab as usize);
    cfg.hidden = hidden as usize;
    cfg.seed = seed as u64;
    cfg.learn_rate = learn_rate;
    cfg.slow = slow as usize;
    cfg.slow_decay = slow_decay;
    cfg.slow_rate = slow_rate;
    Box::into_raw(Box::new(Model::new(cfg)))
}

/// # Safety
/// `m` must be null or a pointer from `tunepc_new` not yet freed.
#[no_mangle]
pub unsafe extern "C" fn tunepc_free(m: *mut Model) {
    if !m.is_null() {
        drop(Box::from_raw(m));
    }
}

/// Observe a symbol; returns its surprise in nats, or NaN if invalid.
///
/// # Safety
/// `m` must be null or a live handle from `tunepc_new`.
#[no_mangle]
pub unsafe extern "C" fn tunepc_observe(m: *mut Model, symbol: u32) -> f32 {
    match m.as_mut() {
        Some(model) if (symbol as usize) < model.vocab() => model.observe(symbol as usize).surprise,
        _ => f32::NAN,
    }
}

/// Observe a whole sequence; writes one surprise per symbol into `out`.
/// Returns the number written (stops early at an invalid symbol).
///
/// # Safety
/// `symbols` and `out` must point to `len` valid elements.
#[no_mangle]
pub unsafe extern "C" fn tunepc_observe_all(
    m: *mut Model,
    symbols: *const u32,
    out: *mut f32,
    len: u32,
) -> u32 {
    let Some(model) = m.as_mut() else { return 0 };
    if len == 0 || symbols.is_null() || out.is_null() {
        return 0;
    }
    let syms = std::slice::from_raw_parts(symbols, len as usize);
    let out = std::slice::from_raw_parts_mut(out, len as usize);
    let mut n = 0;
    for (&s, o) in syms.iter().zip(out.iter_mut()) {
        if (s as usize) >= model.vocab() {
            break;
        }
        *o = model.observe(s as usize).surprise;
        n += 1;
    }
    n
}

/// # Safety
/// `m` must be null or a live handle.
#[no_mangle]
pub unsafe extern "C" fn tunepc_reset_state(m: *mut Model) {
    if let Some(model) = m.as_mut() {
        model.reset_state();
    }
}

/// Pointer to the `tunepc_vocab` predicted probabilities (null for a null handle).
///
/// # Safety
/// `m` must be null or a live handle.
#[no_mangle]
pub unsafe extern "C" fn tunepc_prediction(m: *const Model) -> *const f32 {
    m.as_ref()
        .map_or(std::ptr::null(), |x| x.prediction().as_ptr())
}

/// # Safety
/// `m` must be null or a live handle.
#[no_mangle]
pub unsafe extern "C" fn tunepc_vocab(m: *const Model) -> u32 {
    m.as_ref().map_or(0, |x| x.vocab() as u32)
}

/// Pointer to the latent state; length is `tunepc_hidden`.
///
/// # Safety
/// `m` must be null or a live handle.
#[no_mangle]
pub unsafe extern "C" fn tunepc_state(m: *const Model) -> *const f32 {
    m.as_ref().map_or(std::ptr::null(), |x| x.state().as_ptr())
}

/// # Safety
/// `m` must be null or a live handle.
#[no_mangle]
pub unsafe extern "C" fn tunepc_hidden(m: *const Model) -> u32 {
    m.as_ref().map_or(0, |x| x.state().len() as u32)
}

/// Size in bytes of the serialised model, or 0 for a null handle.
///
/// # Safety
/// `m` must be null or a live handle.
#[no_mangle]
pub unsafe extern "C" fn tunepc_save_size(m: *const Model) -> u32 {
    m.as_ref().map_or(0, |x| x.to_bytes().len() as u32)
}

/// Serialise into `out` (capacity `len`). Returns bytes written, or 0 if the
/// handle is null or the buffer is too small.
///
/// # Safety
/// `out` must point to `len` writable bytes.
#[no_mangle]
pub unsafe extern "C" fn tunepc_save(m: *const Model, out: *mut u8, len: u32) -> u32 {
    let Some(model) = m.as_ref() else { return 0 };
    let bytes = model.to_bytes();
    if out.is_null() || bytes.len() > len as usize {
        return 0;
    }
    std::ptr::copy_nonoverlapping(bytes.as_ptr(), out, bytes.len());
    bytes.len() as u32
}

/// Restore a model from `len` bytes. Returns null if the data is invalid.
///
/// # Safety
/// `data` must point to `len` readable bytes.
#[no_mangle]
pub unsafe extern "C" fn tunepc_load(data: *const u8, len: u32) -> *mut Model {
    if data.is_null() {
        return std::ptr::null_mut();
    }
    match Model::from_bytes(std::slice::from_raw_parts(data, len as usize)) {
        Some(m) => Box::into_raw(Box::new(m)),
        None => std::ptr::null_mut(),
    }
}

/// Allocate `len` bytes in module memory for the host to write into.
#[no_mangle]
pub extern "C" fn tunepc_alloc(len: u32) -> *mut u8 {
    let mut v = vec![0u8; len.max(1) as usize].into_boxed_slice();
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// # Safety
/// `p`/`len` must come from a matching `tunepc_alloc`.
#[no_mangle]
pub unsafe extern "C" fn tunepc_dealloc(p: *mut u8, len: u32) {
    if !p.is_null() {
        drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(
            p,
            len.max(1) as usize,
        )));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn handle_lifecycle_and_matches_model() {
        let mut cfg = Config::new(6);
        cfg.seed = 7;
        let mut reference = Model::new(cfg);
        let m = tunepc_new(6, 24, 7, 0.1);
        assert!(!m.is_null());
        unsafe {
            for s in [0u32, 3, 2, 5, 0, 3] {
                let a = tunepc_observe(m, s);
                let b = reference.observe(s as usize).surprise;
                assert_eq!(a, b);
            }
            let p = std::slice::from_raw_parts(tunepc_prediction(m), tunepc_vocab(m) as usize);
            assert_eq!(p, reference.prediction());
            assert_eq!(tunepc_hidden(m), 24);
            tunepc_free(m);
            tunepc_free(std::ptr::null_mut());
        }
    }

    #[test]
    fn layered_handle_matches_model_and_validates() {
        let mut cfg = Config::new(6);
        cfg.seed = 3;
        cfg.slow = 8;
        cfg.slow_decay = 0.8;
        cfg.slow_rate = 0.3;
        let mut reference = Model::new(cfg);
        let m = tunepc_new_layered(6, 24, 3, 0.1, 8, 0.8, 0.3);
        assert!(!m.is_null());
        unsafe {
            for s in [0u32, 3, 2, 5, 0, 3, 2, 5] {
                assert_eq!(tunepc_observe(m, s), reference.observe(s as usize).surprise);
            }
            tunepc_free(m);
        }
        assert!(tunepc_new_layered(6, 24, 3, 0.1, 8, 1.0, 0.3).is_null());
        assert!(tunepc_new_layered(6, 24, 3, 0.1, 8, f32::NAN, 0.3).is_null());
        assert!(tunepc_new_layered(6, 24, 3, 0.1, 8, 0.8, -1.0).is_null());
        assert!(tunepc_new_layered(6, 24, 3, 0.1, 9999, 0.8, 0.3).is_null());
    }

    #[test]
    fn invalid_input_is_reported_not_panicked() {
        assert!(tunepc_new(1, 24, 1, 0.1).is_null());
        assert!(tunepc_new(6, 0, 1, 0.1).is_null());
        assert!(tunepc_new(6, 24, 1, f32::NAN).is_null());
        let m = tunepc_new(6, 8, 1, 0.1);
        unsafe {
            assert!(tunepc_observe(m, 6).is_nan());
            assert!(tunepc_observe(std::ptr::null_mut(), 0).is_nan());
            let syms = [1u32, 2, 99, 3];
            let mut out = [0f32; 4];
            assert_eq!(tunepc_observe_all(m, syms.as_ptr(), out.as_mut_ptr(), 4), 2);
            tunepc_free(m);
        }
    }

    #[test]
    fn save_and_load_through_the_abi() {
        let m = tunepc_new(5, 8, 3, 0.1);
        unsafe {
            for s in [0u32, 1, 2, 3] {
                tunepc_observe(m, s);
            }
            let n = tunepc_save_size(m);
            let mut buf = vec![0u8; n as usize];
            assert_eq!(tunepc_save(m, buf.as_mut_ptr(), n - 1), 0);
            assert_eq!(tunepc_save(m, buf.as_mut_ptr(), n), n);
            let m2 = tunepc_load(buf.as_ptr(), n);
            assert!(!m2.is_null());
            assert_eq!(tunepc_observe(m, 4), tunepc_observe(m2, 4));
            assert!(tunepc_load(buf.as_ptr(), n - 1).is_null());
            assert!(tunepc_load(std::ptr::null(), 0).is_null());
            tunepc_free(m);
            tunepc_free(m2);
        }
    }

    #[test]
    fn alloc_roundtrip() {
        let p = tunepc_alloc(16);
        unsafe { tunepc_dealloc(p, 16) };
    }
}
