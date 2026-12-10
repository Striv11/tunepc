// Web MIDI input: pure message parsing plus a thin, injectable attach function.
import { BASE_MIDI, VOCAB } from './notes.mjs';

/**
 * Parse a raw MIDI message. Returns {type:'note', symbol} for a note-on with
 * velocity > 0 (any channel) whose pitch fits the keyboard; {type:'out-of-range', midi}
 * for one that doesn't; null for everything else (note-off, velocity-0 note-on,
 * controllers, malformed data).
 */
export function parseMidiMessage(data) {
  if (!data || data.length < 3) return null;
  const [status, note, velocity] = data;
  if ((status & 0xf0) !== 0x90 || velocity === 0) return null;
  if (!(note >= 0 && note <= 127)) return null;
  const symbol = note - BASE_MIDI;
  return symbol >= 0 && symbol < VOCAB ? { type: 'note', symbol } : { type: 'out-of-range', midi: note };
}

/**
 * Connect every MIDI input to callbacks. `nav` is injectable for tests.
 * Returns {ok, reason?, inputs}; never throws (permission denied, unsupported).
 */
export async function attachMidi({ onNote, onOutOfRange = () => {} }, nav = globalThis.navigator) {
  if (!nav?.requestMIDIAccess) return { ok: false, reason: 'Web MIDI is not supported in this browser.', inputs: 0 };
  let access;
  try { access = await nav.requestMIDIAccess(); } catch (e) {
    return { ok: false, reason: `MIDI access denied: ${e?.message ?? e}`, inputs: 0 };
  }
  const handler = (ev) => {
    const m = parseMidiMessage(ev.data);
    if (m?.type === 'note') onNote(m.symbol);
    else if (m?.type === 'out-of-range') onOutOfRange(m.midi);
  };
  const bind = () => { for (const input of access.inputs.values()) input.onmidimessage = handler; };
  bind();
  access.onstatechange = bind; // hot-plugged devices
  return { ok: true, inputs: access.inputs.size };
}
