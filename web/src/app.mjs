import { VOCAB, Sequence, symbolToName, isBlackKey, topK } from './notes.mjs';
import { playNote, playSequence } from './audio.mjs';
import { StepLog, drawProbabilityBars, drawSurpriseTimeline, drawStateHeatmap } from './viz.mjs';
import { keyToAction, isTypingTarget, SHORTCUTS } from './shortcuts.mjs';
import { PRESETS, presetSymbols, saveSnapshot, loadSnapshot } from './presets.mjs';
import { TEXT_VOCAB, encodeText, decodeText, trainOnText, generate } from './text.mjs';
import { attachMidi } from './midi.mjs';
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
    setStatus('');
  } catch (e) { setStatus(e.message); }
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

// Presets: replace the melody and replay it into a fresh model.
for (const p of PRESETS) $('preset').append(Object.assign(document.createElement('option'), { value: p.id, textContent: p.name }));
$('preset').onchange = async () => {
  const id = $('preset').value;
  if (!id) return;
  try {
    seq.clear();
    for (const s of presetSymbols(id)) seq.append(s);
    await rebuild();
    setStatus(`Loaded preset: ${PRESETS.find((p) => p.id === id).name}`);
  } catch (e) { setStatus(e.message); }
};

// Persistence: snapshot of the learned weights plus the melody.
$('save').onclick = () => {
  if (!model) return setStatus('No model to save.');
  try { saveSnapshot(localStorage, model, seq.toArray()); setStatus('Model saved in this browser.'); }
  catch (e) { setStatus(`Could not save: ${e.message}`); }
};
$('load').onclick = () => {
  if (!model) return setStatus('No model available.');
  try {
    const snap = loadSnapshot(localStorage, model.constructor);
    if (!snap) return setStatus('No valid saved model found.');
    model = snap.model;
    seq.clear();
    for (const s of snap.symbols) seq.append(s);
    log.clear(); // per-step history is not stored; the chart restarts from here
    setStatus('Saved model restored.');
    render();
  } catch (e) { setStatus(`Could not load: ${e.message}`); }
};

// Text mode: a separate model over a 32-character vocabulary, trained on repeated text.
$('textTrain').onclick = () => {
  if (!model) return setStatus('Model unavailable.');
  const { symbols, dropped } = encodeText($('textIn').value);
  if (symbols.length < 2) return setStatus('Enter at least two supported characters (a-z, space, . , \' ! ?).');
  const reps = Math.max(1, Math.min(500, Number($('textReps').value) || 1));
  const tm = new model.constructor({ vocab: TEXT_VOCAB });
  const r = trainOnText(tm, Array.from({ length: reps }, () => symbols).flat(), symbols.length);
  const next = decodeText(generate(tm, symbols.length * 2));
  $('textOut').textContent = `Surprise ${r.first.toFixed(2)} → ${r.last.toFixed(2)} nats per char. Continues with: "${next}"`;
  setStatus(dropped ? `${dropped} unsupported character(s) were ignored.` : '');
};

function setStatus(text, loading = false) {
  $('status').textContent = text;
  $('status').classList.toggle('loading', loading);
}

// Theme: follow the OS unless the user picks one (persisted).
const root = document.documentElement;
try { const t = localStorage.getItem('tunepc-theme'); if (t) root.dataset.theme = t; } catch { /* storage blocked */ }
$('theme').onclick = () => {
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('tunepc-theme', root.dataset.theme); } catch { /* ignore */ }
};

// Shortcuts help.
$('helpList').replaceChildren(...SHORTCUTS.map(([k, d]) => Object.assign(document.createElement('li'), { innerHTML: "<kbd></kbd> " })));
[...$('helpList').children].forEach((li, i) => { li.querySelector('kbd').textContent = SHORTCUTS[i][0]; li.append(SHORTCUTS[i][1]); });
const toggleHelp = () => {
  const h = $('help');
  h.hidden = !h.hidden;
  $('helpBtn').setAttribute('aria-expanded', String(!h.hidden));
};
$('helpBtn').onclick = toggleHelp;

document.addEventListener('keydown', (e) => {
  if (isTypingTarget(e.target)) return;
  const a = keyToAction(e);
  if (!a) return;
  // A focused button already handles Space/Enter itself.
  if (e.target?.tagName === 'BUTTON' && (a.type === 'play' || a.type === 'predict')) return;
  e.preventDefault();
  if (a.type === 'note') press(a.symbol);
  else if (a.type === 'play') $('play').click();
  else if (a.type === 'predict') $('predict').click();
  else if (a.type === 'undo') $('undo').click();
  else if (a.type === 'clear') $('clear').click();
  else if (a.type === 'help') toggleHelp();
});

try {
  const { Model } = await loadTunepc(fetch('../target/wasm32-unknown-unknown/release/tunepc.wasm').then((r) => r.arrayBuffer()));
  model = new Model({ vocab: VOCAB });
} catch (e) {
  setStatus('Model unavailable (build the wasm first); keyboard and playback still work.');
}
if (model) setStatus('');
render();

// Optional MIDI keyboard: the permission prompt only appears when the user asks.
$('midi').onclick = async () => {
  const r = await attachMidi({ onNote: press, onOutOfRange: (m) => setStatus(`MIDI note ${m} is outside C4-B5.`) });
  setStatus(r.ok ? '' : r.reason);
  $('midi').textContent = r.ok ? `MIDI on (${r.inputs} input${r.inputs === 1 ? '' : 's'})` : 'MIDI';
};
