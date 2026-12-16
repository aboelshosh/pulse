// The Today screen. Rows are updated in place after a tap (rather than
// redrawn) so the rings can animate smoothly.
import { h } from '../components/dom.js';
import { glyph, habitIcon } from '../components/glyphs.js';
import { createRing } from '../components/ring.js';
import { onPress } from '../components/press.js';
import { showToast } from '../components/toast.js';
import { openNumberPad } from '../components/number-pad.js';
import { openNote } from '../components/note-sheet.js';
import { backupReminder } from './backup.js';
import * as state from '../state.js';
import { DAY_LONG, weekdayOf, formatDMY } from '../utils/dates.js';
import { dayStatus, describeSchedule, activeOn, isComplete, nextVariant, progressOf, targetOn } from '../utils/schedule.js';

export function renderToday(root, { go }) {
  const today = state.getToday();
  const habits = state.activeHabits();
  const statusOf = (habit) => dayStatus(habit, today, state.entriesFor(habit.id));
  const due = habits.filter((habit) => statusOf(habit).due);
  const weekDone = habits.filter((habit) => statusOf(habit).weekDone);

  const summaryNumber = h('strong', { class: 'num' });
  const summaryRing = createRing({ size: 92, stroke: 5, content: summaryNumber });
  const summaryText = h('p', { class: 'muted' });

  const drawSummary = () => {
    const done = due.filter((x) => isComplete(x, today, state.getEntry(x.id, today))).length;
    summaryNumber.textContent = `${done}/${due.length}`;
    summaryRing.set(due.length ? done / due.length : 0);
    summaryText.textContent = !due.length ? 'Nothing due today'
      : done === due.length ? 'All done for today'
        : `${due.length - done} to go`;
  };

  const rows = new Map();
  const row = (habit) => {
    const item = createRow(habit, today, statusOf, go);
    rows.set(habit.id, item);
    return item.el;
  };

  root.append(
    h('header', { class: 'hero' },
      h('div', {},
        h('p', { class: 'label' }, `${DAY_LONG[weekdayOf(today)]} ${formatDMY(today)}`),
        h('h1', {}, 'Today'),
        summaryText),
      due.length > 0 && summaryRing.el),
    backupReminder() || '',
    due.length > 0 && h('div', { class: 'list' }, due.map(row)) || '',
    weekDone.length > 0 && h('section', {},
      h('h2', { class: 'label section' }, 'Done for the week'),
      h('div', { class: 'list' }, weekDone.map(row))) || '',
    !due.length && emptyState(habits.length, go) || '',
  );
  drawSummary();

  return state.on('entry', ({ habitId, date }) => {
    if (date !== today) return;
    rows.get(habitId)?.update();
    drawSummary();
  });
}

function emptyState(habitCount, go) {
  return h('div', { class: 'empty' },
    glyph(habitCount ? 'moon' : 'pulse', 40),
    h('h2', {}, habitCount ? 'Nothing due today' : 'No habits yet'),
    h('p', { class: 'muted' }, habitCount
      ? 'Your next habits will appear here on the days they are scheduled.'
      : 'Add your first habit to start tracking.'),
    !habitCount && h('button', { class: 'btn btn-primary', type: 'button', onclick: () => go('habits') }, 'Add habits'));
}

function createRow(habit, today, statusOf, go) {
  const isCheck = habit.type === 'check';
  const target = targetOn(habit, today);
  const ring = createRing({ size: 58, content: habitIcon(habit.icon, 23) });
  const sub = h('span', { class: 'row-sub' });
  const tick = h('span', { class: 'tick' }, glyph('check', 16));
  const main = h('button', { class: 'row-main', type: 'button' },
    ring.el,
    h('span', { class: 'row-text' }, h('span', { class: 'row-name' }, habit.name), sub),
    tick);
  const note = h('button', {
    class: 'icon-btn row-note', type: 'button', onclick: () => openNote(habit, today),
  }, glyph('note', 21));
  // Session types (Upper, Lower): one button each, so logging is still one tap.
  const hasTypes = isCheck && habit.variants?.length > 0;
  const types = hasTypes ? habit.variants.map((variant) => h('button', {
    class: 'choice', type: 'button', onclick: () => logType(variant),
  }, variant)) : [];
  const el = h('div', { class: 'row glass', style: `--hc:var(--c-${habit.colour})` }, main, note,
    hasTypes && h('div', { class: 'row-types', role: 'group', 'aria-label': `${habit.name} session type` }, types));

  const entry = () => state.getEntry(habit.id, today);
  const value = () => entry()?.value ?? 0;

  const update = () => {
    const done = isComplete(habit, today, entry());
    ring.set(progressOf(habit, today, entry()));
    el.classList.toggle('is-done', done);
    const next = hasTypes ? nextVariant(habit, state.entriesFor(habit.id), today) : null;
    sub.textContent = subtitle(habit, today, entry(), target, done, statusOf(habit).week, next);
    types.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(done && entry().variant === habit.variants[i]));
      button.classList.toggle('is-next', !done && habit.variants[i] === next);
    });
    note.hidden = !entry();
    note.classList.toggle('has-note', Boolean(entry()?.note));
    note.setAttribute('aria-label', `${entry()?.note ? 'Edit' : 'Add'} note for ${habit.name}`);
    if (isCheck) main.setAttribute('aria-pressed', String(done));
    main.setAttribute('aria-label', `${habit.name}. ${sub.textContent}`);
  };

  const afterLog = (result, message, { wasLogged }) => {
    if (result.justCompleted) ring.pulse();
    showToast(message, { action: 'Undo', onAction: result.undo });
    if (wasLogged && habit.promptForNote && !entry()?.note) openNote(habit, today);
  };
  const openProgress = () => go('detail', { habitId: habit.id });
  const openPad = () => openNumberPad({
    habit, target, current: value(), onProgress: openProgress,
    onSubmit: (total) => {
      const before = value();
      if (total === before) return;
      afterLog(state.setValue(habit.id, today, total),
        total ? `${habit.name}: ${value()} ${habit.unit}` : `${habit.name} cleared`,
        { wasLogged: total > before });
    },
  });

  // Tapping the type already chosen undoes it; tapping the other one switches.
  const logType = (variant) => {
    const before = entry();
    const removing = before?.variant === variant;
    afterLog(state.setValue(habit.id, today, removing ? 0 : 1, { variant }),
      removing ? `${habit.name} unticked` : `${habit.name}: ${variant} done`, { wasLogged: !before });
  };

  onPress(main, {
    tap() {
      if (hasTypes && !value()) {
        logType(nextVariant(habit, state.entriesFor(habit.id), today));
      } else if (isCheck) {
        const removing = value() > 0;
        afterLog(state.setValue(habit.id, today, removing ? 0 : 1),
          removing ? `${habit.name} unticked` : `${habit.name} done`, { wasLogged: !removing });
      } else if (habit.type === 'duration') {
        openPad();
      } else {
        afterLog(state.addValue(habit.id, today, 1),
          `${habit.name}: ${value()} ${habit.unit}`, { wasLogged: true });
      }
    },
    hold: isCheck ? openProgress : openPad,
  });

  update();
  return { el, update };
}

function subtitle(habit, today, entry, target, done, week, next) {
  const value = entry?.value ?? 0;
  if (habit.type === 'check') {
    if (done && entry.variant) return `${entry.variant} done${week ? `, ${week.done} of ${week.times}` : ''}`;
    if (done) return 'Done. Tap to undo';
    if (week) return `${week.done} of ${week.times} this week${next ? `. Next: ${next}` : ''}`;
    if (next) return `Next: ${next}`;
    return habit.label || describeSchedule(activeOn(habit, today).schedule);
  }
  const amount = `${value} / ${target} ${habit.unit}`;
  if (value > 0) return week ? `${amount}, ${week.done} of ${week.times} this week` : amount;
  return `${amount}. ${habit.type === 'duration' ? 'Tap to log' : 'Hold to enter'}`;
}
