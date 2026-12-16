// Tap versus long press on the same button.
const HOLD_MS = 420;
const MOVE_LIMIT = 10; // px of finger drift before it counts as a scroll

export function onPress(el, { tap, hold }) {
  let timer = null;
  let start = null;
  let held = false;
  const cancel = () => { clearTimeout(timer); el.classList.remove('is-pressed'); };

  el.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    held = false;
    start = { x: e.clientX, y: e.clientY };
    el.classList.add('is-pressed');
    clearTimeout(timer);
    if (hold) timer = setTimeout(() => { held = true; cancel(); hold(); }, HOLD_MS);
  });
  el.addEventListener('pointermove', (e) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_LIMIT) cancel();
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(type, cancel);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  // 'click' also fires for keyboards and VoiceOver, so the tap action lives here.
  el.addEventListener('click', () => {
    if (held) { held = false; return; }
    tap();
  });
}
