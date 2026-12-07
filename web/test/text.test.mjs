import test from 'node:test';
import assert from 'node:assert/strict';
import { TEXT_VOCAB, charToSymbol, symbolToChar, symbolLabel, encodeText, decodeText, trainOnText, generate } from '../src/text.mjs';

test('every symbol round-trips through char and back', () => {
  for (let s = 0; s < TEXT_VOCAB; s++) assert.equal(charToSymbol(symbolToChar(s)), s);
  assert.equal(TEXT_VOCAB, 32);
  assert.throws(() => symbolToChar(32), RangeError);
  assert.throws(() => symbolToChar(1.5), RangeError);
  assert.equal(symbolLabel(26), '␣');
});

test('encodeText lowercases, keeps punctuation and counts dropped characters', () => {
  const { symbols, dropped } = encodeText("Hi, Bob's #1!");
  assert.equal(decodeText(symbols), "hi, bob's !");
  assert.equal(dropped, 2);
  assert.deepEqual(encodeText('').symbols, []);
  assert.equal(charToSymbol('ab'), -1);
});

// Deterministic stand-in model: predicts the successor seen most recently after the current symbol.
function fakeModel() {
  const next = new Map();
  let prev = null;
  let last = 0;
  return {
    observe(s) {
      const surprise = prev !== null && next.get(prev) === s ? 0.01 : 3;
      if (prev !== null) next.set(prev, s);
      prev = last = s;
      return surprise;
    },
    prediction() {
      const p = new Float32Array(TEXT_VOCAB).fill(0.001);
      p[next.get(last) ?? 0] = 0.9;
      return p;
    },
  };
}

test('trainOnText reports falling surprise on repeated text', () => {
  const { symbols } = encodeText('abc '.repeat(20));
  const r = trainOnText(fakeModel(), symbols, 5);
  assert.equal(r.surprises.length, symbols.length);
  assert.ok(r.last < r.first);
});

test('generate continues a learned pattern greedily', () => {
  const m = fakeModel();
  trainOnText(m, encodeText('abc '.repeat(10) + 'a').symbols);
  assert.equal(decodeText(generate(m, 6)), 'bc abc');
});
