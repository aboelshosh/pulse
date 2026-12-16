// The message bar above the tabs, with an optional button such as Undo.
import { h } from './dom.js';

let timer = null;

export function showToast(message, { action, onAction, ms = 6000, sticky = false } = {}) {
  const host = document.getElementById('toasts');
  clearTimeout(timer);
  const close = () => host.querySelector('.toast')?.remove();
  host.replaceChildren(h('div', { class: 'toast' },
    h('span', { class: 'toast-text' }, message),
    action && h('button', {
      class: 'toast-action', type: 'button', onclick: () => { clearTimeout(timer); close(); onAction(); },
    }, action)));
  if (!sticky) timer = setTimeout(close, ms);
}
