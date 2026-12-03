import test from 'node:test';
import assert from 'node:assert/strict';
import { keyToAction, isTypingTarget, SHORTCUTS } from '../src/shortcuts.mjs';
import { VOCAB } from '../src/notes.mjs';

test('note keys map to distinct in-range symbols starting at C4', () => {
  const keys = 'awsedftgyhujkolp;'.split('');
  const syms = keys.map((key) => keyToAction({ key }).symbol);
  assert.deepEqual(syms, keys.map((_, i) => i));
  assert.ok(syms.every((s) => s < VOCAB));
});

test('uppercase letters (caps lock / shift) still play notes', () => {
  assert.deepEqual(keyToAction({ key: 'A' }), { type: 'note', symbol: 0 });
});

test('control keys map to actions', () => {
  assert.equal(keyToAction({ key: ' ' }).type, 'play');
  assert.equal(keyToAction({ key: 'Enter' }).type, 'predict');
  assert.equal(keyToAction({ key: 'Backspace' }).type, 'undo');
  assert.equal(keyToAction({ key: 'Escape' }).type, 'clear');
  assert.equal(keyToAction({ key: '?' }).type, 'help');
});

test('modified, repeated and unknown keys are ignored', () => {
  assert.equal(keyToAction({ key: 'a', ctrlKey: true }), null);
  assert.equal(keyToAction({ key: 'a', metaKey: true }), null);
  assert.equal(keyToAction({ key: 'a', repeat: true }), null);
  assert.equal(keyToAction({ key: 'z' }), null);
  assert.equal(keyToAction({ key: 'Tab' }), null);
});

test('typing targets and the shortcut table', () => {
  assert.ok(isTypingTarget({ tagName: 'INPUT' }));
  assert.ok(isTypingTarget({ tagName: 'DIV', isContentEditable: true }));
  assert.ok(!isTypingTarget({ tagName: 'BODY' }));
  assert.ok(!isTypingTarget(null));
  assert.ok(SHORTCUTS.length >= 5);
});
