// Month heatmap. Swipe sideways or use the arrows to change month.
import { h } from './dom.js';
import { glyph } from './glyphs.js';
import { DAY_SHORT, addMonths, formatDMY, formatMonth, monthCells, startOfMonth } from '../utils/dates.js';
import { calendarState, progressOf, startDate } from '../utils/schedule.js';

const SPOKEN = {
  done: 'done', partial: 'partly done', missed: 'missed', open: 'due today', off: 'nothing required',
  future: 'not here yet', before: 'before this habit started',
};
const LEGEND = [['done', 'Done'], ['partial', 'Part'], ['missed', 'Missed'], ['off', 'Not required']];

/** month is remembered by the caller, so a redraw stays on the same page. */
export function createCalendar({ habit, entries, today, month, onMonth, onDay }) {
  const firstMonth = startOfMonth(startDate(habit) < today ? startDate(habit) : today);
  const lastMonth = startOfMonth(today);
  let current = month;
  let swiped = false;

  const title = h('h2', { 'aria-live': 'polite' });
  const prev = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Previous month', onclick: () => turn(-1) }, glyph('back'));
  const next = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Next month', onclick: () => turn(1) }, glyph('next'));
  const grid = h('div', { class: 'month' });

  const cell = (date) => {
    if (!date) return h('span', {});
    const entry = entries.get(date);
    const look = calendarState(habit, date, entry, today);
    return h('button', {
      class: `cell is-${look}${date === today ? ' is-today' : ''}`, type: 'button',
      style: look === 'partial' ? `--fill:${Math.round(progressOf(habit, date, entry) * 100)}%` : null,
      disabled: look === 'future' || look === 'before',
      'aria-label': `${formatDMY(date)}, ${SPOKEN[look]}${entry?.variant ? `, ${entry.variant}` : ''}${entry?.note ? ', has a note' : ''}`,
      onclick: () => onDay(date),
    }, String(Number(date.slice(8))),
    entry?.variant && h('b', { class: 'cell-type' }, entry.variant[0].toUpperCase()), entry?.note && h('i', { class: 'cell-note' }));
  };
  const draw = () => {
    title.textContent = formatMonth(current);
    prev.disabled = current <= firstMonth;
    next.disabled = current >= lastMonth;
    grid.replaceChildren(...monthCells(current).map(cell));
  };
  function turn(by) {
    const target = addMonths(current, by);
    if (target < firstMonth || target > lastMonth) return false;
    current = target;
    onMonth(current);
    draw();
    grid.style.transform = '';
    grid.classList.remove('from-left', 'from-right');
    void grid.offsetWidth; // restarts the slide-in animation
    grid.classList.add(by > 0 ? 'from-right' : 'from-left');
    return true;
  }

  // Swipe. CSS touch-action: pan-y leaves up-and-down scrolling to iOS, which
  // sends pointercancel if the finger turns out to be scrolling the page.
  let start = null;
  grid.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY }; swiped = false; });
  grid.addEventListener('pointermove', (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    if (!swiped && (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(e.clientY - start.y))) return;
    if (!swiped) { swiped = true; grid.setPointerCapture(e.pointerId); }
    grid.style.transform = `translateX(${dx * 0.6}px)`;
  });
  const end = (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    start = null;
    if (!swiped) return;
    if (e.type !== 'pointerup' || Math.abs(dx) < 50 || !turn(dx < 0 ? 1 : -1)) grid.style.transform = '';
  };
  grid.addEventListener('pointerup', end);
  grid.addEventListener('pointercancel', end);
  // A swipe that ends over a day must not open that day.
  grid.addEventListener('click', (e) => {
    if (swiped) { e.stopPropagation(); swiped = false; }
  }, true);

  draw();
  return h('section', { class: 'card glass calendar' },
    h('header', { class: 'month-head' }, prev, title, next),
    h('div', { class: 'month month-days', 'aria-hidden': 'true' }, DAY_SHORT.map((d) => h('span', {}, d))),
    h('div', { class: 'month-window' }, grid),
    h('div', { class: 'legend', 'aria-hidden': 'true' }, LEGEND.map(([look, text]) => h('span', {},
      h('i', { class: `cell is-${look}`, style: '--fill:50%' }), text))));
}
