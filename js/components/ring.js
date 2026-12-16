// The glowing progress ring. createRing() returns an element plus set(),
// which animates to a new value.
import { h } from './dom.js';

export function createRing({ size = 60, stroke = 4, content = null }) {
  const radius = (size - stroke * 3) / 2;
  const length = 2 * Math.PI * radius;
  const arc = (cls, width) => h('circle', {
    class: cls, cx: size / 2, cy: size / 2, r: radius, 'stroke-width': width,
    'stroke-dasharray': length, 'stroke-dashoffset': length,
  });
  // The glow is a wider, faint copy of the line. It is much lighter work for
  // the phone than a blur filter, so it animates smoothly.
  const glow = arc('ring-glow', stroke * 2.6);
  const line = arc('ring-line', stroke);
  const el = h('span', { class: 'ring', style: `width:${size}px;height:${size}px` },
    h('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, 'aria-hidden': 'true' },
      h('circle', { class: 'ring-track', cx: size / 2, cy: size / 2, r: radius, 'stroke-width': stroke / 2 }),
      glow, line),
    h('span', { class: 'ring-content' }, content));

  return {
    el,
    set(progress) {
      const offset = length * (1 - Math.max(0, Math.min(1, progress)));
      for (const c of [glow, line]) {
        c.style.strokeDashoffset = offset;
        // Rounded line ends would leave a dot at zero, so hide it.
        c.style.opacity = progress > 0 ? '' : 0;
      }
      el.classList.toggle('is-complete', progress >= 1);
    },
    pulse() {
      const ripple = h('span', { class: 'ring-ripple' });
      el.append(ripple);
      setTimeout(() => ripple.remove(), 700);
    },
  };
}
