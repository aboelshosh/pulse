import { h } from './dom.js';
import { glyph } from './glyphs.js';
import { openSheet } from './sheet.js';

/**
 * Quick amounts log straight away (two taps in total). Typed numbers can be
 * added to the day's total or replace it, which is how mistakes are fixed.
 */
export function openNumberPad({ habit, current, target, onSubmit, onProgress }) {
  const presets = habit.type === 'duration' ? [15, 30, 60] : [2, 5, 10];
  let typed = '';
  const display = h('output', { class: 'pad-display' });
  const addBtn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Add');
  const setBtn = h('button', { class: 'btn', type: 'button' }, 'Set total');

  const draw = () => {
    display.textContent = typed || '0';
    display.classList.toggle('is-empty', !typed);
    addBtn.disabled = !(Number(typed) > 0);
    setBtn.disabled = typed === '' || typed === '.';
  };
  const press = (key) => {
    if (key === 'del') typed = typed.slice(0, -1);
    else if (key === '.') { if (!typed.includes('.')) typed = `${typed || '0'}.`; }
    else if (typed.replace('.', '').length < 5) typed = typed === '0' ? key : typed + key;
    draw();
  };

  openSheet({
    title: habit.name,
    colour: habit.colour,
    content: (close) => {
      const finish = (value) => { close(); onSubmit(value); };
      addBtn.addEventListener('click', () => finish(current + Number(typed)));
      setBtn.addEventListener('click', () => finish(Number(typed)));
      draw();
      return h('div', { class: 'stack pad' },
        h('div', { class: 'card-head' },
          h('p', { class: 'label' }, `Today ${current} of ${target} ${habit.unit}`),
          h('button', { class: 'link-btn', type: 'button', onclick: () => { close(); onProgress(); } }, 'View progress')),
        h('div', { class: 'pad-presets' }, presets.map((n) => h('button', {
          class: 'btn btn-tint', type: 'button', onclick: () => finish(current + n),
        }, `+${n}`))),
        display,
        h('div', { class: 'pad-keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((key) => h('button', {
          class: 'pad-key', type: 'button',
          'aria-label': key === 'del' ? 'Delete last digit' : key === '.' ? 'Decimal point' : key,
          onclick: () => press(key),
        }, key === 'del' ? glyph('erase') : key))),
        h('div', { class: 'row-2' }, setBtn, addBtn));
    },
  });
}
