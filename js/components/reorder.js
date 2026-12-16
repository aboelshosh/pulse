// Drag-to-reorder for a vertical list. Each row needs data-id and a
// .drag-handle. Dragging works only from the handle, so the list still scrolls.
export function makeSortable(list, scroller, onDrop) {
  const rows = () => [...list.children];
  const ids = () => rows().map((r) => r.dataset.id);

  list.addEventListener('pointerdown', (down) => {
    const handle = down.target.closest('.drag-handle');
    if (!handle || down.button) return;
    down.preventDefault();
    handle.setPointerCapture(down.pointerId);

    const all = rows();
    const row = handle.closest('[data-id]');
    const from = all.indexOf(row);
    const step = all.length > 1 ? all[1].offsetTop - all[0].offsetTop : row.offsetHeight;
    const startScroll = scroller.scrollTop;
    let pointerY = down.clientY;
    let to = from;
    let frame = 0;
    row.classList.add('is-dragging');

    const tick = () => {
      // Near the top or bottom edge, scroll so long lists can be reordered.
      const box = scroller.getBoundingClientRect();
      if (pointerY < box.top + 90) scroller.scrollTop -= 6;
      if (pointerY > box.bottom - 130) scroller.scrollTop += 6;
      const moved = pointerY - down.clientY + scroller.scrollTop - startScroll;
      const offset = Math.max(-from * step, Math.min((all.length - 1 - from) * step, moved));
      to = from + Math.round(offset / step);
      row.style.transform = `translateY(${offset}px)`;
      all.forEach((other, i) => {
        if (other === row) return;
        const shift = i > from && i <= to ? -step : i < from && i >= to ? step : 0;
        other.style.transform = shift ? `translateY(${shift}px)` : '';
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const move = (e) => { pointerY = e.clientY; };
    const end = (e) => {
      cancelAnimationFrame(frame);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      row.classList.remove('is-dragging');
      all.forEach((r) => { r.style.transform = ''; });
      if (e.type === 'pointercancel' || to === from) return;
      const order = ids();
      order.splice(to, 0, order.splice(from, 1)[0]);
      onDrop(order);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  });

  // Keyboard alternative: focus a handle and press the up or down arrow.
  list.addEventListener('keydown', (e) => {
    const handle = e.target.closest('.drag-handle');
    const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!handle || !by) return;
    e.preventDefault();
    const order = ids();
    const id = handle.closest('[data-id]').dataset.id;
    const from = order.indexOf(id);
    const to = from + by;
    if (to < 0 || to >= order.length) return;
    order.splice(to, 0, order.splice(from, 1)[0]);
    onDrop(order, id);
  });
}
