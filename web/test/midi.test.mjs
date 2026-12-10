import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMidiMessage, attachMidi } from '../src/midi.mjs';

test('note-on maps C4 (60) to symbol 0 on any channel', () => {
  assert.deepEqual(parseMidiMessage([0x90, 60, 100]), { type: 'note', symbol: 0 });
  assert.deepEqual(parseMidiMessage([0x95, 83, 1]), { type: 'note', symbol: 23 });
});
test('note-off, velocity-0 note-on, other messages and junk are ignored', () => {
  for (const m of [[0x80, 60, 64], [0x90, 60, 0], [0xb0, 60, 64], [0x90, 60], null, [0x90, 200, 50]])
    assert.equal(parseMidiMessage(m), null);
});
test('pitches outside the keyboard are reported', () => {
  assert.deepEqual(parseMidiMessage([0x90, 59, 90]), { type: 'out-of-range', midi: 59 });
  assert.deepEqual(parseMidiMessage([0x90, 84, 90]), { type: 'out-of-range', midi: 84 });
});
test('attachMidi reports unsupported and denied access without throwing', async () => {
  assert.equal((await attachMidi({ onNote() {} }, {})).ok, false);
  const denied = await attachMidi({ onNote() {} }, { requestMIDIAccess: async () => { throw new Error('nope'); } });
  assert.equal(denied.ok, false);
  assert.match(denied.reason, /nope/);
});
test('attachMidi routes messages and rebinds on hot-plug', async () => {
  const inputs = new Map([['a', {}]]);
  const access = { inputs };
  const notes = [], oor = [];
  const r = await attachMidi({ onNote: (s) => notes.push(s), onOutOfRange: (m) => oor.push(m) }, { requestMIDIAccess: async () => access });
  assert.deepEqual([r.ok, r.inputs], [true, 1]);
  inputs.get('a').onmidimessage({ data: [0x90, 62, 80] });
  inputs.get('a').onmidimessage({ data: [0x90, 10, 80] });
  inputs.set('b', {});
  access.onstatechange();
  inputs.get('b').onmidimessage({ data: [0x90, 64, 80] });
  assert.deepEqual(notes, [2, 4]);
  assert.deepEqual(oor, [10]);
});
