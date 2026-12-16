import { h } from '../components/dom.js';
import { glyph, habitIcon } from '../components/glyphs.js';
import { makeSortable } from '../components/reorder.js';
import { blankDraft, openEditor } from './editor.js';
import { openTemplates } from './templates.js';
import * as state from '../state.js';
import { activeOn, describeSchedule } from '../utils/schedule.js';

export function renderHabits(root, { go }) {
  let focusId = null; // keeps keyboard focus on a handle after a redraw

  const row = (habit, sortable) => {
    const active = activeOn(habit, state.getToday()) ?? habit.scheduleHistory.at(-1);
    const details = [describeSchedule(active.schedule), habit.type !== 'check' && `${active.target} ${habit.unit}`];
    return h('div', { class: 'row glass', 'data-id': habit.id, style: `--hc:var(--c-${habit.colour})` },
      h('button', { class: 'row-main', type: 'button', onclick: () => go('detail', { habitId: habit.id }) },
        h('span', { class: 'icon-badge' }, habitIcon(habit.icon, 22)),
        h('span', { class: 'row-text' },
          h('span', { class: 'row-name' }, habit.name),
          h('span', { class: 'row-sub' }, details.filter(Boolean).join(', ')))),
      sortable && h('button', {
        class: 'icon-btn drag-handle', type: 'button',
        'aria-label': `Reorder ${habit.name}. Drag, or use the up and down arrow keys`,
      }, glyph('grip', 22)));
  };

  const draw = () => {
    const active = state.activeHabits();
    const archived = state.archivedHabits();
    const list = h('div', { class: 'list' }, active.map((x) => row(x, true)));
    makeSortable(list, root, (ids, movedId) => { focusId = movedId ?? null; state.reorder(ids); });

    root.replaceChildren(
      h('header', { class: 'screen-head' },
        h('div', {}, h('p', { class: 'label' }, `${active.length} active`), h('h1', {}, 'Habits')),
        h('button', {
          class: 'btn btn-primary btn-small', type: 'button',
          onclick: () => openEditor({
            heading: 'New habit', draft: blankDraft(), onSave: (fields) => state.createHabits([fields]),
          }),
        }, glyph('plus', 18), 'New')),
      active.length ? list : h('div', { class: 'empty' },
        glyph('habits', 40), h('h2', {}, 'No active habits'),
        h('p', { class: 'muted' }, 'Create your own with New, or start from a template.')),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => openTemplates() }, 'Add from templates'),
      ...(archived.length ? [h('section', {},
        h('h2', { class: 'label section' }, 'Archived'),
        h('div', { class: 'list is-archived' }, archived.map((x) => row(x, false))))] : []));
    if (focusId) root.querySelector(`[data-id="${CSS.escape(focusId)}"] .drag-handle`)?.focus();
    focusId = null;
  };

  draw();
  return state.on('habits', draw);
}
