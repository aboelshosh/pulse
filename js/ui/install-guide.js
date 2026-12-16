// Shown instead of the app when Pulse is opened in a normal browser tab.
import { h } from '../components/dom.js';
import { glyph } from '../components/glyphs.js';

const STEP_MS = 3400;
const STEPS = [
  ['Tap the ••• button next to the address bar, then Share'],
  ['Scroll down and tap Add to Home Screen', 'If it’s missing: Edit Actions at the bottom, then add it'],
  ['Keep “Open as Web App” switched on'],
  ['Tap Add, then open Pulse from your Home Screen'],
];

const line = (width) => h('i', { class: 'g-line', style: `width:${width}%` });

// Four small drawings of the iPhone screen, one per step.
const SCENES = [
  () => [
    h('div', { class: 'g-page' }, line(60), line(90), line(80), line(45)),
    h('div', { class: 'g-menu g-pop' }, h('span', { class: 'g-hit' }, glyph('share', 13), 'Share'), line(70), line(55)),
    h('div', { class: 'g-bar' }, h('span', { class: 'g-address' }), h('span', { class: 'g-dots g-tap' }, '•••')),
  ],
  () => [
    h('div', { class: 'g-page' }, line(60), line(90)),
    h('div', { class: 'g-sheet' }, h('div', { class: 'g-scroll' }, line(75), line(60), line(82),
      h('span', { class: 'g-hit g-tap' }, glyph('plus', 13), 'Add to Home Screen'), line(50))),
  ],
  () => [
    h('div', { class: 'g-form' },
      h('div', { class: 'g-form-head' }, h('span', {}, 'Cancel'), h('span', {}, 'Add')),
      h('div', { class: 'g-app' }, h('img', { src: 'icons/icon-192.png', alt: '' }), h('span', {}, 'Pulse')),
      h('div', { class: 'g-toggle g-hit' }, h('span', {}, 'Open as Web App'), h('span', { class: 'g-switch' }))),
  ],
  () => [
    h('div', { class: 'g-home' }, Array.from({ length: 12 }, (_, i) => (i === 6
      ? h('img', { class: 'g-tap', src: 'icons/icon-192.png', alt: '' })
      : h('i', {})))),
  ],
];

export function showInstallGuide(app, onContinue) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scenes = SCENES.map((scene) => h('div', { class: 'g-scene' }, scene()));
  const buttons = STEPS.map(([text, extra], i) => h('button', { class: 'g-step', type: 'button', onclick: () => { show(i); restart(); } },
    h('b', { class: 'num' }, String(i + 1)), h('span', {}, text, extra && h('small', {}, extra))));
  let current = 0;
  let timer = null;

  const show = (i) => {
    current = i;
    scenes.forEach((s, n) => s.classList.toggle('is-on', n === i));
    buttons.forEach((b, n) => {
      if (n === i) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
  };
  const restart = () => {
    clearInterval(timer);
    if (!still) timer = setInterval(() => show((current + 1) % STEPS.length), STEP_MS);
  };

  const root = h('main', { class: 'guide scroll' },
    h('header', {}, h('p', { class: 'label' }, 'Pulse'), h('h1', {}, 'Add Pulse to your Home Screen')),
    h('div', { class: 'g-phone', 'aria-hidden': 'true' }, scenes),
    h('ol', { class: 'g-steps' }, buttons.map((b) => h('li', {}, b))),
    h('p', { class: 'g-note' }, 'Data saved in Safari and in the Home Screen app are separate. Always use the Home Screen icon.'),
    h('button', {
      class: 'g-continue', type: 'button', onclick: () => { clearInterval(timer); root.remove(); onContinue(); },
    }, 'Continue in browser anyway'));
  document.documentElement.dataset.motion = still ? 'reduce' : 'full';
  show(0);
  restart();
  app.append(root);
}
