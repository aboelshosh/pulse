// Built-in line icons, drawn on a 24 x 24 grid. Each value is an SVG path.
import { h } from './dom.js';

export const GLYPHS = {
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 12h.01',
  star: 'M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z',
  bolt: 'M13 2L4 14h7l-1 8 10-13h-7z',
  flame: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2.5-5 .5 2 1.5 2.5 2 2.5 1-2 .5-5 1.5-8.5z',
  heart: 'M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z',
  helmet: 'M3 17h18M5 17v-3a7 7 0 0 1 14 0v3M10 7V5h4v2M10 7v5M14 7v5',
  tools: 'M14 7l3-3a4 4 0 0 1 3 5l-3 1-9 9-3-3 9-9zM4 4l5 5',
  book: 'M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14',
  pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  dumbbell: 'M7 12h10M7 6v12M17 6v12M4 9v6M20 9v6',
  run: 'M14 5a1.5 1.5 0 1 0 0-.01M4 13l3-4 5-1 2 4 4 1M12 8l-2 6 4 3v4M10 14l-2 4H4',
  bike: 'M6 13a4 4 0 1 0 0 8 4 4 0 0 0 0-8M18 13a4 4 0 1 0 0 8 4 4 0 0 0 0-8M6 17l4-8h6l2 8M10 9l4 8M8 6h3M16 9l-1-4h3',
  mountain: 'M2 20l7-13 4 7 2-3 7 9zM7 11l2 1.5 2-1.5',
  water: 'M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12zM9 15a3 3 0 0 0 3 3',
  fork: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 2-4 6-3 10h3',
  apple: 'M12 8c-2-2-7-1-7 5 0 4 3 8 5 8 1 0 1-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8 0-6-5-7-7-5zM12 8c0-2 1-4 3-5',
  cup: 'M5 8h11v7a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2.5 2.5 0 0 1 0 5h-2M8 3v2M12 3v2',
  pill: 'M4.5 12.5l8-8a5 5 0 0 1 7 7l-8 8a5 5 0 0 1-7-7zM8.5 8.5l7 7',
  candle: 'M9 11h6v10H9zM12 11V9M12 9c-2-1.5-1.5-3.5 0-6 1.5 2.5 2 4.5 0 6zM6 21h12',
  leaf: 'M5 19C3 9 10 4 20 4c1 10-5 17-13 15M5 21c1-6 5-10 10-12',
  moon: 'M20 14A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',
  bed: 'M3 5v14M3 16h18v3M21 16v-3a4 4 0 0 0-4-4h-6v7M7 10.5a1.5 1.5 0 1 0 0 .01',
  music: 'M9 18V5l11-2v13M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6M17 13a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  people: 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6M3 20c0-4 2-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M17 14c3 .5 4 2.5 4 6',
  phone: 'M7 2h10v20H7zM11 19h2',
  wallet: 'M3 7h17v13H3zM3 7l13-4v4M16 13h4',
  home: 'M3 11l9-8 9 8M6 9v12h12V9M10 21v-6h4v6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
};

// Icons used by the app's own buttons.
const UI = {
  ...GLYPHS,
  check: 'M5 12.5l4.5 4.5L19 7.5',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8 9h8M8 13h4',
  grip: 'M5 9h14M5 15h14',
  erase: 'M9 6h12v12H9l-6-6zM13 10l4 4M17 10l-4 4',
  share: 'M12 15V3M7.5 7.5L12 3l4.5 4.5M6 11H4v10h16V11h-2',
  today: GLYPHS.target,
  overview: 'M4 20V11M10 20V4M16 20v-7M21 20H2',
  habits: 'M4 6h.01M4 12h.01M4 18h.01M9 6h12M9 12h12M9 18h12',
  settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M8 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
};

export const glyph = (name, size = 24) => h('svg', {
  viewBox: '0 0 24 24', width: size, height: size, class: 'glyph', 'aria-hidden': 'true',
}, h('path', { d: UI[name] ?? UI.pulse }));

/** A habit's icon is stored as 'glyph:book' or as an emoji character. */
export function habitIcon(icon, size = 24) {
  if (icon.startsWith('glyph:')) return glyph(icon.slice(6), size);
  return h('span', { class: 'emoji', style: `font-size:${size}px`, 'aria-hidden': 'true' }, icon);
}
