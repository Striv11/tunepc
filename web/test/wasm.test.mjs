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

test('save/load roundtrip continues identically and rejects garbage', async () => {
  const { Model } = await loadTunepc(wasm);
  const a = new Model(opts);
  a.observeAll(SEQ);
  const b = Model.load(a.save());
  assert.deepEqual(Array.from(b.prediction()), Array.from(a.prediction()));
  for (const s of [3, 1, 4]) assert.equal(a.observe(s), b.observe(s));
  assert.throws(() => Model.load(new Uint8Array([1, 2, 3])), /invalid saved model/);
  a.free();
  b.free();
});

test('perf budget: >= 20k observations/s at hidden=24', async () => {
  const { Model } = await loadTunepc(wasm);
  const m = new Model(opts);
  const seq = Array.from({ length: 20000 }, (_, i) => (i * 7 + (i >> 3)) % 6);
  m.observeAll(seq.slice(0, 1000)); // warm-up
  const t0 = performance.now();
  m.observeAll(seq);
  const rate = seq.length / ((performance.now() - t0) / 1000);
  console.log(`wasm throughput: ${Math.round(rate)} obs/s`);
  assert.ok(rate >= 20000, `only ${Math.round(rate)} obs/s`);
  m.free();
});

test('slow layer: option is validated, save/load roundtrips, differs from single layer', async () => {
  const { Model } = await loadTunepc(wasm);
  assert.throws(() => new Model({ ...opts, slow: 8, slowDecay: 1 }), /invalid/);
  const flat = new Model(opts);
  const a = new Model({ ...opts, slow: 8 });
  const f = SEQ.map((s) => flat.observe(s));
  const g = SEQ.map((s) => a.observe(s));
  assert.notDeepEqual(f, g);
  const b = Model.load(a.save());
  for (const s of [3, 1, 4]) assert.equal(a.observe(s), b.observe(s));
  flat.free();
  a.free();
  b.free();
});
