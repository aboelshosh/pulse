import { h } from './dom.js';
import { glyph } from './glyphs.js';

const TABS = [['today', 'Today'], ['overview', 'Overview'], ['habits', 'Habits'], ['settings', 'Settings']];

export function createTabBar(onSelect) {
  const buttons = new Map(TABS.map(([id, label]) => [id, h('button', {
    class: 'tab', type: 'button', onclick: () => onSelect(id),
  }, glyph(id, 23), h('span', {}, label))]));
  return {
    el: h('nav', { class: 'tabs glass', 'aria-label': 'Main' }, [...buttons.values()]),
    select(active) {
      for (const [id, button] of buttons) {
        if (id === active) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
    },
  };
}
