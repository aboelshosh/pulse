// One habit's own screen: rates, streaks, calendar, notes and schedule.
// app.js tints the whole app with the habit's colour while this is open.
import { h } from '../components/dom.js';
import { glyph, habitIcon } from '../components/glyphs.js';
import { createCalendar } from '../components/calendar.js';
import { createRing } from '../components/ring.js';
import { editHabit } from './editor.js';
import { openDay } from './day-sheet.js';
import { openExport } from './export-sheet.js';
import { openScheduleChange } from './schedule-sheet.js';
import * as state from '../state.js';
import { addDays, formatDMY, startOfMonth, weekDates } from '../utils/dates.js';
import { activeOn, completionRate, describeSchedule, streaks, variantCounts } from '../utils/schedule.js';

const NOTES_SHOWN = 10;

export function renderDetail(root, { params, back }) {
  const { habitId } = params;
  let month = startOfMonth(state.getToday());
  let allNotes = false;

  const draw = () => {
    const habit = state.getHabit(habitId);
    if (!habit) { back(); return; } // it was just deleted
    const today = state.getToday();
    const entries = state.entriesFor(habitId);
    const active = activeOn(habit, today) ?? habit.scheduleHistory.at(-1);
    const about = [describeSchedule(active.schedule),
      habit.type !== 'check' && `${active.target} ${habit.unit}`, habit.label, habit.archived && 'Archived'];

    root.replaceChildren(
      h('nav', { class: 'detail-nav' },
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Back', onclick: back }, glyph('back')),
        h('button', { class: 'btn btn-small', type: 'button', onclick: () => editHabit(habit) }, 'Edit')),
      h('header', { class: 'detail-head' },
        h('span', { class: 'editor-preview' }, habitIcon(habit.icon, 32)),
        h('div', {}, h('h1', {}, habit.name), h('p', { class: 'muted' }, about.filter(Boolean).join(', ')))),
      ratesCard(habit, entries, today),
      streakCard(habit, entries, today),
      habit.variants?.length ? sessionsCard(habit, entries, today) : '',
      createCalendar({
        habit, entries, today, month, onMonth: (m) => { month = m; }, onDay: (date) => openDay(habit, date),
      }),
      notesCard(habit, entries, allNotes, () => { allNotes = true; draw(); }),
      scheduleCard(habit, today),
    );
  };

  draw();
  const stops = [
    state.on('habits', draw),
    state.on('entry', (e) => { if (e.habitId === habitId) draw(); }),
  ];
  return () => stops.forEach((stop) => stop());
}

function ratesCard(habit, entries, today) {
  return h('section', { class: 'card glass' },
    h('h2', { class: 'label' }, 'Completion rate'),
    h('div', { class: 'rates' }, [7, 30, 90].map((days) => {
      const { rate } = completionRate(habit, entries, today, days);
      const text = rate === null ? 'None yet' : `${Math.round(rate * 100)}%`;
      const ring = createRing({ size: 98, stroke: 6, content: h('strong', { class: rate === null ? 'rate-none' : 'num' }, text) });
      ring.set(rate ?? 0);
      return h('div', { class: 'rate' }, ring.el, h('span', { class: 'muted' }, `${days} days`));
    })));
}

function streakCard(habit, entries, today) {
  const { current, best, unit } = streaks(habit, entries, today);
  const item = (text, n) => h('div', {}, h('span', { class: 'label' }, text),
    h('p', {}, h('strong', { class: 'num' }, String(n)), ` ${unit}${n === 1 ? '' : 's'}`));
  return h('section', { class: 'card glass streaks' }, item('Current streak', current), item('Best streak', best));
}

/** How sessions split between types, such as Upper and Lower. */
function sessionsCard(habit, entries, today) {
  const week = variantCounts(habit, entries, weekDates(today)[0], today);
  const month = variantCounts(habit, entries, addDays(today, -29), today);
  return h('section', { class: 'card glass' },
    h('table', { class: 'sessions' },
      h('thead', {}, h('tr', {}, ['Sessions', 'This week', '30 days'].map((t) => h('th', { class: 'label', scope: 'col' }, t)))),
      h('tbody', {}, habit.variants.map((v) => h('tr', {},
        h('th', { scope: 'row' }, v), h('td', { class: 'num' }, String(week[v])), h('td', { class: 'num' }, String(month[v])))))));
}

function notesCard(habit, entries, showAll, onShowAll) {
  const notes = [...entries.values()].filter((e) => e.note).sort((a, b) => (a.date < b.date ? 1 : -1));
  const shown = showAll ? notes : notes.slice(0, NOTES_SHOWN);
  return h('section', { class: 'card glass' },
    h('header', { class: 'card-head' }, h('h2', { class: 'label' }, 'Notes'),
      entries.size > 0 && h('button', { class: 'link-btn', type: 'button', onclick: () => openExport(habit) }, glyph('share', 18), 'Export notes')),
    notes.length
      ? h('div', { class: 'notes' }, shown.map((e) => h('button', { class: 'note', type: 'button', onclick: () => openDay(habit, e.date) },
        h('span', { class: 'label' }, formatDMY(e.date)), h('span', { class: 'note-text' }, e.note))))
      : h('p', { class: 'muted' }, 'No notes yet. Tap a day in the calendar to add one.'),
    shown.length < notes.length && h('button', { class: 'btn btn-quiet', type: 'button', onclick: onShowAll }, `Show all ${notes.length} notes`));
}

function scheduleCard(habit, today) {
  const active = activeOn(habit, today);
  const history = [...habit.scheduleHistory].reverse().sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  return h('section', { class: 'card glass' },
    h('header', { class: 'card-head' }, h('h2', { class: 'label' }, 'Schedule history'),
      h('button', { class: 'link-btn', type: 'button', onclick: () => openScheduleChange(habit) }, glyph('plus', 18), 'Add change')),
    h('ul', { class: 'history' }, history.map((item) => {
      const upcoming = item.effectiveFrom > today;
      const name = describeSchedule(item.schedule) + (habit.type === 'check' ? '' : `, ${item.target} ${habit.unit}`);
      return h('li', { class: item === active ? 'is-now' : null },
        h('div', {}, h('p', {}, name),
          h('p', { class: 'hint' }, item.effectiveTo
            ? `${formatDMY(item.effectiveFrom)} to ${formatDMY(item.effectiveTo)}`
            : `From ${formatDMY(item.effectiveFrom)}`)),
        item === active && h('span', { class: 'tag' }, 'Now'),
        upcoming && h('button', {
          class: 'link-btn', type: 'button', 'aria-label': `Remove upcoming change: ${name}`,
          onclick: () => state.removeUpcomingChange(habit.id, item),
        }, 'Remove'));
    })));
}
