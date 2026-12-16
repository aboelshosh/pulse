// Every habit at a glance: this week's combined ring, then one row each.
import { h } from '../components/dom.js';
import { glyph, habitIcon } from '../components/glyphs.js';
import { createRing } from '../components/ring.js';
import * as state from '../state.js';
import { DAY_SHORT, formatDMY, weekDates } from '../utils/dates.js';
import { bestAndWorstDays, weekTotals } from '../utils/schedule.js';

export function renderOverview(root, { go }) {
  const today = state.getToday();
  const week = weekDates(today);
  const habits = state.activeHabits();
  const head = h('header', { class: 'screen-head' },
    h('div', {}, h('p', { class: 'label' }, `${formatDMY(week[0])} to ${formatDMY(week[6])}`), h('h1', {}, 'Overview')));

  if (!habits.length) {
    root.append(head, h('div', { class: 'empty' }, glyph('overview', 40), h('h2', {}, 'Nothing to show yet'),
      h('p', { class: 'muted' }, 'Add a habit and your week will build up here.'),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => go('habits') }, 'Add habits')));
    return;
  }

  const rows = habits.map((habit) => {
    const entries = state.entriesFor(habit.id);
    return { habit, totals: weekTotals(habit, entries, today), days: bestAndWorstDays(habit, entries, today) };
  });
  const done = rows.reduce((sum, r) => sum + r.totals.done, 0);
  const planned = rows.reduce((sum, r) => sum + r.totals.planned, 0);
  const share = planned ? done / planned : 0;
  const ring = createRing({
    size: 196, stroke: 9,
    content: h('div', { class: 'week-number' }, h('strong', { class: 'num' }, `${Math.round(share * 100)}%`), h('span', { class: 'muted' }, 'of this week')),
  });

  root.append(head,
    h('section', { class: 'week-ring' }, ring.el,
      h('p', { class: 'muted' }, planned ? `${done} of ${planned} done, all habits combined` : 'Nothing planned this week')),
    h('h2', { class: 'label section' }, 'Best and worst days'),
    h('div', { class: 'list' }, rows.map(({ habit, totals, days }) => h('button', {
      class: 'row glass row-main', type: 'button', style: `--hc:var(--c-${habit.colour})`,
      onclick: () => go('detail', { habitId: habit.id }),
    },
    h('span', { class: 'icon-badge' }, habitIcon(habit.icon, 22)),
    h('span', { class: 'row-text' }, h('span', { class: 'row-name' }, habit.name), insight(days)),
    h('span', { class: 'week-count num' }, `${totals.done}/${totals.planned}`)))),
    h('p', { class: 'hint footnote' }, 'The numbers on the right are for this week. Tap a habit for its full history.'));
  // Set after drawing so the ring sweeps up to its value.
  requestAnimationFrame(() => requestAnimationFrame(() => ring.set(share)));
}

function insight(days) {
  if (!days) return h('span', { class: 'row-sub' }, 'Needs about two weeks of history');
  // When most days tie, naming them all says nothing useful.
  const names = (list) => (list.length && list.length <= 2 ? list.map((d) => DAY_SHORT[d]).join(', ') : null);
  const best = names(days.best);
  const worst = names(days.worst);
  if (!best && !worst) return h('span', { class: 'row-sub' }, 'Even across the week');
  return h('span', { class: 'row-sub' }, [best && `Best: ${best}`, worst && `Worst: ${worst}`].filter(Boolean).join('. '));
}
