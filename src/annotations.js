import { t } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const clamp = (v, max) => Math.min(max, Math.max(0, v));
const font = (m) => "bold " + m.size + "px Segoe UI, sans-serif";
function path(m) {
  const { x, y, u, v, type } = m;
  const p = new Path2D();
  if (type === "rect") p.rect(x, y, u - x, v - y);
  else if (type === "circle")
    p.arc((x + u) / 2, (y + v) / 2, Math.abs(x - u) / 2, 0, 2 * Math.PI);
  else {
    p.moveTo(x, y);
    p.lineTo(u, v);
    if (type === "arrow") {
      const angle = Math.atan2(v - y, u - x);
      const length = Math.min(Math.hypot(v - y, u - x) * 0.55, m.size * 4);
      for (const a of [angle - 0.5, angle + 0.5]) {
        p.moveTo(u, v);
        p.lineTo(u - length * Math.cos(a), v - length * Math.sin(a));
      }
    }
  }
  return p;
}

export function paint(ctx, frame, marks = frame.marks) {
  ctx.putImageData(frame.data, 0, 0);
  if (!marks?.length) return;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.textBaseline = "top";
  for (const m of marks) {
    if (m.type === "text") {
      ctx.font = font(m);
      ctx.fillStyle = m.color;
      ctx.fillText(m.text, m.x, m.y);
    } else {
      ctx.strokeStyle = m.color;
      ctx.lineWidth = m.size;
      ctx.stroke(path(m));
    }
  }
}

// Reuse one scratch canvas, even when every frame has annotations.
const scratch = document
  .createElement("canvas")
  .getContext("2d", { willReadFrequently: true });
export function composite(frame) {
  if (!frame.marks?.length) return frame.data;
  const { width, height } = frame.data;
  if (scratch.canvas.width !== width || scratch.canvas.height !== height) {
    scratch.canvas.width = width;
    scratch.canvas.height = height;
  }
  paint(scratch, frame);
  return scratch.getImageData(0, 0, width, height);
}

function corners(m, ctx) {
  const { x, y, u, v, type } = m;
  if (type === "text") {
    ctx.font = font(m);
    return [
      [x, y],
      [x + ctx.measureText(m.text).width, y + m.size],
    ];
  }
  const points = [
    [x, y],
    [u, v],
  ];
  if (type === "rect" || type === "circle") points.push([x, v], [u, y]);
  return points;
}

export function annotations({ current, targets, commit, undo, canUndo, fit }) {
  const canvas = $("large"),
    ctx = canvas.getContext("2d");
  const tools = $("tools"),
    ink = $("ink"),
    weight = $("weight"),
    caption = $("captionText");
  let tool = "rect",
    frame,
    selected,
    drag,
    serial = 0,
    stroke = 3,
    fontSize = 20;
  const marks = () => frame.marks ?? [];
  const scale = () => canvas.width / canvas.getBoundingClientRect().width;
  function draw(list = marks(), focus = selected) {
    paint(ctx, frame, list);
    $("handles").replaceChildren();
    if (!focus) return;
    for (const [x, y] of corners(focus, ctx)) {
      const dot = document.createElement("i");
      dot.style.left = (100 * x) / canvas.width + "%";
      dot.style.top = (100 * y) / canvas.height + "%";
      $("handles").append(dot);
    }
  }
  function sync() {
    const text = (selected?.type ?? tool) === "text";
    for (const b of tools.querySelectorAll("[data-tool]"))
      b.setAttribute("aria-pressed", b.dataset.tool === tool);
    if (selected) ink.value = selected.color;
    weight.value = selected?.size ?? (text ? fontSize : stroke);
    $("weightLabel").textContent = text ? t("Fonte") : t("Espessura");
    caption.disabled = !text;
    caption.value = selected?.text ?? "";
    const n = targets(false).length;
    $("copySelected").querySelector("span").textContent = "(" + n + ")";
    $("copySelected").disabled = !selected || !n;
    $("copyAll").disabled = !selected || !targets(true).length;
    $("deleteMark").disabled = !selected;
    $("undoMark").disabled = !canUndo();
    canvas.style.cursor = tools.hidden
      ? ""
      : tool === "select"
        ? "default"
        : "crosshair";
    canvas.title = tools.hidden ? t("Clique para fechar") : "";
    draw();
  }
  function show() {
    if (frame !== current()) {
      frame = current();
      selected = drag = null;
    }
    sync();
  }
  function enable(on) {
    tools.hidden = !on;
    $("toggleTools").setAttribute("aria-pressed", on);
    selected = drag = null;
    tool = "rect";
    show();
    fit();
  }
  $("toggleTools").onclick = () => enable(tools.hidden);
  $("viewer").onclose = () => {
    frame = selected = drag = null;
  };
  for (const b of tools.querySelectorAll("[data-tool]"))
    b.onclick = () => {
      selected = null;
      tool = b.dataset.tool;
      sync();
    };
  function replace(m) {
    const list = marks().filter((item) => item !== selected);
    if (m)
      list.splice(selected ? marks().indexOf(selected) : list.length, 0, m);
    selected = m;
    tool = "select";
    commit([[frame, list]]);
    sync();
  }
  function copy(all) {
    if (!selected) return;
    const changes = [];
    for (const f of targets(all)) {
      const list = f.marks ?? [];
      const old = list.find((m) => m.id === selected.id);
      if (old === selected) continue;
      changes.push([
        f,
        old ? list.map((m) => (m === old ? selected : m)) : [...list, selected],
      ]);
    }
    if (changes.length) {
      commit(changes);
      sync();
    }
  }
  $("copySelected").onclick = () => copy(false);
  $("copyAll").onclick = () => copy(true);
  $("deleteMark").onclick = () => {
    if (selected) replace(null);
  };
  $("undoMark").onclick = () => {
    selected = drag = null;
    undo();
    show();
  };
  function style() {
    const size = Math.max(1, clamp(Math.round(+weight.value), 512));
    if ((selected?.type ?? tool) === "text") fontSize = size;
    else stroke = size;
    weight.value = size;
    if (selected) {
      const text = caption.value.trim() || selected.text;
      if (
        selected.color !== ink.value ||
        size !== selected.size ||
        text !== selected.text
      )
        replace({ ...selected, color: ink.value, size, text });
      else sync();
    }
  }
  ink.onchange = weight.onchange = caption.onchange = style;
  caption.oninput = () => {
    if (selected)
      draw(
        marks().map((m) =>
          m === selected ? { ...m, text: caption.value } : m,
        ),
        null,
      );
  };
  for (const field of [caption, weight])
    field.onkeydown = (e) => {
      if (e.key === "Enter") field.blur();
    };
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return [
      clamp(((e.clientX - r.left) * canvas.width) / r.width, canvas.width),
      clamp(((e.clientY - r.top) * canvas.height) / r.height, canvas.height),
    ];
  }
  function hit(m, x, y) {
    if (m.type === "text") {
      const [, [u, v]] = corners(m, ctx);
      return x >= m.x && x <= u && y >= m.y && y <= v;
    }
    ctx.lineWidth = m.size + 10 * scale();
    const p = path(m);
    return (
      ctx.isPointInStroke(p, x, y) ||
      (["rect", "circle"].includes(m.type) && ctx.isPointInPath(p, x, y))
    );
  }
  function handle(x, y) {
    if (!selected) return -1;
    const points = corners(selected, ctx);
    return points.findIndex(
      ([a, b], i) =>
        (selected.type !== "text" || i === 1) &&
        Math.hypot(x - a, y - b) <= 9 * scale(),
    );
  }
  canvas.onpointerdown = (e) => {
    if (tools.hidden || e.button !== 0 || drag) return;
    e.preventDefault();
    document.activeElement.blur();
    const [x, y] = point(e);
    const base = {
      type: tool,
      x,
      y,
      color: ink.value,
      size: stroke,
      id: ++serial,
    };
    if (tool === "text") {
      replace({
        ...base,
        text: caption.value.trim() || t("Texto"),
        size: fontSize,
      });
      caption.select();
      return;
    }
    let source = base,
      mode = "new";
    if (tool === "select") {
      const i = handle(x, y);
      if (i >= 0) {
        mode = "resize";
        const [a, b] = corners(selected, ctx)[i ^ 1];
        source = { ...selected, x: a, y: b };
        // Keep arrow direction when dragging the tail.
        if (i === 0 && selected.type === "arrow") mode = "tail";
      } else {
        selected = marks().findLast((m) => hit(m, x, y));
        sync();
        if (!selected) return;
        mode = "move";
        source = selected;
      }
    }
    canvas.setPointerCapture(e.pointerId);
    drag = { source, mode, x, y, pointer: e.pointerId };
  };
  function transform(x, y) {
    const { source: m, mode } = drag;
    if (mode === "move") {
      const pts = corners(m, ctx);
      const xs = pts.map((p) => p[0]),
        ys = pts.map((p) => p[1]);
      const dx = Math.max(
        -Math.min(...xs),
        Math.min(x - drag.x, Math.max(0, canvas.width - Math.max(...xs))),
      );
      const dy = Math.max(
        -Math.min(...ys),
        Math.min(y - drag.y, Math.max(0, canvas.height - Math.max(...ys))),
      );
      if (m.type === "text") return { ...m, x: m.x + dx, y: m.y + dy };
      return { ...m, x: m.x + dx, y: m.y + dy, u: m.u + dx, v: m.v + dy };
    }
    if (m.type === "text")
      return { ...m, size: Math.max(1, clamp(Math.round(y - m.y), 512)) };
    if (mode === "tail") return { ...m, x, y, u: m.x, v: m.y };
    if (m.type === "circle") {
      const side = Math.min(Math.abs(x - m.x), Math.abs(y - m.y));
      x = m.x + Math.sign(x - m.x) * side;
      y = m.y + Math.sign(y - m.y) * side;
    }
    return { ...m, u: x, v: y };
  }
  canvas.onpointermove = (e) => {
    if (tools.hidden) return;
    const [x, y] = point(e);
    if (!drag) {
      if (tool === "select")
        canvas.style.cursor =
          handle(x, y) >= 0
            ? "crosshair"
            : marks().some((m) => hit(m, x, y))
              ? "move"
              : "default";
      return;
    }
    if (e.pointerId !== drag.pointer) return;
    const next = transform(x, y);
    draw(
      selected
        ? marks().map((m) => (m === selected ? next : m))
        : [...marks(), next],
      next,
    );
  };
  canvas.onpointerup = (e) => {
    if (e.pointerId !== drag?.pointer) return;
    const [x, y] = point(e);
    const m = transform(x, y);
    const moved = Math.hypot(x - drag.x, y - drag.y) > scale();
    drag = null;
    if (
      !moved ||
      (m.type !== "text" &&
        ((m.x === m.u && m.y === m.v) ||
          (["circle", "rect"].includes(m.type) &&
            (m.x === m.u || m.y === m.v))))
    )
      return sync();
    replace(m);
  };
  canvas.onlostpointercapture = () => {
    if (drag) {
      drag = null;
      sync();
    }
  };
  canvas.onclick = () => {
    if (tools.hidden) $("viewer").close();
  };
  return {
    show,
    enable,
    key(e) {
      if (tools.hidden) return false;
      if (e.key === "Escape" && drag) {
        drag = null;
        sync();
        e.preventDefault();
        return true;
      }
      if (e.target.matches("input")) return true;
      if (drag) return true;
      if (e.key === "Delete") $("deleteMark").click();
      if (e.ctrlKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        $("undoMark").click();
      }
      return false;
    },
  };
}
