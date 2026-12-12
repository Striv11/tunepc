// Dependency-free loader for tunepc.wasm (works in Node and browsers).
export async function loadTunepc(source) {
  const bytes = source instanceof ArrayBuffer || ArrayBuffer.isView(source) ? source : await source;
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const x = instance.exports;

  class Model {
    constructor({ vocab, hidden = 24, seed = 1, learnRate = 0.1, slow = 0, slowDecay = 0.9, slowRate = 0.5 }) {
      this.h = x.tunepc_new_layered(vocab, hidden, seed, learnRate, slow, slowDecay, slowRate);
      if (!this.h) throw new Error('tunepc: invalid model parameters');
      this.vocab = vocab;
      this.hidden = hidden;
    }
    /** Serialise weights + state to a Uint8Array (store it, e.g. base64 in localStorage). */
    save() {
      const n = x.tunepc_save_size(this.h);
      const p = x.tunepc_alloc(n);
      try {
        if (x.tunepc_save(this.h, p, n) !== n) throw new Error('tunepc: save failed');
        return Uint8Array.from(new Uint8Array(x.memory.buffer, p, n));
      } finally {
        x.tunepc_dealloc(p, n);
      }
    }
    /** Restore a model from bytes produced by save(); throws on invalid data. */
    static load(bytes) {
      const n = bytes.length;
      const p = x.tunepc_alloc(n);
      let h;
      try {
        new Uint8Array(x.memory.buffer, p, n).set(bytes);
        h = x.tunepc_load(p, n);
      } finally {
        x.tunepc_dealloc(p, n);
      }
      if (!h) throw new Error('tunepc: invalid saved model');
      const m = Object.create(Model.prototype);
      m.h = h;
      m.vocab = x.tunepc_vocab(h);
      m.hidden = x.tunepc_hidden(h);
      return m;
    }
    observe(symbol) {
      const s = x.tunepc_observe(this.h, symbol);
      if (Number.isNaN(s)) throw new RangeError(`tunepc: symbol ${symbol} out of range`);
      return s;
    }
    observeAll(symbols) {
      const n = symbols.length;
      const inP = x.tunepc_alloc(n * 4);
      const outP = x.tunepc_alloc(n * 4);
      try {
        new Uint32Array(x.memory.buffer, inP, n).set(symbols);
        const done = x.tunepc_observe_all(this.h, inP, outP, n);
        if (done !== n) throw new RangeError('tunepc: symbol out of range');
        return Float32Array.from(new Float32Array(x.memory.buffer, outP, n));
      } finally {
        x.tunepc_dealloc(inP, n * 4);
        x.tunepc_dealloc(outP, n * 4);
      }
    }
    prediction() {
      return Float32Array.from(new Float32Array(x.memory.buffer, x.tunepc_prediction(this.h), this.vocab));
    }
    state() {
      return Float32Array.from(new Float32Array(x.memory.buffer, x.tunepc_state(this.h), this.hidden));
    }
    resetState() { x.tunepc_reset_state(this.h); }
    free() { if (this.h) { x.tunepc_free(this.h); this.h = 0; } }
  }
  return { Model };
}
