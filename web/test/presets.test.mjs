import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, presetSymbols, bytesToBase64, base64ToBytes, saveSnapshot, loadSnapshot } from '../src/presets.mjs';
import { VOCAB } from '../src/notes.mjs';

const memStorage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};

test('every preset parses to in-range symbols with unique ids', () => {
  assert.equal(new Set(PRESETS.map((p) => p.id)).size, PRESETS.length);
  for (const p of PRESETS) {
    const s = presetSymbols(p.id);
    assert.ok(s.length >= 8, p.id);
    assert.ok(s.every((x) => Number.isInteger(x) && x >= 0 && x < VOCAB), p.id);
  }
  assert.throws(() => presetSymbols('nope'), /unknown preset/);
});

test('base64 roundtrips arbitrary and large byte arrays', () => {
  const big = Uint8Array.from({ length: 100000 }, (_, i) => (i * 31) % 256);
  assert.deepEqual(base64ToBytes(bytesToBase64(big)), big);
  assert.deepEqual(base64ToBytes(bytesToBase64(new Uint8Array())), new Uint8Array());
});

test('snapshot roundtrip uses the model save/load and keeps the melody', () => {
  const st = memStorage();
  const Model = { load: (b) => ({ loaded: Array.from(b) }) };
  saveSnapshot(st, { save: () => Uint8Array.from([1, 2, 255]) }, [3, 4, 5]);
  const snap = loadSnapshot(st, Model);
  assert.deepEqual(snap.model.loaded, [1, 2, 255]);
  assert.deepEqual(snap.symbols, [3, 4, 5]);
});

test('missing or corrupt snapshots yield null and corrupt ones are removed', () => {
  const st = memStorage();
  const Model = { load: () => { throw new Error('invalid saved model'); } };
  assert.equal(loadSnapshot(st, Model), null);
  st.setItem('tunepc.model.v1', '{not json');
  assert.equal(loadSnapshot(st, Model), null);
  assert.equal(st.getItem('tunepc.model.v1'), null);
  saveSnapshot(st, { save: () => new Uint8Array([9]) }, [1]);
  assert.equal(loadSnapshot(st, Model), null);
  assert.equal(st.getItem('tunepc.model.v1'), null);
});
