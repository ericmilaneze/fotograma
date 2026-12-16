import { t } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const desktop = window.fotograma;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const interval = 100;

function setupCrop(width, height) {
  const crop = $("crop");
  let area, start;
  function select(x, y, w, h) {
    const scale = Math.min(1, 1280 / w, 720 / h);
    area = {
      x,
      y,
      w,
      h,
      width: Math.max(1, Math.round(w * scale)),
      height: Math.max(1, Math.round(h * scale)),
    };
    Object.assign($("region").style, {
      left: (x / width) * 100 + "%",
      top: (y / height) * 100 + "%",
      width: (w / width) * 100 + "%",
      height: (h / height) * 100 + "%",
    });
    $("dimensions").value = area.width + " × " + area.height + " px";
  }
  function point(event) {
    const rect = $("preview").getBoundingClientRect();
    return {
      x: Math.max(
        0,
        Math.min(
          width,
          Math.round(((event.clientX - rect.left) * width) / rect.width),
        ),
      ),
      y: Math.max(
        0,
        Math.min(
          height,
          Math.round(((event.clientY - rect.top) * height) / rect.height),
        ),
      ),
    };
  }
  crop.onpointerdown = (event) => {
    if (event.button || !event.isPrimary) return;
    crop.setPointerCapture(event.pointerId);
    start = point(event);
  };
  crop.onpointermove = (event) => {
    if (!start || !crop.hasPointerCapture(event.pointerId)) return;
    const { x, y } = point(event);
    if (x !== start.x && y !== start.y)
      select(
        Math.min(x, start.x),
        Math.min(y, start.y),
        Math.abs(x - start.x),
        Math.abs(y - start.y),
      );
  };
  crop.onlostpointercapture = () => {
    start = null;
  };
  $("resetCrop").onclick = () => select(0, 0, width, height);
  $("resetCrop").click();
  return () => area;
}

export function record() {
  const dialog = $("recorder");
  const video = document.createElement("video");
  video.muted = true;
  const preview = $("preview");
  const sources = $("sources");
  const hint = $("hint");
  const frames = [];
  let done = false,
    timer,
    hidden = false;
  return new Promise((resolve, reject) => {
    function minimize(value) {
      hidden = value;
      desktop?.captureHidden(value);
    }
    function finish(result, error) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.srcObject?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
      desktop?.choose(null);
      if (hidden) minimize(false);
      sources.replaceChildren();
      preview.width = 0;
      dialog.close();
      $("startCapture").onclick =
        $("stopCapture").onclick =
        $("cancelCapture").onclick =
        dialog.oncancel =
          null;
      if (error)
        reject(
          Error(
            t(
              "Não foi possível capturar. Verifique a permissão e tente outra tela ou janela.",
            ),
          ),
        );
      else resolve(result);
    }
    function start(area) {
      $("setup").hidden = true;
      hint.textContent = t("A gravação começa em 2 segundos…");
      const duration = Number($("seconds").value) * 1000;
      const canvas = document.createElement("canvas");
      canvas.width = area.width;
      canvas.height = area.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      minimize(true);
      let began, last;
      function tick() {
        try {
          const now = performance.now();
          began ??= now;
          const elapsed = now - began;
          if (elapsed >= duration || frames.length >= duration / interval) {
            finish(frames);
            return;
          }
          $("stopCapture").hidden = false;
          hint.textContent =
            t("Gravando… ") + Math.ceil((duration - elapsed) / 1000) + " s";
          // Stop if resizing the source would expose content outside the crop.
          if (
            video.videoWidth !== preview.width ||
            video.videoHeight !== preview.height
          ) {
            finish(frames, !frames.length);
            return;
          }
          ctx.drawImage(
            video,
            area.x,
            area.y,
            area.w,
            area.h,
            0,
            0,
            canvas.width,
            canvas.height,
          );
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const previous = frames.at(-1);
          if (previous)
            previous.delay = previous.original = Math.max(
              20,
              Math.round((now - last) / 10) * 10,
            );
          last = now;
          frames.push({
            data,
            id: frames.length + 1,
            delay: interval,
            original: interval,
            pixels: new Uint32Array(data.data.buffer),
          });
          timer = setTimeout(
            tick,
            Math.max(0, interval - (performance.now() - now)),
          );
        } catch {
          finish(null, true);
        }
      }
      timer = setTimeout(tick, 2000);
    }
    async function share(id) {
      sources.replaceChildren();
      hint.textContent = t("Preparando prévia…");
      try {
        if (desktop && !(await desktop.choose(id))) throw Error();
        if (done) return;
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
        if (done) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.srcObject = stream;
        stream.getVideoTracks()[0].onended = () => finish(frames);
        timer = setTimeout(() => finish(null, true), 10000);
        await video.play();
        if (done) return;
        if (id?.startsWith("screen:")) {
          minimize(true);
          await wait(800);
          if (done) return;
        }
        clearTimeout(timer);
        preview.width = video.videoWidth;
        preview.height = video.videoHeight;
        preview.getContext("2d").drawImage(video, 0, 0);
        if (hidden) minimize(false);
        const getArea = setupCrop(preview.width, preview.height);
        hint.textContent = t(
          "Arraste na prévia para recortar ou mantenha a área inteira. A gravação começa 2 s após o clique.",
        );
        $("setup").hidden = false;
        $("startCapture").onclick = () => start(getArea());
      } catch (error) {
        if (!done) finish(null, !!desktop || error.name !== "NotAllowedError");
      }
    }
    async function chooseSource() {
      if (!desktop) return share();
      const list = await desktop.sources();
      if (done) return;
      if (!list.length) throw Error();
      hint.textContent = t(
        "Escolha uma tela ou janela para visualizar e recortar.",
      );
      for (const { id, name, preview } of list) {
        const button = document.createElement("button");
        const image = new Image();
        image.src = preview;
        image.alt = "";
        button.append(image, name);
        button.title = name;
        button.onclick = () => share(id);
        sources.append(button);
      }
    }
    dialog.oncancel = $("cancelCapture").onclick = () => finish(null);
    $("stopCapture").onclick = () => finish(frames);
    $("setup").hidden = $("stopCapture").hidden = true;
    hint.textContent = t("Preparando prévia…");
    dialog.showModal();
    chooseSource().catch(() => finish(null, true));
  });
}
