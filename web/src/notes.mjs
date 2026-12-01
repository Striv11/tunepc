// Pure note/sequence helpers. A "symbol" is an index 0..VOCAB-1 into two chromatic
// octaves starting at C4 (MIDI 60). These indices are what the model observes.
export const BASE_MIDI = 60;
export const VOCAB = 24;
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function checkSymbol(s) {
  if (!Number.isInteger(s) || s < 0 || s >= VOCAB) throw new RangeError(`note symbol ${s} out of range 0..${VOCAB - 1}`);
}

export function symbolToMidi(s) { checkSymbol(s); return BASE_MIDI + s; }
export function midiToFreq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
export function symbolToFreq(s) { return midiToFreq(symbolToMidi(s)); }
export function isBlackKey(s) { checkSymbol(s); return NAMES[s % 12].includes('#'); }

export function symbolToName(s) {
  const midi = symbolToMidi(s);
  return `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

export function nameToSymbol(name) {
  const m = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(String(name).trim());
  if (!m) throw new SyntaxError(`invalid note name: ${JSON.stringify(name)}`);
  const natural = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()];
  const shift = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const s = (Number(m[3]) + 1) * 12 + natural + shift - BASE_MIDI;
  checkSymbol(s);
  return s;
}

/** Parse "C4 D4 E4" (whitespace or comma separated) into symbols. */
export function parseSequence(text) {
  return String(text).split(/[\s,]+/).filter(Boolean).map(nameToSymbol);
}

export function formatSequence(symbols) { return symbols.map(symbolToName).join(' '); }

/** Indices of the k most probable symbols, most likely first (ties: lower index). */
export function topK(probs, k = 3) {
  return Array.from(probs, (p, i) => [p, i])
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .slice(0, k)
    .map(([, i]) => i);
}

/** The melody the user is building: bounded, with undo. */
export class Sequence {
  constructor(maxLength = 256) { this.maxLength = maxLength; this.notes = []; }
  append(s) {
    checkSymbol(s);
    if (this.notes.length >= this.maxLength) throw new RangeError('sequence full');
    this.notes.push(s);
    return this.notes.length;
  }
  undo() { return this.notes.pop(); }
  clear() { this.notes = []; }
  get length() { return this.notes.length; }
  toArray() { return this.notes.slice(); }
}
