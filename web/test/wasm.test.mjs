// Run with: node --test web/test/*.test.mjs  (after building the wasm; see check.sh)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadTunepc } from '../tunepc.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const wasm = readFileSync(`${root}/target/wasm32-unknown-unknown/release/tunepc.wasm`);
const SEQ = [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 3, 3, 1, 0, 2];
const opts = { vocab: 6, hidden: 24, seed: 7, learnRate: 0.1 };

test('wasm surprises match native Rust (libm differs by ~1 ulp, so tolerance 1e-4)', async () => {
  const { Model } = await loadTunepc(wasm);
  const m = new Model(opts);
  const got = SEQ.map((s) => m.observe(s));
  const native = execFileSync(
    'cargo',
    ['run', '-q', '-p', 'tunepc', '--example', 'dump', '--', '7', ...SEQ.map(String)],
    { cwd: root, encoding: 'utf8' },
  ).trim().split('\n').map(Number);
  assert.equal(native.length, got.length);
  got.forEach((g, i) => assert.ok(Math.abs(g - native[i]) < 1e-4, `step ${i}: ${g} vs ${native[i]}`));
  m.free();
});

test('observeAll equals repeated observe and prediction is a distribution', async () => {
  const { Model } = await loadTunepc(wasm);
  const a = new Model(opts), b = new Model(opts);
  const batch = a.observeAll(SEQ);
  SEQ.forEach((s, i) => assert.equal(batch[i], b.observe(s)));
  const p = a.prediction();
  assert.ok(Math.abs(p.reduce((x, y) => x + y, 0) - 1) < 1e-4);
  assert.equal(a.state().length, 24);
  a.free(); b.free();
});

test('errors surface as JS exceptions', async () => {
  const { Model } = await loadTunepc(wasm);
  assert.throws(() => new Model({ vocab: 1 }), /invalid/);
  const m = new Model(opts);
  assert.throws(() => m.observe(6), RangeError);
  assert.throws(() => m.observeAll([1, 9]), RangeError);
  m.free();
});
