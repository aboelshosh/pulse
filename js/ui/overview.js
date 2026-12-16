import { h } from '../components/dom.js';
import { glyph } from '../components/glyphs.js';

export function renderOverview(root) {
  root.append(
    h('header', { class: 'screen-head' }, h('div', {}, h('p', { class: 'label' }, 'Progress'), h('h1', {}, 'Overview'))),
    h('div', { class: 'empty' },
      glyph('overview', 40),
      h('h2', {}, 'Coming in Stage 2'),
      h('p', { class: 'muted' }, 'Your weekly ring and best-day insights will appear here. Everything you log now will count towards them.')));
}
