// Form pieces shared by the editor and the sheets.
import { h } from './dom.js';
import { glyph } from './glyphs.js';
import { DAY_SHORT, DAY_LONG } from '../utils/dates.js';

export const field = (text, input) => h('div', { class: 'field-wrap' }, h('label', { class: 'label', for: input.id }, text), input);
export const group = (text, ...children) => h('section', { class: 'field-wrap' }, h('p', { class: 'label' }, text), ...children);

/** Reads a number typed by hand, accepting a comma as the decimal point. */
export const readNumber = (input) => Number(input.value.trim().replace(',', '.'));

/** A set of buttons where exactly one is selected. */
export function choices({ cls, label, options, selected, render, name, pick }) {
  const buttons = options.map((id) => h('button', {
    type: 'button', class: 'choice', 'aria-label': name(id), onclick: () => { pick(id); draw(); },
  }, render(id)));
  const draw = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i] === selected())));
  draw();
  return { el: h('div', { class: cls, role: 'group', 'aria-label': label }, buttons), draw };
}

const KINDS = { daily: 'Every day', weekdays: 'Set days', weekly: 'Per week' };

/** Every day / chosen days / times per week. read() gives the schedule. */
export function schedulePicker(initial, onChange = () => {}) {
  let { kind } = initial;
  // Remembered separately so switching kinds and back loses nothing.
  let days = initial.days ?? [0, 1, 2, 3, 4];
  let times = initial.times ?? 3;
  const detail = h('div', {});

  const draw = () => {
    if (kind === 'daily') detail.replaceChildren();
    if (kind === 'weekdays') {
      detail.replaceChildren(h('div', { class: 'day-picker' }, DAY_SHORT.map((short, d) => h('button', {
        type: 'button', class: 'day', 'aria-pressed': String(days.includes(d)), 'aria-label': DAY_LONG[d],
        onclick: (e) => {
          days = days.includes(d) ? days.filter((x) => x !== d) : [...days, d];
          e.currentTarget.setAttribute('aria-pressed', String(days.includes(d)));
          onChange();
        },
      }, short))));
    }
    if (kind === 'weekly') {
      const out = h('output', { class: 'num' }, String(times));
      const set = (n) => { times = Math.max(1, Math.min(7, n)); out.textContent = times; onChange(); };
      detail.replaceChildren(h('div', { class: 'stepper' },
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Fewer', onclick: () => set(times - 1) }, glyph('minus')),
        h('span', {}, out, ' times a week'),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'More', onclick: () => set(times + 1) }, glyph('plus'))));
    }
  };
  const kinds = choices({
    cls: 'segmented', label: 'Schedule', options: Object.keys(KINDS), selected: () => kind,
    name: (id) => KINDS[id], render: (id) => KINDS[id],
    pick: (id) => { kind = id; draw(); onChange(); },
  });
  draw();
  return {
    el: h('div', { class: 'field-wrap' }, kinds.el, detail),
    read() {
      if (kind === 'weekdays') return { kind, days: [...days].sort() };
      if (kind === 'weekly') return { kind, times };
      return { kind: 'daily' };
    },
  };
}

/** Start date and optional end date for a schedule change. */
export function changeDates(today) {
  const from = h('input', { class: 'field', id: 'f-from', type: 'date', min: today, value: today });
  const until = h('input', { class: 'field', id: 'f-until', type: 'date', min: today });
  return {
    el: h('div', { class: 'field-wrap' },
      h('div', { class: 'row-2' }, field('From', from), field('Until (optional)', until)),
      h('p', { class: 'hint' }, 'Past days keep their old schedule and target. With an end date, the previous ones return by themselves the next day.')),
    read: () => ({ effectiveFrom: from.value, ...(until.value ? { effectiveTo: until.value } : {}) }),
  };
}

/** Returns a message if the change can't be saved, or null if it's fine. */
export function changeProblem({ schedule, target, effectiveFrom, effectiveTo }, today) {
  if (schedule.kind === 'weekdays' && !schedule.days.length) return 'Pick at least one day.';
  if (!(target > 0)) return 'The daily target must be a number above zero.';
  if (!effectiveFrom || effectiveFrom < today) return 'The change can start today or later.';
  if (effectiveTo && effectiveTo < effectiveFrom) return 'The end date must be on or after the start date.';
  return null;
}
