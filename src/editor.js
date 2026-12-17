import { prepareExport } from "./export.js";
import { annotations, paint } from "./annotations.js";
import { t, locale, initializeLanguage } from "./i18n.js";
import sample from "./sailboat.gif";
import { record } from "./record.js";
let filename = "",
  example = false;
const $ = (id) => document.getElementById(id);
let frames = [],
  shown = [],
  distinct = [],
  selected = new Set(),
  history = [],
  position = 0,
  filtered = false;
let timer,
  anchor,
  repeat,
  busy = false,
  dirty = false,
  notice,
  active,
  saved;
const ctx = $("screen").getContext("2d");
const viewer = $("viewer"),
  large = $("large"),
  viewport = $("viewport");
let zoom = 1,
  autoFit = true;
function resizeZoom(value) {
  autoFit = value === undefined;
  const width = viewport.clientWidth,
    height = viewport.clientHeight;
  const fit = Math.min(width / large.width, height / large.height);
  zoom = autoFit
    ? fit
    : Math.min(Math.max(32, fit * 4), Math.max(Math.min(fit, 0.05), value));
  large.style.width = large.width * zoom + "px";
  large.style.height = large.height * zoom + "px";
  large.style.imageRendering = zoom > 2 ? "pixelated" : "auto";
  $("zoomLabel").value = Math.round(zoom * 100) + "%";
  viewport.scrollLeft = (viewport.scrollWidth - width) / 2;
  viewport.scrollTop = (viewport.scrollHeight - height) / 2;
}
const drawing = annotations({
  current: () => shown[position],
  targets: (all) =>
    (all ? frames : [...selected]).filter((f) => f !== shown[position]),
  canUndo: () => history.length > 0,
  undo: () => $("undo").click(),
  fit: () => {
    if (autoFit) resizeZoom();
  },
  commit(changes) {
    checkpoint(changes.map(([f]) => [f, f.marks]));
    for (const [f, marks] of changes) {
      f.marks = marks;
      updateThumbnail(f);
    }
    paint(ctx, shown[position]);
    selection();
    refreshExport();
  },
});
function drawZoom() {
  const f = shown[position];
  drawing.show();
  $("frameId").value = t("Quadro ") + f.id;
}
function enlarge(edit = false) {
  if (!shown.length || busy || viewer.open) return;
  pause();
  large.width = ctx.canvas.width;
  large.height = ctx.canvas.height;
  viewer.showModal();
  drawing.enable(edit);
  $("frameId").value = t("Quadro ") + shown[position].id;
  resizeZoom();
}
$("screen").onclick = () => enlarge();
$("annotate").onclick = () => enlarge(true);
$("screen").onkeydown = (e) => {
  if (e.key === "Enter") enlarge();
};
$("closeZoom").onclick = () => viewer.close();
$("back").onclick = () => jump(position - 1);
$("forward").onclick = () => jump(position + 1);
$("plus").onclick = () => resizeZoom(zoom * 1.25);
$("minus").onclick = () => resizeZoom(zoom / 1.25);
$("fit").onclick = () => resizeZoom();
$("actual").onclick = () => resizeZoom(1);
window.onresize = () => {
  if (viewer.open && autoFit) resizeZoom();
};
function message(s, sticky = false) {
  clearTimeout(notice);
  $("status").textContent = s;
  if (!sticky) notice = setTimeout(() => message("", true), 4500);
}
function lock(on) {
  busy = on;
  $("language").disabled = on;
  document.querySelector("main").inert = on;
  $("open").disabled = on;
  $("record").disabled = on;
  $("copy").disabled = $("save").disabled = on || !shown.length;
}
function pause() {
  clearTimeout(timer);
  timer = null;
  $("play").title = t("Reproduzir (espaço)");
  $("play").innerHTML =
    '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6 4v16l13-8Z"/></svg>';
}
function display(index, scroll = true) {
  position = (index + shown.length) % shown.length;
  const f = shown[position];
  if (!f) return;
  paint(ctx, f);
  if (viewer.open) drawZoom();
  $("seek").value = position;
  $("counter").value = position + 1 + " / " + shown.length;
  active?.classList.remove("active");
  active = f.tile;
  active.classList.add("active");
  const strip = $("strip");
  if (scroll) {
    const top =
      active.getBoundingClientRect().top - strip.getBoundingClientRect().top;
    if (top < 0 || top + active.offsetHeight > strip.clientHeight)
      strip.scrollTop += top - 5;
  }
}
function toggle() {
  if (timer) return pause();
  if (shown.length < 2) return;
  $("play").title = t("Pausar (espaço)");
  $("play").innerHTML =
    '<svg viewBox="0 0 24 24"><path stroke-width="5" d="M7 4v16M17 4v16"/></svg>';
  function tick() {
    const ms = shown[position].delay;
    timer = setTimeout(
      () => {
        display(position + 1);
        tick();
      },
      (ms < 20 ? 100 : ms) / Number($("speed").value),
    );
  }
  tick();
}
function jump(i) {
  pause();
  display(i);
}
function selection() {
  window.fotograma?.dirty(dirty);
  for (const f of frames) {
    f.check.checked = selected.has(f);
    f.tile.classList.toggle("chosen", f.check.checked);
  }
  $("count").textContent = selected.size
    ? selected.size + t(" de ") + frames.length + t(" selecionados")
    : shown.length + t(" de ") + frames.length;
  $("clear").disabled = !selected.size;
  $("remove").disabled = !selected.size || selected.size === frames.length;
  $("remove").title =
    selected.size === frames.length
      ? t("Mantenha pelo menos um quadro")
      : t("Excluir selecionados (Delete)");
  $("undo").disabled = !history.length;
  $("copy").disabled = $("save").disabled = busy || !shown.length;
}
function checkpoint(annotations) {
  pause();
  history.push({
    annotations,
    frames,
    id: shown[position].id,
    delays: frames.map((f) => f.delay),
  });
  dirty = true;
}
function updateTimes() {
  speedTitle();
  const first = frames[0].delay;
  $("general").value = frames.every((f) => f.delay === first) ? first : "";
  $("restoreTime").disabled = frames.every((f) => f.delay === f.original);
  for (const f of frames) {
    f.field.value = f.delay;
    f.field.classList.toggle("changed", f.delay !== f.original);
  }
  const seconds = shown.reduce((sum, f) => sum + f.delay, 0) / 1000;
  $("info").textContent =
    ctx.canvas.width +
    " × " +
    ctx.canvas.height +
    " px · " +
    shown.length +
    t(" quadros · ") +
    seconds.toLocaleString(locale()) +
    " s";
  $("save").lastChild.textContent = filtered
    ? t("Salvar GIF · ") + shown.length + t(" diferentes")
    : t("Salvar GIF · ") + shown.length;
  $("save").title =
    t("Salvar ") + shown.length + t(" quadro(s) com as durações indicadas");
}
function applyTimes(value, target = null) {
  if (value === "") {
    updateTimes();
    message(t("Informe uma duração em milissegundos."));
    return;
  }
  const delay = Math.min(
    655350,
    Math.max(20, Math.round(Number(value) / 10) * 10),
  );
  if (value !== null && delay !== Number(value))
    message(
      t("Ajustado para ") +
        delay +
        t(" ms. Use múltiplos de 10 entre 20 e 655.350 ms."),
    );
  const next = (f) => (value === null ? f.original : delay);
  const items = target ? [target] : frames;
  if (items.some((f) => f.delay !== next(f))) {
    checkpoint();
    for (const f of items) f.delay = next(f);
    selection();
    refreshExport();
  }
  updateTimes();
}
$("applyTime").onclick = () => applyTimes($("general").value);
$("general").onkeydown = (e) => {
  if (e.key === "Enter") $("applyTime").click();
};
$("restoreTime").onclick = () => applyTimes(null);
function speedTitle() {
  $("speed").title = t(
    "Velocidade apenas da prévia. Para salvar, edite a duração dos quadros.",
  );
}
function localizeFrame(f) {
  f.check.ariaLabel = t("Selecionar quadro ") + f.id;
  f.field.ariaLabel = t("Duração do quadro ") + f.id + t(" em milissegundos");
  f.field.title = t("Duração original de ") + f.original + " ms";
}
function updateThumbnail(f) {
  paint(ctx, f);
  const preview = f.thumb.getContext("2d");
  preview.clearRect(0, 0, f.thumb.width, f.thumb.height);
  preview.drawImage($("screen"), 0, 0, f.thumb.width, f.thumb.height);
}
function thumbnail(f) {
  const tile = (f.tile = document.createElement("div"));
  tile.className = "tile";
  const thumb = (f.thumb = document.createElement("canvas"));
  thumb.width = Math.max(
    1,
    Math.round(280 * Math.min(1, f.data.width / f.data.height)),
  );
  thumb.height = Math.max(
    1,
    Math.round(280 * Math.min(1, f.data.height / f.data.width)),
  );
  updateThumbnail(f);
  const check = (f.check = document.createElement("input"));
  check.type = "checkbox";
  const caption = document.createElement("div");
  tile.append(thumb, check, caption);
  f.caption = caption;
  const label = document.createElement("label");
  const field = (f.field = document.createElement("input"));
  field.type = "number";
  field.min = 20;
  field.max = 655350;
  field.step = 10;
  field.className = "duration";
  localizeFrame(f);
  label.append(field, "ms");
  tile.append(label);
  label.onclick = (e) => e.stopPropagation();
  field.onfocus = () => {
    pause();
    display(shown.indexOf(f), false);
  };
  field.onchange = () => applyTimes(field.value, f);
  field.onkeydown = (e) => {
    if (e.key === "Enter") field.blur();
  };
  tile.onclick = (e) => {
    pause();
    if (e.shiftKey && anchor && shown.includes(anchor)) {
      const a = shown.indexOf(anchor),
        b = shown.indexOf(f);
      shown
        .slice(Math.min(a, b), Math.max(a, b) + 1)
        .forEach((item) => selected.add(item));
    } else {
      if (e.target === check || e.ctrlKey || e.metaKey)
        selected.has(f) ? selected.delete(f) : selected.add(f);
      anchor = f;
    }
    display(shown.indexOf(f), false);
    selection();
    if (e.target === thumb && !e.ctrlKey && !e.metaKey && !e.shiftKey)
      enlarge();
  };
}
function compare() {
  const min = Number($("range").value);
  distinct = [];
  for (const f of frames) {
    const ref = distinct.at(-1);
    let changed = 0;
    if (ref) {
      const a = f.pixels,
        b = ref.pixels;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) changed++;
    }
    f.keep = !ref || changed * 100 >= min * f.pixels.length;
    if (f.keep) distinct.push(f);
    const percent = ref
      ? ((changed * 100) / f.pixels.length).toLocaleString(locale(), {
          maximumFractionDigits: 2,
        }) + "%"
      : t("Base");
    f.caption.innerHTML = "#" + f.id + "<span>" + percent + "</span>";
    f.tile.title = ref
      ? t("Comparado ao quadro ") + ref.id
      : t("Quadro de referência");
  }
}
function render(id = shown[position]?.id || 1) {
  pause();
  shown = filtered ? distinct : frames;
  $("all").setAttribute("aria-pressed", !filtered);
  $("diff").setAttribute("aria-pressed", filtered);
  const fragment = document.createDocumentFragment();
  for (const f of shown) fragment.append(f.tile);
  $("strip").replaceChildren(fragment);
  $("seek").max = shown.length - 1;
  $("play").disabled =
    $("prev").disabled =
    $("next").disabled =
      shown.length < 2;
  $("result").value =
    distinct.length +
    t(" diferentes · ") +
    (frames.length - distinct.length) +
    t(" semelhantes");
  $("similar").disabled = distinct.length === frames.length;
  updateTimes();
  refreshExport();
  selection();
  display(shown.findLastIndex((f) => f.id <= id));
}
function mode(value) {
  filtered = value;
  selected.clear();
  anchor = null;
  render();
}
function adjust(value) {
  if (!frames.length) return;
  pause();
  $("range").value = value;
  if (filtered) selected.clear();
  compare();
  render();
}
$("range").oninput = (e) => {
  $("limit").value = e.target.value;
  adjust(e.target.value);
};
$("limit").onchange = (e) => {
  adjust(e.target.value || 4);
  e.target.value = $("range").value;
};
$("all").onclick = () => filtered && mode(false);
$("diff").onclick = () => !filtered && mode(true);
$("similar").onclick = () => {
  mode(false);
  selected = new Set(frames.filter((f) => !f.keep));
  selection();
  display(frames.indexOf([...selected][0]));
};
$("clear").onclick = () => {
  selected.clear();
  anchor = null;
  selection();
};
$("remove").onclick = () => {
  if (!selected.size || selected.size === frames.length) return;
  checkpoint();
  frames = frames.filter((f) => !selected.has(f));
  selected.clear();
  anchor = null;
  compare();
  render();
};
$("undo").onclick = () => {
  const last = history.pop();
  if (!last) return;
  frames = last.frames;
  frames.forEach((f, i) => (f.delay = last.delays[i]));
  dirty = history.at(-1) !== saved;
  if (last.annotations) {
    for (const [f, marks] of last.annotations) {
      f.marks = marks;
      updateThumbnail(f);
    }
    selection();
    refreshExport();
    display(shown.findLastIndex((f) => f.id <= last.id));
    return;
  }
  selected.clear();
  anchor = null;
  compare();
  render(last.id);
};
$("play").onclick = toggle;
$("prev").onclick = () => jump(position - 1);
$("next").onclick = () => jump(position + 1);
$("seek").oninput = (e) => jump(+e.target.value);
document.onkeydown = (e) => {
  if (viewer.open) {
    if (drawing.key(e)) return;
    if (e.key === "ArrowLeft") jump(position - 1);
    if (e.key === "ArrowRight") jump(position + 1);
    return;
  }
  if (busy || !frames.length || e.target.matches("input,select")) return;
  if (
    (e.ctrlKey || e.metaKey) &&
    !e.altKey &&
    !e.shiftKey &&
    e.key.toLowerCase() === "c" &&
    window.getSelection().isCollapsed
  ) {
    e.preventDefault();
    if (!e.repeat) $("copy").click();
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    if (!e.repeat) toggle();
  }
  if (e.key === "ArrowLeft") jump(position - 1);
  if (e.key === "ArrowRight") jump(position + 1);
  if (e.key === "Delete") $("remove").click();
  if (e.ctrlKey && e.key.toLowerCase() === "z") $("undo").click();
};

// Read raw delays because browsers normalize very short frame durations.
function metadata(bytes) {
  let p = 13,
    delay = 0,
    loops = -1;
  const delays = [];
  function skipPalette(flags) {
    if (flags & 128) p += 6 << (flags & 7);
  }
  function blocks() {
    while (bytes[p]) p += bytes[p] + 1;
    p++;
  }
  skipPalette(bytes[10]);
  while (p < bytes.length) {
    const tag = bytes[p++];
    if (tag === 59) break;
    if (tag === 33) {
      const kind = bytes[p++];
      if (kind === 249) delay = 10 * (bytes[p + 2] + 256 * bytes[p + 3]);
      if (
        kind === 255 &&
        ["NETSCAPE2.0", "ANIMEXTS1.0"].includes(
          String.fromCharCode(...bytes.slice(p + 1, p + 12)),
        )
      )
        loops = bytes[p + 14] + 256 * bytes[p + 15];
      blocks();
    } else if (tag === 44) {
      delays.push(delay);
      delay = 0;
      skipPalette(bytes[p + 8]);
      p += 10;
      blocks();
    } else if (tag !== 0) break;
  }
  return { delays, loops };
}
let paletteLimit = 256;
let prepared;
function refreshExport() {
  if (prepared?.matches(shown)) {
    prepared.display();
    return;
  }
  prepared?.cancel();
  prepared = prepareExport(shown, repeat, paletteLimit);
}
function openFrames(list, name, loops, demo, unsaved, colors = 256) {
  paletteLimit = colors;
  ctx.canvas.width = list[0].data.width;
  ctx.canvas.height = list[0].data.height;
  frames = list;
  saved = unsaved ? null : undefined;
  repeat = loops;
  dirty = unsaved;
  history = [];
  selected.clear();
  anchor = null;
  filtered = false;
  filename = name;
  example = demo;
  updateName();
  $("screen").style.imageRendering = demo ? "pixelated" : "auto";
  $("range").value = $("limit").value = 4;
  frames.forEach(thumbnail);
  compare();
  render(1);
  message("", true);
}
$("record").onclick = async () => {
  if (
    busy ||
    (dirty && !confirm(t("Substituir as alterações não salvas pela gravação?")))
  )
    return;
  pause();
  lock(true);
  // Free the previous export buffer and CPU while capturing new frames.
  prepared?.cancel();
  prepared = null;
  try {
    const capture = await record();
    if (capture)
      openFrames(
        capture.frames,
        t("Gravação.gif"),
        0,
        false,
        true,
        capture.colors,
      );
  } catch (error) {
    message(error.message);
  } finally {
    if (!prepared && shown.length) refreshExport();
    lock(false);
  }
};
async function loadFile(file, demo = false) {
  if (
    !file ||
    busy ||
    (dirty &&
      !confirm(t("Abrir outro arquivo e descartar as alterações não salvas?")))
  )
    return;
  pause();
  lock(true);
  message(t("Abrindo GIF…"), true);
  if (viewer.open) viewer.close();
  let decoder;
  try {
    if (!window.ImageDecoder)
      throw Error(
        t("Abra esta página em uma versão recente do Chrome ou Edge."),
      );
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!/^GIF8[79]a/.test(String.fromCharCode(...bytes.slice(0, 6))))
      throw Error(t("Escolha um arquivo GIF válido."));
    const { delays, loops } = metadata(bytes);
    decoder = new ImageDecoder({ type: "image/gif", data: bytes });
    await decoder.tracks.ready;
    const n = decoder.tracks.selectedTrack.frameCount;
    if (!n || n !== delays.length)
      throw Error(t("Não foi possível ler todos os quadros."));
    const canvas = document.createElement("canvas"),
      c = canvas.getContext("2d", { willReadFrequently: true });
    const list = [];
    for (let i = 0; i < n; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      try {
        if (!i) {
          if (
            image.displayWidth * image.displayHeight * n > 160000000 ||
            n > 10000
          )
            throw Error(
              t(
                "GIF grande demais para a memória do editor. Use até 160 milhões de pixels somando os quadros e até 10 mil quadros.",
              ),
            );
          canvas.width = image.displayWidth;
          canvas.height = image.displayHeight;
        }
        c.clearRect(0, 0, canvas.width, canvas.height);
        c.drawImage(image, 0, 0);
        const data = c.getImageData(0, 0, canvas.width, canvas.height);
        list.push({
          data,
          id: i + 1,
          delay: delays[i],
          original: delays[i],
          pixels: new Uint32Array(data.data.buffer),
        });
      } finally {
        image.close();
      }
      if (i % 20 === 0)
        message(t("Lendo quadro ") + (i + 1) + t(" de ") + n + "…", true);
    }
    openFrames(list, file.name, loops, demo, false);
  } catch (error) {
    message(
      error instanceof DOMException
        ? t(
            "Não foi possível abrir este GIF. Verifique se o arquivo está completo.",
          )
        : error.message,
    );
  } finally {
    decoder?.close();
    lock(false);
    if (!frames.length) document.querySelector("main").inert = true;
  }
}
$("open").onclick = () => $("file").click();
$("file").onchange = (e) => {
  loadFile(e.target.files[0]);
  e.target.value = "";
};
document.ondragover = (e) => {
  e.preventDefault();
  document.body.classList.add("drag");
};
document.ondragleave = (e) => {
  if (!e.relatedTarget) document.body.classList.remove("drag");
};
document.ondrop = (e) => {
  e.preventDefault();
  document.body.classList.remove("drag");
  loadFile(e.dataTransfer.files[0]);
};
if (!window.fotograma)
  window.onbeforeunload = (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  };

async function copyBrowserGif() {
  // Start the clipboard write during the click, even if encoding is still pending.
  const native = ClipboardItem.supports?.("image/gif") === true;
  const type = native ? "image/gif" : "text/html";
  const content = prepared.save().then((bytes) => {
    const gif = new Blob([bytes], { type: "image/gif" });
    if (native) return gif;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () =>
        resolve(
          new Blob(['<img src="' + reader.result + '" alt="GIF">'], { type }),
        );
      reader.readAsDataURL(gif);
    });
  });
  await navigator.clipboard.write([new ClipboardItem({ [type]: content })]);
  return native;
}
$("copy").onclick = async () => {
  lock(true);
  try {
    refreshExport();
    message(t("Copiando GIF…"), true);
    let native = true;
    if (window.fotograma) await window.fotograma.copy(await prepared.save());
    else native = await copyBrowserGif();
    message(
      native
        ? t("GIF copiado. Cole com Ctrl+V.")
        : t(
            "GIF copiado como HTML. Se o destino não aceitar a animação, use Salvar GIF.",
          ),
    );
  } catch {
    message(t("Não foi possível copiar. Tente novamente ou use Salvar GIF."));
  } finally {
    lock(false);
  }
};
$("save").onclick = async () => {
  pause();
  lock(true);
  try {
    refreshExport();
    const bytes = await prepared.save(message);
    const a = document.createElement("a");
    a.download =
      filename.replace(/\.gif$/i, "") +
      (filtered ? t("-diferentes") : t("-editado")) +
      ".gif";
    if (window.fotograma) {
      if (!(await window.fotograma.save(a.download, bytes))) {
        message(t("Salvamento cancelado."));
        return;
      }
      saved = history.at(-1);
      dirty = false;
      window.fotograma.dirty(false);
      message(t("GIF salvo."));
      return;
    }
    a.href = URL.createObjectURL(new Blob([bytes], { type: "image/gif" }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    saved = history.at(-1);
    dirty = false;
    message(t("Download iniciado com ") + shown.length + t(" quadro(s)."));
  } catch {
    message(t("Falha ao gerar o GIF. As edições continuam disponíveis."));
  } finally {
    lock(false);
  }
};
function updateName() {
  $("name").textContent = filename + (example ? t("  ·  Exemplo") : "");
  document.title = $("name").textContent + " | Fotograma";
}
initializeLanguage(() => {
  message("", true);
  if (!frames.length) return;
  updateName();
  for (const f of frames) localizeFrame(f);
  compare();
  render();
});
const initial = await window.fotograma?.initial();
if (initial?.bytes) loadFile(new File([initial.bytes], initial.name));
else {
  await loadFile(
    new File(
      [Uint8Array.from(atob(sample), (c) => c.charCodeAt(0))],
      "Veleiro.gif",
    ),
    true,
  );
  if (initial?.error) message(t(initial.error));
}
