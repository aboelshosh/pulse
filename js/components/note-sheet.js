import { h } from './dom.js';
import { openSheet } from './sheet.js';
import * as state from '../state.js';

/** Must be called directly from a tap: iOS only opens the keyboard then. */
export function openNote(habit, date) {
  const input = h('textarea', {
    class: 'field', rows: 4, 'aria-label': 'Note', placeholder: 'What happened? (optional)',
    value: state.getEntry(habit.id, date)?.note ?? '',
  });
  // Saving on every kind of close means a typed note is never lost.
  openSheet({
    title: habit.name,
    colour: habit.colour,
    onClose: () => {
      if (input.value.trim() !== (state.getEntry(habit.id, date)?.note ?? '')) {
        state.setNote(habit.id, date, input.value);
      }
    },
    content: (close) => h('div', { class: 'stack' },
      input,
      h('button', { class: 'btn btn-primary', type: 'button', onclick: close }, 'Done')),
  });
  input.focus({ preventScroll: true }); // the sheet lifts itself above the keyboard
}
