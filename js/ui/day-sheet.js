// Log or fix any day, opened from the calendar and the notes list.
import { h } from '../components/dom.js';
import { glyph } from '../components/glyphs.js';
import { choices, field, group, readNumber } from '../components/form.js';
import { openSheet } from '../components/sheet.js';
import { showToast } from '../components/toast.js';
import * as state from '../state.js';
import { DAY_LONG, formatDMY, weekdayOf } from '../utils/dates.js';
import { activeOn, describeSchedule } from '../utils/schedule.js';

export function openDay(habit, date) {
  const entry = state.getEntry(habit.id, date);
  const active = activeOn(habit, date);
  const isCheck = habit.type === 'check';
  let done = Boolean(entry);
  let variant = entry?.variant ?? null;

  const note = h('textarea', {
    class: 'field', id: 'd-note', rows: 3, value: entry?.note ?? '', placeholder: 'Optional',
  });
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const save = (value, close) => {
    const result = state.saveDay(habit.id, date, value, note.value, variant);
    close();
    showToast(value > 0 ? `${formatDMY(date)} saved` : `${formatDMY(date)} cleared`, { action: 'Undo', onAction: result.undo });
  };

  let control;
  let read;
  if (isCheck) {
    const toggle = h('button', {
      class: 'btn done-toggle', type: 'button', onclick: () => { done = !done; draw(); },
    });
    const draw = () => {
      toggle.setAttribute('aria-pressed', String(done));
      toggle.replaceChildren(...(done ? [glyph('check', 20), 'Done'] : ['Not done. Tap to mark done']));
      if (!done) variant = null;
      types?.draw();
    };
    // Choosing a session type also marks the day done.
    const types = habit.variants?.length ? choices({
      cls: 'segmented', label: 'Session type', options: habit.variants, selected: () => variant,
      render: (v) => v, name: (v) => v, pick: (v) => { variant = v; done = true; draw(); },
    }) : null;
    if (types) types.el.style.gridTemplateColumns = `repeat(${habit.variants.length}, 1fr)`;
    draw();
    control = h('div', { class: 'stack' }, toggle, types && group('Session', types.el));
    read = () => (done ? 1 : 0);
  } else {
    const amount = h('input', {
      class: 'field num', id: 'd-amount', type: 'text', inputmode: 'decimal', autocomplete: 'off',
      value: String(entry?.value ?? ''), placeholder: '0',
    });
    const add = (n) => { amount.value = String(Math.max(0, (readNumber(amount) || 0) + n)); };
    const quick = habit.type === 'duration' ? [15, 30, 60] : [1, 2, 5];
    control = h('div', { class: 'stack' },
      field(`Total for the day (${habit.unit})`, amount),
      h('div', { class: 'pad-presets' }, quick.map((n) => h('button', {
        class: 'btn btn-tint', type: 'button', onclick: () => add(n),
      }, `+${n}`))));
    read = () => readNumber(amount);
  }

  openSheet({
    title: `${DAY_LONG[weekdayOf(date)]} ${formatDMY(date)}`,
    colour: habit.colour,
    content: (close) => h('div', { class: 'stack' },
      h('p', { class: 'muted' }, [habit.name, describeSchedule(active.schedule),
        !isCheck && `target ${active.target} ${habit.unit}`].filter(Boolean).join(', ')),
      error,
      control,
      field('Note', note),
      h('button', {
        class: 'btn btn-primary', type: 'button', onclick: () => {
          const value = read();
          const problem = !(value >= 0) ? 'Enter the total as a number.'
            : value === 0 && note.value.trim() ? 'Log something for this day to keep the note.' : null;
          if (problem) { error.textContent = problem; error.hidden = false; return; }
          if (value === 0 && !entry) { close(); return; }
          save(value, close);
        },
      }, 'Save'),
      entry && h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => { note.value = ''; save(0, close); } }, 'Clear this day')),
  });
}
