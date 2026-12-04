// Preset melodies (as note-name text parsed by notes.mjs) and model persistence helpers.
import { parseSequence } from './notes.mjs';

export const PRESETS = [
  { id: 'c-major', name: 'C major scale', text: 'C4 D4 E4 F4 G4 A4 B4 C5 B4 A4 G4 F4 E4 D4 C4' },
  { id: 'a-minor', name: 'A natural minor scale', text: 'A4 B4 C5 D5 E5 F5 G5 A5 G5 F5 E5 D5 C5 B4 A4' },
  { id: 'pentatonic', name: 'Pentatonic run', text: 'C4 D4 E4 G4 A4 C5 A4 G4 E4 D4' },
  { id: 'twinkle', name: 'Twinkle, twinkle (folk)', text: 'C4 C4 G4 G4 A4 A4 G4 F4 F4 E4 E4 D4 D4 C4' },
  { id: 'ode', name: 'Ode to Joy', text: 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4 D4 D4' },
  { id: 'broken', name: 'Pattern with a twist', text: 'C4 E4 G4 E4 C4 E4 G4 E4 C4 E4 G4 E4 C4 E4 G4 B4' },
];

/** Resolve a preset to symbols; throws on unknown id. */
export function presetSymbols(id) {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new RangeError(`unknown preset: ${id}`);
  return parseSequence(p.text);
}

export function bytesToBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function base64ToBytes(str) {
  const s = atob(str);
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

const KEY = 'tunepc.model.v1';

/** Persist a model snapshot plus the melody that produced it. `storage` is localStorage-like. */
export function saveSnapshot(storage, model, symbols) {
  storage.setItem(KEY, JSON.stringify({ v: 1, model: bytesToBase64(model.save()), symbols: [...symbols] }));
}

/** Returns { model, symbols } or null when nothing valid is stored (corrupt data is discarded). */
export function loadSnapshot(storage, Model) {
  const raw = storage.getItem(KEY);
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    if (d.v !== 1 || !Array.isArray(d.symbols)) throw new Error('bad snapshot');
    return { model: Model.load(base64ToBytes(d.model)), symbols: d.symbols };
  } catch {
    storage.removeItem(KEY);
    return null;
  }
}
