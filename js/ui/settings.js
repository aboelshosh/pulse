import { h } from '../components/dom.js';
import { dataCard } from './backup.js';
import * as state from '../state.js';
import { COLOURS } from '../utils/options.js';

export function renderSettings(root) {
  const settings = state.getSettings();
  const zones = Intl.supportedValuesOf?.('timeZone') ?? [];
  const ordered = [...new Set([settings.timezone, ...zones.filter((z) => z.startsWith('Australia/')), ...zones])];

  const accents = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Accent colour' }, COLOURS.map((c) => h('button', {
    class: 'choice', type: 'button', 'aria-label': c, 'aria-pressed': String(c === settings.accent),
    onclick: (e) => {
      accents.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      state.updateSettings({ accent: c });
    },
  }, h('span', { class: 'swatch', style: `--hc:var(--c-${c})` }))));

  const select = (id, value, options, onPick) => h('select', { class: 'field', id, onchange: (e) => onPick(e.target.value) },
    options.map(([v, text]) => h('option', { value: v, selected: v === value }, text)));
  const version = h('span', { class: 'num' }, 'not installed yet');

  root.append(
    h('header', { class: 'screen-head' }, h('div', {}, h('p', { class: 'label' }, 'Pulse'), h('h1', {}, 'Settings'))),
    h('section', { class: 'card glass stack' },
      h('div', { class: 'field-wrap' }, h('p', { class: 'label' }, 'Accent colour'), accents),
      h('div', { class: 'field-wrap' },
        h('label', { class: 'label', for: 's-motion' }, 'Motion'),
        select('s-motion', settings.motion, [['system', 'Follow iPhone setting'], ['reduce', 'Reduced'], ['full', 'Full']],
          (motion) => state.updateSettings({ motion }))),
      h('div', { class: 'field-wrap' },
        h('label', { class: 'label', for: 's-zone' }, 'Timezone'),
        select('s-zone', settings.timezone, ordered.map((z) => [z, z.replaceAll('_', ' ')]),
          (timezone) => state.updateSettings({ timezone })),
        h('p', { class: 'hint' }, 'Decides when a new day starts, even while you travel.'))),
    dataCard(),
    h('p', { class: 'version muted' }, 'App version ', version));

  // The service worker's cache name holds the version, so this shows what is
  // really installed on the phone.
  globalThis.caches?.keys().then((keys) => {
    const installed = keys.filter((k) => k.startsWith('pulse-v')).sort().at(0);
    if (installed) version.textContent = installed.slice(7);
  }).catch(() => {});
}
