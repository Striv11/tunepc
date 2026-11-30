// Dependency-free loader for tunepc.wasm (works in Node and browsers).
export async function loadTunepc(source) {
  const bytes = source instanceof ArrayBuffer || ArrayBuffer.isView(source) ? source : await source;
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const x = instance.exports;

  class Model {
    constructor({ vocab, hidden = 24, seed = 1, learnRate = 0.1 }) {
      this.h = x.tunepc_new(vocab, hidden, seed, learnRate);
      if (!this.h) throw new Error('tunepc: invalid model parameters');
      this.vocab = vocab;
      this.hidden = hidden;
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
