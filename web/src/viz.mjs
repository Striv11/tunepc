// Canvas visualisations for tunepc. Pure functions: every draw call takes a 2D context
// (real or fake) and plain data, so the output can be tested without a browser.

/** Bounded log of what the model expected and how surprised it was at each step. */
export class StepLog {
  constructor(max = 256) {
    this.max = max;
    this.steps = [];
  }
  /** `prediction` is the distribution made *before* seeing the symbol. */
  record({ symbol, prediction, surprise, state }) {
    if (!Number.isFinite(surprise)) throw new RangeError('surprise must be finite');
    this.steps.push({ symbol, prediction: Float32Array.from(prediction), surprise, state: Float32Array.from(state) });
    if (this.steps.length > this.max) this.steps.shift();
  }
  clear() { this.steps = []; }
  get surprises() { return this.steps.map((s) => s.surprise); }
}

/**
 * Indices whose surprise is both clearly above the recent average and above `floor` nats.
 * Used to flag the moment a learned pattern is broken.
 */
export function surpriseSpikes(values, { window = 8, factor = 2, floor = 0.5 } = {}) {
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const prev = values.slice(Math.max(0, i - window), i);
    const mean = prev.reduce((a, b) => a + b, 0) / prev.length;
    if (values[i] > floor && values[i] > mean * factor) out.push(i);
  }
  return out;
}

/** Map v in [-1, 1] to an rgb() string: blue (negative) → near-white (0) → red (positive). */
export function heatColor(v) {
  const t = Math.max(-1, Math.min(1, Number.isFinite(v) ? v : 0));
  const a = Math.abs(t);
  const fade = Math.round(255 * (1 - a));
  return t >= 0 ? `rgb(255,${fade},${fade})` : `rgb(${fade},${fade},255)`;
}

/** One vertical bar per symbol, height proportional to probability. Returns the bar rects. */
export function drawProbabilityBars(ctx, probs, { x, y, w, h }, { highlight = -1, color = '#4a7fd4', hiColor = '#e67e00' } = {}) {
  ctx.clearRect(x, y, w, h);
  const n = probs.length;
  const bw = w / n;
  const bars = [];
  for (let i = 0; i < n; i++) {
    const p = Math.max(0, Math.min(1, probs[i]));
    const bh = p * h;
    const r = { x: x + i * bw, y: y + h - bh, w: Math.max(1, bw - 1), h: bh };
    ctx.fillStyle = i === highlight ? hiColor : color;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    bars.push(r);
  }
  return bars;
}

/** Line chart of surprise (nats) per step; spikes get a marker. Returns the plotted points. */
export function drawSurpriseTimeline(ctx, values, { x, y, w, h }, { maxValue, spikes = surpriseSpikes(values) } = {}) {
  ctx.clearRect(x, y, w, h);
  const top = maxValue ?? Math.max(1, ...values);
  const step = values.length > 1 ? w / (values.length - 1) : 0;
  const pts = values.map((v, i) => ({ x: x + i * step, y: y + h - (Math.min(v, top) / top) * h }));
  if (pts.length) {
    ctx.strokeStyle = '#4a7fd4';
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  }
  ctx.fillStyle = '#d33';
  for (const i of spikes) ctx.fillRect(pts[i].x - 2, pts[i].y - 2, 4, 4);
  return pts;
}

/** Heatmap of hidden state over time: one column per step, one row per hidden unit. */
export function drawStateHeatmap(ctx, states, { x, y, w, h }) {
  ctx.clearRect(x, y, w, h);
  if (!states.length) return [];
  const rows = states[0].length;
  const cw = w / states.length;
  const rh = h / rows;
  const cells = [];
  for (let c = 0; c < states.length; c++) {
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = heatColor(states[c][r]);
      ctx.fillRect(x + c * cw, y + r * rh, Math.max(1, cw), Math.max(1, rh));
      cells.push({ c, r });
    }
  }
  return cells;
}
