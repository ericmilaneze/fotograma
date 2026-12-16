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
  return {
    current: () => area,
    apply([left, top, right, bottom]) {
      const x = Math.round(left * width),
        y = Math.round(top * height);
      select(
        x,
        y,
        Math.max(1, Math.round(right * width) - x),
        Math.max(1, Math.round(bottom * height) - y),
      );
    },
  };
}

export function record() {
  const dialog = $("recorder");
  const video = document.createElement("video");
  video.muted = true;
  const preview = $("preview");
  const sources = $("sources");
  const hint = $("hint");
  const frames = [];
  let pausedAt = null,
    pausedTime = 0;
  const recordingTime = () => (pausedAt ?? performance.now()) - pausedTime;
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
      desktop?.onStop(null);
      desktop?.onPause(null);
      desktop?.choose(null);
      if (hidden) minimize(false);
      sources.replaceChildren();
      preview.width = 0;
      dialog.close();
      $("startCapture").onclick =
        $("pauseCapture").onclick =
        $("pickArea").onclick =
        $("stopCapture").onclick =
        $("cancelCapture").onclick =
        dialog.oncancel =
          null;
      if (result?.length) {
        const end = recordingTime();
        result.forEach((frame, i) => {
          const next = result[i + 1]?.time ?? end;
          frame.id = i + 1;
          frame.delay = frame.original = Math.min(
            655350,
            Math.max(20, Math.round((next - frame.time) / 10) * 10),
          );
        });
      }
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
    async function start(area) {
      $("setup").hidden = true;
      hint.textContent = t("A gravação começa em 2 segundos…");
      const duration = Number($("seconds").value) * 1000;
      const canvas = document.createElement("canvas");
      canvas.width = area.width;
      canvas.height = area.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      // Keep both the raw pixels and the editor's thumbnail count bounded.
      const capacity =
        2 * Math.floor(Math.min(600, 75000000 / (area.width * area.height)));
      let began,
        lastSecond,
        spacing = interval;
      function updateClock(elapsed, force = false) {
        const seconds = Math.floor(elapsed / 1000);
        if (!force && lastSecond === seconds) return;
        lastSecond = seconds;
        const paused = pausedAt !== null;
        desktop?.clock(seconds, paused);
        $("pauseCapture").textContent = paused ? t("Retomar") : t("Pausar");
        hint.textContent =
          (paused ? t("Em pausa · ") : t("Gravando… ")) +
          (duration ? Math.ceil((duration - elapsed) / 1000) : seconds) +
          " s";
      }
      function togglePause() {
        if (done || began === undefined) return;
        if (pausedAt === null) {
          pausedAt = performance.now();
          clearTimeout(timer);
        } else {
          pausedTime += performance.now() - pausedAt;
          pausedAt = null;
          timer = setTimeout(tick, 0);
        }
        updateClock(recordingTime() - began, true);
      }
      $("pauseCapture").onclick = togglePause;
      if (desktop) {
        desktop.onStop(() => finish(frames));
        desktop.onPause(togglePause);
        const shortcut = await desktop.controls({
          left: area.x / preview.width,
          top: area.y / preview.height,
          right: (area.x + area.w) / preview.width,
          bottom: (area.y + area.h) / preview.height,
        });
        if (done) return;
        if (!shortcut) {
          hint.textContent = t(
            "Atalho indisponível. Para parar, clique no ícone do Fotograma ao lado do relógio.",
          );
          await wait(2500);
          if (done) return;
        }
      }
      minimize(true);
      function tick() {
        try {
          const now = recordingTime();
          began ??= now;
          const elapsed = now - began;
          if (
            duration &&
            (elapsed >= duration || frames.length >= duration / interval)
          ) {
            finish(frames);
            return;
          }
          $("pauseCapture").hidden = $("stopCapture").hidden = false;
          updateClock(elapsed);
          // Stop if resizing the source would expose content outside the crop.
          if (
            video.videoWidth !== preview.width ||
            video.videoHeight !== preview.height
          ) {
            finish(frames, !frames.length);
            return;
          }
          // Keep timestamps across compaction so the GIF still plays in real time.
          if (frames.length === capacity) {
            for (let i = 0; i < capacity / 2; i++) frames[i] = frames[2 * i];
            frames.length = capacity / 2;
            spacing *= 2;
          }
          if (frames.length && now - frames.at(-1).time < spacing - 5) {
            timer = setTimeout(
              tick,
              Math.min(interval, spacing - (now - frames.at(-1).time)),
            );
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
          frames.push({
            data,
            time: now,
            pixels: new Uint32Array(data.data.buffer),
          });
          timer = setTimeout(
            tick,
            Math.max(0, interval - (recordingTime() - now)),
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
        const crop = setupCrop(preview.width, preview.height);
        hint.textContent = t(
          "Arraste na prévia para recortar ou mantenha a área inteira. A gravação começa 2 s após o clique.",
        );
        $("stopHelp").textContent =
          (desktop
            ? t(
                "Para parar, pressione Ctrl+Shift+F9 ou clique no ícone do Fotograma ao lado do relógio.",
              )
            : t("Para terminar, volte aqui e clique em Parar e editar.")) +
          " " +
          t(
            "Em gravações longas, a taxa de quadros diminui para preservar a duração.",
          );
        async function pickArea() {
          if (!hidden) minimize(true);
          try {
            const rect = await desktop.selectArea();
            if (!done && rect) crop.apply(rect);
          } finally {
            if (!done) minimize(false);
          }
        }
        $("pickArea").hidden = !id?.startsWith("screen:");
        $("pickArea").onclick = () =>
          pickArea().catch(() => finish(null, true));
        if (!$("pickArea").hidden) await pickArea();
        if (done) return;
        $("setup").hidden = false;
        $("startCapture").onclick = () =>
          start(crop.current()).catch(() => finish(null, true));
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
    $("setup").hidden =
      $("pauseCapture").hidden =
      $("stopCapture").hidden =
        true;
    hint.textContent = t("Preparando prévia…");
    dialog.showModal();
    chooseSource().catch(() => finish(null, true));
  });
}
