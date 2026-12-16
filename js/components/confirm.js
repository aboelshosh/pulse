import { h } from './dom.js';
import { openSheet } from './sheet.js';

export function confirmSheet({ title, message, action, onConfirm }) {
  openSheet({
    title,
    content: (close) => h('div', { class: 'stack' },
      h('p', { class: 'muted' }, message),
      h('button', { class: 'btn btn-danger', type: 'button', onclick: () => { close(); onConfirm(); } }, action),
      h('button', { class: 'btn', type: 'button', onclick: close }, 'Cancel')),
  });
}
