import { VOCAB, Sequence, symbolToName, isBlackKey, topK } from './notes.mjs';
import { playNote, playSequence } from './audio.mjs';
import { StepLog, drawProbabilityBars, drawSurpriseTimeline, drawStateHeatmap } from './viz.mjs';
import { loadTunepc } from '../tunepc.mjs';

const $ = (id) => document.getElementById(id);
const seq = new Sequence();
let model = null;
const log = new StepLog();
let ctx = null;
const audio = () => (ctx ??= new AudioContext());

function render() {
  $('strip').replaceChildren(...seq.notes.map((s) => Object.assign(document.createElement('span'), { className: 'note', textContent: symbolToName(s) })));
  let predicted = null;
  if (model && seq.length) {
    const p = model.prediction();
    predicted = topK(p, 1)[0];
    $('info').textContent = `Expects ${symbolToName(predicted)} next (${(p[predicted] * 100).toFixed(0)}%)`;
  } else {
    $('info').textContent = '';
  }
  drawCharts(predicted);
  document.querySelectorAll('.key').forEach((k) => k.classList.toggle('predicted', Number(k.dataset.s) === predicted));
}

function drawCharts(predicted) {
  const area = (id) => { const c = $(id); return [c.getContext('2d'), { x: 0, y: 0, w: c.width, h: c.height }]; };
  const [bc, br] = area('bars');
  drawProbabilityBars(bc, model && seq.length ? model.prediction() : new Float32Array(VOCAB), br, { highlight: predicted ?? -1 });
  const [tc, tr] = area('timeline');
  drawSurpriseTimeline(tc, log.surprises, tr);
  const [hc, hr] = area('heat');
  drawStateHeatmap(hc, log.steps.map((st) => st.state), hr);
}

function press(s) {
  try {
    seq.append(s);
    if (model) {
      const prediction = log.steps.length ? model.prediction() : new Float32Array(VOCAB).fill(1 / VOCAB);
      const surprise = model.observe(s);
      log.record({ symbol: s, prediction, surprise, state: model.state() });
    }
    playNote(audio(), s);
    $('status').textContent = '';
  } catch (e) { $('status').textContent = e.message; }
  render();
}

for (let s = 0; s < VOCAB; s++) {
  const b = Object.assign(document.createElement('button'), { className: `key${isBlackKey(s) ? ' black' : ''}`, textContent: symbolToName(s) });
  b.dataset.s = s;
  b.addEventListener('click', () => press(s));
  $('keys').append(b);
}
$('play').onclick = () => playSequence(audio(), seq.toArray());
$('predict').onclick = () => { if (model && seq.length) playNote(audio(), topK(model.prediction(), 1)[0]); };
$('undo').onclick = () => { seq.undo(); rebuild(); };
$('clear').onclick = () => { seq.clear(); rebuild(); };

async function rebuild() {
  // The model learns online and cannot unlearn, so undo/clear replay into a fresh one.
  if (!model?.constructor) return render();
  model = new model.constructor({ vocab: VOCAB });
  log.clear();
  for (const s of seq.toArray()) {
    const prediction = log.steps.length ? model.prediction() : new Float32Array(VOCAB).fill(1 / VOCAB);
    log.record({ symbol: s, prediction, surprise: model.observe(s), state: model.state() });
  }
  render();
}

try {
  const { Model } = await loadTunepc(fetch('../target/wasm32-unknown-unknown/release/tunepc.wasm').then((r) => r.arrayBuffer()));
  model = new Model({ vocab: VOCAB });
} catch (e) {
  $('status').textContent = 'Model unavailable (build the wasm first); keyboard and playback still work.';
}
render();
