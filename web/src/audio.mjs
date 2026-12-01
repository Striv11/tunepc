import { symbolToFreq } from './notes.mjs';

/** Schedule a note on a Web Audio context (injected so it can be faked in tests). */
export function playNote(ctx, symbol, { when = ctx.currentTime, duration = 0.3, gain = 0.2, type = 'triangle' } = {}) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.value = symbolToFreq(symbol);
  amp.gain.setValueAtTime(0, when);
  amp.gain.linearRampToValueAtTime(gain, when + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(when);
  osc.stop(when + duration + 0.05);
  return { start: when, end: when + duration };
}

/** Play a whole sequence at a fixed tempo; returns the scheduled times. */
export function playSequence(ctx, symbols, { noteSeconds = 0.35, ...opts } = {}) {
  const t0 = ctx.currentTime + 0.05;
  return symbols.map((s, i) => playNote(ctx, s, { ...opts, when: t0 + i * noteSeconds, duration: noteSeconds * 0.9 }));
}
