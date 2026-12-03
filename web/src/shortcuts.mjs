// Pure keyboard-shortcut mapping so it can be tested without a DOM.
// Two piano rows: "awsedftgyhujkolp;" maps to C4.. upward (home row = white keys).
const NOTE_KEYS = 'awsedftgyhujkolp;';

export const SHORTCUTS = [
  ['a w s e d f t g y h u j k o l p ;', 'Play notes (C4 upward)'],
  ['Space', 'Play melody'],
  ['Enter', 'Play predicted next note'],
  ['Backspace', 'Undo last note'],
  ['Escape', 'Clear melody'],
  ['?', 'Show / hide shortcuts'],
];

/** Map a KeyboardEvent-like object to an action, or null if it is not a shortcut. */
export function keyToAction(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  const k = e.key;
  if (k === ' ') return { type: 'play' };
  if (k === 'Enter') return { type: 'predict' };
  if (k === 'Backspace') return { type: 'undo' };
  if (k === 'Escape') return { type: 'clear' };
  if (k === '?') return { type: 'help' };
  const i = k.length === 1 ? NOTE_KEYS.indexOf(k.toLowerCase()) : -1;
  return i >= 0 ? { type: 'note', symbol: i } : null;
}

/** True when the event target is a control that should keep its own key handling. */
export function isTypingTarget(t) {
  const tag = t?.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!t?.isContentEditable;
}
