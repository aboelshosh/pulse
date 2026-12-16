// A panel that slides up from the bottom. Tapping outside it closes it.
import { h } from './dom.js';
import { glyph } from './glyphs.js';

export function openSheet({ title, colour, content, onClose }) {
  const returnFocus = document.activeElement;
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    window.visualViewport?.removeEventListener('resize', liftAboveKeyboard);
    window.visualViewport?.removeEventListener('scroll', liftAboveKeyboard);
    onClose?.();
    layer.classList.add('is-closing');
    setTimeout(() => layer.remove(), 200);
    returnFocus?.focus?.({ preventScroll: true });
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };

  const panel = h('section', { class: 'sheet glass', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('header', { class: 'sheet-head' },
      h('h2', {}, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: close }, glyph('close'))),
    content(close));
  const layer = h('div', { class: 'sheet-layer', style: colour ? `--hc:var(--c-${colour})` : '' },
    h('div', { class: 'sheet-backdrop', onclick: close }), panel);

  // The iPhone keyboard covers the page instead of resizing it, so measure
  // how much is covered and lift the panel by that amount.
  const liftAboveKeyboard = () => {
    const vv = window.visualViewport;
    const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    layer.style.setProperty('--keyboard', `${covered}px`);
    layer.classList.toggle('has-keyboard', covered > 80);
  };
  window.visualViewport?.addEventListener('resize', liftAboveKeyboard);
  window.visualViewport?.addEventListener('scroll', liftAboveKeyboard);
  document.addEventListener('keydown', onKey);
  document.getElementById('layers').append(layer);
  return close;
}
