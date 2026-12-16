// The create / edit habit screen. It is also used to adjust a starter
// template before adding it, so it never saves anything itself: it hands the
// result to onSave.
import { h } from '../components/dom.js';
import { GLYPHS, glyph, habitIcon } from '../components/glyphs.js';
import { confirmSheet } from '../components/confirm.js';
import { showToast } from '../components/toast.js';
import * as state from '../state.js';
import { DAY_SHORT, DAY_LONG } from '../utils/dates.js';
import { activeOn, sameSchedule } from '../utils/schedule.js';

export const COLOURS = ['cyan', 'blue', 'violet', 'magenta', 'coral', 'amber', 'lime', 'mint'];
const PATTERNS = ['grid', 'dots', 'hex', 'scanlines', 'radial', 'topo'];
const PATTERN_NAMES = { grid: 'Grid', dots: 'Dots', hex: 'Hex', scanlines: 'Scanlines', radial: 'Radial pulse', topo: 'Topographic' };

export const blankDraft = () => ({
  name: '', label: '', icon: 'glyph:pulse', colour: 'cyan', pattern: 'grid',
  type: 'check', unit: '', target: 1, promptForNote: false, schedule: { kind: 'daily' },
});

/** Opens for an existing habit. */
export function editHabit(habit) {
  const today = state.getToday();
  const active = activeOn(habit, today) ?? habit.scheduleHistory.at(-1);
  openEditor({
    heading: 'Edit habit',
    draft: { ...habit, schedule: active.schedule, target: active.target },
    existing: habit,
    onSave: ({ schedule, target, change, ...fields }) => state.updateHabit(habit.id, fields, change),
  });
}

export function openEditor({ heading, draft: initial, existing = null, saveLabel = 'Save', onSave }) {
  const draft = structuredClone(initial);
  const today = state.getToday();
  const hasEntries = existing && state.entriesFor(existing.id).size > 0;
  // Remembered separately so switching schedule type and back loses nothing.
  let days = draft.schedule.days ?? [0, 1, 2, 3, 4];
  let times = draft.schedule.times ?? 3;
  let from = today;
  let until = '';

  const close = () => {
    page.classList.add('is-closing');
    setTimeout(() => page.remove(), 200);
  };
  const error = h('p', { class: 'error', role: 'alert', hidden: true });

  // ---- name and look
  const preview = h('div', { class: 'editor-preview' });
  const drawPreview = () => {
    page.style.setProperty('--hc', `var(--c-${draft.colour})`);
    page.dataset.pattern = draft.pattern;
    preview.replaceChildren(habitIcon(draft.icon, 34));
  };
  const name = h('input', {
    class: 'field', id: 'f-name', type: 'text', maxlength: 40, autocomplete: 'off', value: draft.name,
    placeholder: 'e.g. Morning walk', oninput: () => { draft.name = name.value; },
  });
  const label = h('input', {
    class: 'field', id: 'f-label', type: 'text', maxlength: 50, autocomplete: 'off', value: draft.label ?? '',
    placeholder: 'e.g. Before breakfast', oninput: () => { draft.label = label.value; },
  });

  const emoji = h('input', {
    class: 'field', id: 'f-emoji', type: 'text', autocomplete: 'off', placeholder: 'Or type one emoji',
    'aria-label': 'Or type one emoji',
    value: draft.icon.startsWith('glyph:') ? '' : draft.icon,
    oninput: () => {
      // Keep only the last whole emoji (some are several characters long).
      const all = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(emoji.value.trim())];
      const last = all.at(-1)?.segment ?? '';
      if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(last)) {
        emoji.value = last;
        draft.icon = last;
        icons.draw();
        drawPreview();
      }
    },
  });
  const icons = choices({
    cls: 'glyph-grid', label: 'Icon', options: Object.keys(GLYPHS), selected: () => draft.icon.slice(6),
    render: (id) => glyph(id, 22), name: (id) => id,
    pick: (id) => { draft.icon = `glyph:${id}`; emoji.value = ''; drawPreview(); },
  });
  const colours = choices({
    cls: 'swatches', label: 'Colour', options: COLOURS, selected: () => draft.colour, name: (id) => id,
    render: (id) => h('span', { class: 'swatch', style: `--hc:var(--c-${id})` }),
    pick: (id) => { draft.colour = id; drawPreview(); },
  });
  const patterns = choices({
    cls: 'pattern-grid', label: 'Background pattern', options: PATTERNS, selected: () => draft.pattern,
    name: (id) => PATTERN_NAMES[id],
    render: (id) => [h('span', { class: 'pattern-sample', 'data-pattern': id }), h('span', {}, PATTERN_NAMES[id])],
    pick: (id) => { draft.pattern = id; drawPreview(); },
  });

  // ---- type and target
  const target = h('input', {
    class: 'field num', id: 'f-target', type: 'text', inputmode: 'decimal', autocomplete: 'off',
    value: String(draft.target), oninput: () => drawChange(),
  });
  const unit = h('input', {
    class: 'field', id: 'f-unit', type: 'text', maxlength: 16, autocomplete: 'off', value: draft.unit,
    placeholder: 'e.g. glasses', oninput: () => { draft.unit = unit.value; },
  });
  const unitField = field('Unit', unit);
  const targetFields = h('div', { class: 'row-2' }, field('Daily target', target), unitField);
  const drawType = () => {
    targetFields.hidden = draft.type === 'check';
    unitField.hidden = draft.type === 'duration';
  };
  const types = choices({
    cls: 'segmented', label: 'Type', options: ['check', 'count', 'duration'], selected: () => draft.type,
    name: (id) => ({ check: 'Done / not done', count: 'Count', duration: 'Minutes' })[id],
    render: (id) => ({ check: 'Tick', count: 'Count', duration: 'Minutes' })[id],
    pick: (id) => {
      draft.type = id;
      if (id === 'duration' && readTarget() <= 1) target.value = '30';
      if (id === 'count' && readTarget() <= 1) target.value = '8';
      drawType();
      drawChange();
    },
  });
  const readTarget = () => (draft.type === 'check' ? 1 : Number(target.value.replace(',', '.')));

  // ---- schedule
  const readSchedule = () => {
    if (draft.schedule.kind === 'weekdays') return { kind: 'weekdays', days: [...days].sort() };
    if (draft.schedule.kind === 'weekly') return { kind: 'weekly', times };
    return { kind: 'daily' };
  };
  const scheduleDetail = h('div', {});
  const drawSchedule = () => {
    const { kind } = draft.schedule;
    if (kind === 'daily') scheduleDetail.replaceChildren();
    if (kind === 'weekdays') {
      scheduleDetail.replaceChildren(h('div', { class: 'day-picker' }, DAY_SHORT.map((short, d) => h('button', {
        type: 'button', class: 'day', 'aria-pressed': String(days.includes(d)), 'aria-label': DAY_LONG[d],
        onclick: (e) => {
          days = days.includes(d) ? days.filter((x) => x !== d) : [...days, d];
          e.currentTarget.setAttribute('aria-pressed', String(days.includes(d)));
          drawChange();
        },
      }, short))));
    }
    if (kind === 'weekly') {
      const out = h('output', { class: 'num' });
      const set = (n) => { times = Math.max(1, Math.min(7, n)); out.textContent = times; drawChange(); };
      out.textContent = times;
      scheduleDetail.replaceChildren(h('div', { class: 'stepper' },
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Fewer', onclick: () => set(times - 1) }, glyph('minus')),
        h('span', {}, out, ' times a week'),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'More', onclick: () => set(times + 1) }, glyph('plus'))));
    }
  };
  const kinds = choices({
    cls: 'segmented', label: 'Schedule', options: ['daily', 'weekdays', 'weekly'], selected: () => draft.schedule.kind,
    name: (id) => ({ daily: 'Every day', weekdays: 'Set days', weekly: 'Per week' })[id],
    render: (id) => ({ daily: 'Every day', weekdays: 'Set days', weekly: 'Per week' })[id],
    pick: (id) => { draft.schedule = { kind: id }; drawSchedule(); drawChange(); },
  });

  // ---- when an edited schedule or target applies from
  const scheduleChanged = () => existing
    && (!sameSchedule(readSchedule(), initial.schedule) || readTarget() !== initial.target);
  const fromInput = h('input', {
    class: 'field', id: 'f-from', type: 'date', min: today, value: from, oninput: () => { from = fromInput.value; },
  });
  const untilInput = h('input', {
    class: 'field', id: 'f-until', type: 'date', min: today, oninput: () => { until = untilInput.value; },
  });
  const changeBox = h('div', { class: 'change-box', hidden: true },
    h('p', { class: 'label' }, 'When this change applies'),
    h('div', { class: 'row-2' }, field('From', fromInput), field('Until (optional)', untilInput)),
    h('p', { class: 'hint' }, 'Past days keep their old schedule and target. With an end date, the previous ones return by themselves the next day.'));
  function drawChange() { changeBox.hidden = !scheduleChanged(); }

  // ---- saving
  const fail = (message) => {
    error.textContent = message;
    error.hidden = false;
    error.scrollIntoView({ block: 'center' });
  };
  const submit = () => {
    const schedule = readSchedule();
    const goal = readTarget();
    if (!draft.name.trim()) return fail('Give the habit a name.');
    if (!(goal > 0)) return fail('The daily target must be a number above zero.');
    if (schedule.kind === 'weekdays' && !schedule.days.length) return fail('Pick at least one day.');
    let change = null;
    if (scheduleChanged()) {
      if (!from || from < today) return fail('The change can start today or later.');
      if (until && until < from) return fail('The end date must be on or after the start date.');
      change = { schedule, target: goal, effectiveFrom: from, ...(until ? { effectiveTo: until } : {}) };
    }
    onSave({
      name: draft.name.trim(), label: (draft.label ?? '').trim(), icon: draft.icon, colour: draft.colour,
      pattern: draft.pattern, type: draft.type, promptForNote: draft.promptForNote,
      unit: draft.type === 'duration' ? 'min' : draft.type === 'count' ? draft.unit.trim() || 'times' : '',
      schedule, target: goal, ...(existing ? { change } : {}),
    });
    close();
  };

  const prompt = h('input', {
    type: 'checkbox', role: 'switch', class: 'switch', checked: draft.promptForNote,
    onchange: () => { draft.promptForNote = prompt.checked; },
  });

  const page = h('div', { class: 'page', role: 'dialog', 'aria-modal': 'true', 'aria-label': heading },
    h('header', { class: 'page-head' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cancel', onclick: close }, glyph('close')),
      h('h1', {}, heading),
      h('button', { class: 'btn btn-primary btn-small', type: 'button', onclick: submit }, saveLabel)),
    h('div', { class: 'page-body scroll' },
      preview,
      error,
      field('Name', name),
      field('Short description (optional)', label),
      group('Type',
        hasEntries
          ? h('p', { class: 'hint' }, `${{ check: 'Tick', count: 'Count', duration: 'Minutes' }[draft.type]}. The type is fixed once a habit has been logged.`)
          : types.el,
        targetFields),
      group('Schedule', kinds.el, scheduleDetail),
      changeBox,
      h('label', { class: 'switch-row' },
        h('span', {}, 'Ask for a note', h('small', {}, 'Opens a note straight after logging')), prompt),
      group('Colour', colours.el),
      group('Icon', icons.el, emoji),
      group('Background pattern', patterns.el,
        h('p', { class: 'hint' }, 'Shown behind this habit’s own screen.')),
      existing && h('div', { class: 'stack danger-zone' },
        h('button', {
          class: 'btn', type: 'button', onclick: () => {
            state.setArchived(existing.id, !existing.archived);
            close();
            showToast(existing.archived ? `${existing.name} restored` : `${existing.name} archived`, {
              action: 'Undo', onAction: () => state.setArchived(existing.id, existing.archived),
            });
          },
        }, existing.archived ? 'Restore habit' : 'Archive habit'),
        h('button', {
          class: 'btn btn-danger-outline', type: 'button', onclick: () => confirmSheet({
            title: 'Delete habit?',
            message: `This permanently deletes “${existing.name}” and everything logged for it. It can’t be undone. Archiving hides it and keeps the history.`,
            action: 'Delete permanently',
            onConfirm: () => { state.removeHabit(existing.id); close(); showToast(`${existing.name} deleted`); },
          }),
        }, 'Delete habit'))));

  drawPreview();
  drawType();
  drawSchedule();
  document.getElementById('layers').append(page);
}

// ---------------------------------------------------------------- small parts

const field = (text, input) => h('div', { class: 'field-wrap' }, h('label', { class: 'label', for: input.id }, text), input);
const group = (text, ...children) => h('section', { class: 'field-wrap' }, h('p', { class: 'label' }, text), ...children);

/** A set of buttons where exactly one is selected. */
function choices({ cls, label, options, selected, render, name, pick }) {
  const buttons = options.map((id) => h('button', {
    type: 'button', class: 'choice', 'aria-label': name(id), onclick: () => { pick(id); draw(); },
  }, render(id)));
  const draw = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i] === selected())));
  draw();
  return { el: h('div', { class: cls, role: 'group', 'aria-label': label }, buttons), draw };
}
