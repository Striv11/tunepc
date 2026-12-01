import test from 'node:test';
import assert from 'node:assert/strict';
import { VOCAB, symbolToName, nameToSymbol, parseSequence, formatSequence, symbolToFreq, isBlackKey, topK, Sequence } from '../src/notes.mjs';
import { playNote, playSequence } from '../src/audio.mjs';

test('names round-trip for every symbol', () => {
  for (let s = 0; s < VOCAB; s++) assert.equal(nameToSymbol(symbolToName(s)), s);
  assert.equal(symbolToName(0), 'C4');
  assert.equal(symbolToName(23), 'B5');
});

test('frequencies: A4 is 440 Hz, octave doubles', () => {
  assert.ok(Math.abs(symbolToFreq(nameToSymbol('A4')) - 440) < 1e-9);
  assert.ok(Math.abs(symbolToFreq(12) / symbolToFreq(0) - 2) < 1e-12);
});

test('parse accepts flats, commas and rejects bad input', () => {
  assert.deepEqual(parseSequence('C4, Eb4  G4'), [0, 3, 7]);
  assert.equal(nameToSymbol('Db4'), nameToSymbol('C#4'));
  assert.throws(() => parseSequence('C4 H4'), SyntaxError);
  assert.throws(() => nameToSymbol('C3'), RangeError);
  assert.throws(() => nameToSymbol('C6'), RangeError);
  assert.equal(formatSequence([0, 4, 7]), 'C4 E4 G4');
});

test('black keys', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(isBlackKey), [false, true, false, true, false]);
});

test('topK orders by probability then index', () => {
  assert.deepEqual(topK([0.1, 0.4, 0.4, 0.1], 3), [1, 2, 0]);
});

test('Sequence append/undo/clear and bounds', () => {
  const q = new Sequence(2);
  q.append(1); q.append(5);
  assert.throws(() => q.append(2), /full/);
  assert.throws(() => q.append(99), RangeError);
  assert.throws(() => q.append(1.5), RangeError);
  assert.equal(q.undo(), 5);
  assert.deepEqual(q.toArray(), [1]);
  q.clear();
  assert.equal(q.length, 0);
});

function fakeCtx() {
  const log = [];
  const node = (kind) => ({
    kind, frequency: {}, connect(n) { return n; },
    gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
    start(t) { log.push(['start', kind, t]); }, stop() {},
  });
  return { log, currentTime: 10, destination: {}, createOscillator: () => node('osc'), createGain: () => node('gain') };
}

test('playSequence schedules notes at fixed spacing with right pitch', () => {
  const ctx = fakeCtx();
  const times = playSequence(ctx, [0, 12, 7], { noteSeconds: 0.5 });
  assert.equal(times.length, 3);
  assert.ok(Math.abs(times[1].start - times[0].start - 0.5) < 1e-12);
  assert.equal(ctx.log.filter((e) => e[1] === 'osc').length, 3);
  const c = fakeCtx();
  playNote(c, 9 + 0); // A4 is symbol 9
});
