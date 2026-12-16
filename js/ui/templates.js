// Starter habits, offered on first run and from the Habits screen.
import { h } from '../components/dom.js';
import { glyph, habitIcon } from '../components/glyphs.js';
import { blankDraft, openEditor } from './editor.js';
import { chooseBackup } from './backup.js';
import * as state from '../state.js';
import { describeSchedule } from '../utils/schedule.js';

const WEEKDAYS = { kind: 'weekdays', days: [0, 1, 2, 3, 4] };
const TEMPLATES = [
  { name: 'Site learning log', icon: 'glyph:helmet', colour: 'amber', pattern: 'grid', schedule: WEEKDAYS, promptForNote: true },
  { name: 'Training', icon: 'glyph:dumbbell', colour: 'coral', pattern: 'hex', schedule: { kind: 'weekly', times: 4 }, variants: ['Upper', 'Lower'] },
  { name: 'Prayer', icon: 'glyph:candle', colour: 'violet', pattern: 'radial', schedule: { kind: 'daily' } },
  { name: 'Fasting', icon: 'glyph:leaf', colour: 'lime', pattern: 'topo', schedule: { kind: 'weekdays', days: [2, 4] } },
  { name: 'Study', icon: 'glyph:book', colour: 'cyan', pattern: 'dots', schedule: WEEKDAYS, type: 'duration', unit: 'min', target: 60 },
  { name: 'Bed on time', label: 'Bed by 10:30pm', icon: 'glyph:moon', colour: 'magenta', pattern: 'scanlines', schedule: { kind: 'daily' } },
];

export function openTemplates({ firstRun = false } = {}) {
  const items = TEMPLATES.map((t) => ({ draft: { ...blankDraft(), ...t }, on: firstRun }));
  const finish = () => {
    if (!state.getSettings().setupDone) state.updateSettings({ setupDone: true });
    page.classList.add('is-closing');
    setTimeout(() => page.remove(), 200);
  };
  const add = h('button', {
    class: 'btn btn-primary', type: 'button', onclick: () => {
      state.createHabits(items.filter((i) => i.on).map((i) => i.draft));
      finish();
    },
  });
  const drawButton = () => {
    const n = items.filter((i) => i.on).length;
    add.textContent = n ? `Add ${n} habit${n === 1 ? '' : 's'}` : 'Select habits to add';
    add.disabled = !n;
  };

  const list = h('div', { class: 'list' });
  const draw = () => {
    list.replaceChildren(...items.map((item) => {
      const d = item.draft;
      return h('div', { class: 'row glass template', style: `--hc:var(--c-${d.colour})` },
        h('button', {
          class: 'row-main', type: 'button', 'aria-pressed': String(item.on),
          onclick: (e) => {
            item.on = !item.on;
            e.currentTarget.setAttribute('aria-pressed', String(item.on));
            drawButton();
          },
        },
        h('span', { class: 'select-box' }, glyph('check', 16)),
        h('span', { class: 'icon-badge' }, habitIcon(d.icon, 22)),
        h('span', { class: 'row-text' },
          h('span', { class: 'row-name' }, d.name),
          h('span', { class: 'row-sub' }, [describeSchedule(d.schedule),
            d.type !== 'check' && `${d.target} ${d.unit}`, d.variants.join(' / '), d.label].filter(Boolean).join(', ')))),
        h('button', {
          class: 'icon-btn', type: 'button', 'aria-label': `Edit ${d.name} before adding`,
          onclick: () => openEditor({
            heading: 'Edit before adding', draft: d, saveLabel: 'Done',
            onSave: (next) => { item.draft = next; item.on = true; draw(); },
          }),
        }, glyph('pen', 20)));
    }));
    drawButton();
  };

  const page = h('div', { class: firstRun ? 'page is-instant' : 'page', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Starter habits' },
    h('div', { class: 'page-body scroll' },
      h('div', { class: 'welcome' },
        h('p', { class: 'label' }, firstRun ? 'Welcome to Pulse' : 'Templates'),
        h('h1', {}, firstRun ? 'Choose your starting habits' : 'Starter habits'),
        h('p', { class: 'muted' }, 'Tap to include or skip. Use the pen to change one first.')),
      list),
    h('footer', { class: 'page-foot' }, add,
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: finish }, firstRun ? 'Start with none' : 'Cancel'),
      firstRun && h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => chooseBackup(finish) }, 'Restore from a backup')));
  draw();
  document.getElementById('layers').append(page);
}
