const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// Both pickers work in source pixels, independent of preview size or Windows DPI.
export function cropEditor(surface, box, width, height, changed) {
  let rect, drag;
  box.classList.add("selection-box");
  box.replaceChildren();
  for (const edge of ["n", "s", "e", "w", "ne", "nw", "se", "sw"]) {
    const handle = document.createElement("span");
    handle.dataset.edge = edge;
    handle.style.cursor = edge + "-resize";
    box.append(handle);
  }
  function set(next) {
    rect = next;
    box.hidden = !rect;
    if (rect) {
      const { x, y, w, h } = rect;
      Object.assign(box.style, {
        left: (x / width) * 100 + "%",
        top: (y / height) * 100 + "%",
        width: (w / width) * 100 + "%",
        height: (h / height) * 100 + "%",
      });
      box.classList.toggle("full", w === width && h === height);
    }
    changed(rect, !!drag);
  }
  function point(event) {
    const bounds = surface.getBoundingClientRect();
    return {
      x: Math.round(((event.clientX - bounds.left) * width) / bounds.width),
      y: Math.round(((event.clientY - bounds.top) * height) / bounds.height),
    };
  }
  surface.onpointerdown = (event) => {
    if (event.button || !event.isPrimary || drag) return;
    const edge = event.target.dataset.edge;
    const move = event.target === box && !box.classList.contains("full");
    drag = {
      id: event.pointerId,
      start: point(event),
      original: rect,
      edge,
      move,
    };
    surface.setPointerCapture(drag.id);
    surface.style.cursor = edge
      ? edge + "-resize"
      : move
        ? "move"
        : "crosshair";
  };
  function update(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const { start, original, edge, move } = drag;
    const p = point(event);
    const dx = p.x - start.x,
      dy = p.y - start.y;
    if (move) {
      const { x, y, w, h } = original;
      set({
        x: clamp(x + dx, 0, width - w),
        y: clamp(y + dy, 0, height - h),
        w,
        h,
      });
    } else if (edge) {
      const { x, y, w, h } = original;
      const left = edge.includes("w") ? clamp(x + dx, 0, x + w - 1) : x;
      const right = edge.includes("e")
        ? clamp(x + w + dx, x + 1, width)
        : x + w;
      const top = edge.includes("n") ? clamp(y + dy, 0, y + h - 1) : y;
      const bottom = edge.includes("s")
        ? clamp(y + h + dy, y + 1, height)
        : y + h;
      set({ x: left, y: top, w: right - left, h: bottom - top });
    } else {
      const x = clamp(p.x, 0, width),
        y = clamp(p.y, 0, height);
      if (x !== start.x && y !== start.y)
        set({
          x: Math.min(x, start.x),
          y: Math.min(y, start.y),
          w: Math.abs(x - start.x),
          h: Math.abs(y - start.y),
        });
    }
  }
  surface.onpointermove = update;
  surface.onpointerup = (event) => {
    if (drag?.id !== event.pointerId) return;
    update(event);
    drag = null;
    surface.style.cursor = "";
    set(rect);
  };
  surface.onlostpointercapture = (event) => {
    if (drag?.id !== event.pointerId) return;
    const before = drag.original;
    drag = null;
    surface.style.cursor = "";
    set(before);
  };
  return { set, current: () => rect };
}
