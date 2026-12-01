import test from 'node:test';
import assert from 'node:assert/strict';
import { StepLog, surpriseSpikes, heatColor, drawProbabilityBars, drawSurpriseTimeline, drawStateHeatmap } from '../src/viz.mjs';

function fakeCtx() {
  const calls = [];
  const rec = (name) => (...a) => calls.push([name, ...a]);
  const ctx = { calls, fillStyle: '', strokeStyle: '' };
  for (const n of ['clearRect', 'beginPath', 'moveTo', 'lineTo', 'stroke']) ctx[n] = rec(n);
  ctx.fillRect = (...a) => calls.push(['fillRect', ctx.fillStyle, ...a]);
  return ctx;
}
const box = { x: 0, y: 0, w: 100, h: 50 };

test('bars: heights follow probabilities, highlight uses its own colour', () => {
  const ctx = fakeCtx();
  const bars = drawProbabilityBars(ctx, [0.5, 0.25, 0.25, 0], box, { highlight: 1 });
  assert.equal(bars.length, 4);
  assert.equal(bars[0].h, 25);
  assert.equal(bars[3].h, 0);
  const fills = ctx.calls.filter((c) => c[0] === 'fillRect');
  assert.equal(fills[0][1], '#4a7fd4');
  assert.equal(fills[1][1], '#e67e00');
  assert.ok(bars.every((b) => b.y + b.h === 50));
});

test('bars clamp out-of-range probabilities', () => {
  const bars = drawProbabilityBars(fakeCtx(), [2, -1], box);
  assert.equal(bars[0].h, 50);
  assert.equal(bars[1].h, 0);
});

test('spikes: flags a break in a learned pattern, not steady decay', () => {
  const learned = [3, 2, 1, 0.5, 0.2, 0.1, 0.1, 0.1, 0.1];
  assert.deepEqual(surpriseSpikes(learned), []);
  assert.deepEqual(surpriseSpikes([...learned, 2.5, 0.1]), [9]);
});

test('timeline: spike gets a marker and points are placed by value', () => {
  const ctx = fakeCtx();
  const vals = [0.1, 0.1, 0.1, 2.5, 0.1];
  const pts = drawSurpriseTimeline(ctx, vals, box, { maxValue: 2.5 });
  assert.equal(pts.length, 5);
  assert.equal(pts[3].y, 0); // max surprise is at the top
  assert.equal(pts[0].x, 0);
  assert.equal(pts[4].x, 100);
  const markers = ctx.calls.filter((c) => c[0] === 'fillRect');
  assert.equal(markers.length, 1);
  assert.equal(markers[0][1], '#d33');
});

test('timeline handles empty and single-point data', () => {
  assert.deepEqual(drawSurpriseTimeline(fakeCtx(), [], box), []);
  assert.equal(drawSurpriseTimeline(fakeCtx(), [1], box).length, 1);
});

test('heatColor: diverging, clamped, NaN-safe', () => {
  assert.equal(heatColor(0), 'rgb(255,255,255)');
  assert.equal(heatColor(1), 'rgb(255,0,0)');
  assert.equal(heatColor(-5), 'rgb(0,0,255)');
  assert.equal(heatColor(NaN), 'rgb(255,255,255)');
});

test('heatmap draws one cell per step × unit', () => {
  const ctx = fakeCtx();
  const cells = drawStateHeatmap(ctx, [[1, -1], [0, 0.5], [0.2, 0.2]], box);
  assert.equal(cells.length, 6);
  assert.equal(ctx.calls.filter((c) => c[0] === 'fillRect').length, 6);
  assert.deepEqual(drawStateHeatmap(fakeCtx(), [], box), []);
});

test('StepLog is bounded, copies data and rejects NaN', () => {
  const log = new StepLog(2);
  const pred = new Float32Array([1]);
  for (let i = 0; i < 3; i++) log.record({ symbol: i, prediction: pred, surprise: i, state: [0] });
  assert.deepEqual(log.surprises, [1, 2]);
  pred[0] = 9;
  assert.equal(log.steps[0].prediction[0], 1);
  assert.throws(() => log.record({ symbol: 0, prediction: pred, surprise: NaN, state: [] }), RangeError);
  log.clear();
  assert.equal(log.steps.length, 0);
});
