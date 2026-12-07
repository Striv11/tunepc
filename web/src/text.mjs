// Text mode: a small character vocabulary so the same model can learn text patterns.
// Symbols: 0-25 = a-z, 26 = space, 27 = '.', 28 = ',', 29 = "'", 30 = '!', 31 = '?'.
// Input is lowercased; other characters are dropped (reported by `encodeText`).

const EXTRA = ' .,\'!?';
export const TEXT_VOCAB = 26 + EXTRA.length;

export function charToSymbol(ch) {
  const c = ch.toLowerCase();
  if (c.length !== 1) return -1;
  const code = c.charCodeAt(0);
  if (code >= 97 && code <= 122) return code - 97;
  const i = EXTRA.indexOf(c);
  return i < 0 ? -1 : 26 + i;
}

export function symbolToChar(s) {
  if (!Number.isInteger(s) || s < 0 || s >= TEXT_VOCAB) throw new RangeError(`text symbol out of range: ${s}`);
  return s < 26 ? String.fromCharCode(97 + s) : EXTRA[s - 26];
}

/** Display form of a symbol (space made visible). */
export function symbolLabel(s) {
  const c = symbolToChar(s);
  return c === ' ' ? '␣' : c;
}

/** Encode text; returns { symbols, dropped } where dropped counts unsupported characters. */
export function encodeText(text) {
  const symbols = [];
  let dropped = 0;
  for (const ch of String(text)) {
    const s = charToSymbol(ch);
    if (s < 0) dropped++;
    else symbols.push(s);
  }
  return { symbols, dropped };
}

export function decodeText(symbols) {
  return symbols.map(symbolToChar).join('');
}

/**
 * Train `model` (vocab TEXT_VOCAB) on symbols, returning per-step surprise.
 * Also returns the mean surprise of the first and last `window` steps, so callers can
 * show whether the model learned.
 */
export function trainOnText(model, symbols, window = 10) {
  const surprises = symbols.map((s) => model.observe(s));
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
  const w = Math.min(window, Math.floor(surprises.length / 2));
  return { surprises, first: mean(surprises.slice(0, w)), last: mean(surprises.slice(surprises.length - w)) };
}

/** Greedily generate `n` characters from the model's current prediction (feeds them back in). */
export function generate(model, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = model.prediction();
    let best = 0;
    for (let k = 1; k < p.length; k++) if (p[k] > p[best]) best = k;
    out.push(best);
    model.observe(best);
  }
  return out;
}
