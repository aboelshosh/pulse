// Choose dates, then send the notes file and spreadsheet to the share sheet.
import { h } from '../components/dom.js';
import { glyph } from '../components/glyphs.js';
import { field } from '../components/form.js';
import { openSheet } from '../components/sheet.js';
import { showToast } from '../components/toast.js';
import { shareFiles } from '../components/share.js';
import * as state from '../state.js';
import { addDays } from '../utils/dates.js';
import { entriesBetween, fileSlug, notesCsv, notesText } from '../utils/export-notes.js';

export function openExport(habit) {
  const today = state.getToday();
  const entries = state.entriesFor(habit.id);
  const first = [...entries.keys()].sort()[0] ?? today;
  const from = h('input', { class: 'field', id: 'x-from', type: 'date', max: today, value: first, oninput: () => draw() });
  const to = h('input', { class: 'field', id: 'x-to', type: 'date', max: today, value: today, oninput: () => draw() });
  const summary = h('p', { class: 'muted', role: 'status' });
  const share = h('button', { class: 'btn btn-primary', type: 'button' }, glyph('share', 20), 'Share files');

  const selection = () => (from.value && to.value ? entriesBetween(entries, from.value, to.value) : []);
  const draw = () => {
    const list = selection();
    const notes = list.filter((e) => e.note).length;
    summary.textContent = from.value > to.value ? 'The start date is after the end date.'
      : list.length ? `${list.length} logged day${list.length === 1 ? '' : 's'}, ${notes} with notes.`
        : 'Nothing logged between these dates.';
    share.disabled = !list.length;
  };
  const range = (start) => { from.value = start; to.value = today; draw(); };

  openSheet({
    title: 'Export notes',
    colour: habit.colour,
    content: (close) => {
      share.addEventListener('click', async () => {
        const list = selection();
        const name = `pulse-${fileSlug(habit.name)}-notes`;
        const result = await shareFiles([
          new File([notesText(habit, list, from.value, to.value)], `${name}.txt`, { type: 'text/plain' }),
          new File([notesCsv(habit, list)], `${name}.csv`, { type: 'text/csv' }),
        ]);
        if (result === 'cancelled') return;
        close();
        if (result === 'downloaded') showToast('Files downloaded');
      });
      draw();
      return h('div', { class: 'stack' },
        h('div', { class: 'pad-presets' },
          [['All', first], ['30 days', addDays(today, -29)], ['90 days', addDays(today, -89)]].map(([text, start]) => h('button', {
            class: 'btn btn-tint btn-text', type: 'button', onclick: () => range(start),
          }, text))),
        h('div', { class: 'row-2' }, field('From', from), field('To', to)),
        summary,
        h('p', { class: 'hint' }, 'You get a text file of your notes, and a spreadsheet (CSV) of every logged day.'),
        share);
    },
  });
}
