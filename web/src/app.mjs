import { VOCAB, Sequence, symbolToName, isBlackKey, topK } from './notes.mjs';
import { playNote, playSequence } from './audio.mjs';
import { loadTunepc } from '../tunepc.mjs';

const $ = (id) => document.getElementById(id);
const seq = new Sequence();
let model = null;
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
  document.querySelectorAll('.key').forEach((k) => k.classList.toggle('predicted', Number(k.dataset.s) === predicted));
}

function press(s) {
  try {
    seq.append(s);
    if (model) { model.observe(s); }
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
  if (seq.length) model.observeAll(seq.toArray());
  render();
}

try {
  const { Model } = await loadTunepc(fetch('../target/wasm32-unknown-unknown/release/tunepc.wasm').then((r) => r.arrayBuffer()));
  model = new Model({ vocab: VOCAB });
} catch (e) {
  $('status').textContent = 'Model unavailable (build the wasm first); keyboard and playback still work.';
}
render();
