import { t, locale } from "./i18n.js";
import { cropEditor } from "./crop.js";

const $ = (id) => document.getElementById(id);
const desktop = window.fotograma;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const limits = { 1080: 1920, 720: 1280, 480: 854, 360: 640 };

function outputScale({ w, h }, resolution) {
  if (resolution === "original") return 1;
  if (resolution === "half") return 0.5;
  return Math.min(1, limits[resolution] / w, Number(resolution) / h);
}

function setupCrop(width, height) {
  let area;
  function configure(rect) {
    const scale = outputScale(rect, $("resolution").value);
    area = {
      ...rect,
      width: Math.max(1, Math.round(rect.w * scale)),
      height: Math.max(1, Math.round(rect.h * scale)),
      fps: Number($("fps").value),
      colors: Number($("quality").value),
      duration: Number($("seconds").value) * 1000,
    };
    // Keep both raw pixels and the editor's thumbnail count bounded.
    area.capacity =
      2 * Math.floor(Math.min(600, 75000000 / (area.width * area.height)));
    const seconds = area.capacity / area.fps;
    $("startCapture").disabled = !area.capacity;
    $("rateHint").textContent = !area.capacity
      ? t("Escolha uma resolução menor para gravar esta área.")
      : !area.duration || seconds * 1000 < area.duration
        ? t("O FPS pode cair após cerca de ") +
          seconds.toLocaleString(locale(), { maximumFractionDigits: 1 }) +
          " s."
        : "";
    $("dimensions").value = area.width + " × " + area.height + " px";
  }
  const editor = cropEditor($("crop"), $("region"), width, height, configure);
  $("captureSettings").onchange = () => configure(editor.current());
  $("resetCrop").onclick = () =>
    editor.set({ x: 0, y: 0, w: width, h: height });
  $("resetCrop").click();
  return { ...editor, output: () => area };
}

export function record() {
  const dialog = $("recorder");
  const video = document.createElement("video");
  video.muted = true;
  const preview = $("preview");
  const sources = $("sources");
  const hint = $("hint");
  const frames = [];
  let colors;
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
      $("captureSettings").onchange = null;
      $("startCapture").onclick =
        $("pauseCapture").onclick =
        $("pickArea").onclick =
        $("stopCapture").onclick =
        $("cancelCapture").onclick =
        dialog.oncancel =
          null;
      if (result?.length) {
        const end = recordingTime();
        // Round cumulative time to GIF centiseconds so 15/30 FPS don't drift.
        let written = result[0].time;
        result.forEach((frame, i) => {
          const next = result[i + 1]?.time ?? end;
          frame.id = i + 1;
          frame.delay = frame.original = Math.min(
            655350,
            Math.max(20, Math.round((next - written) / 10) * 10),
          );
          written += frame.delay;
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
      else resolve(result?.length ? { frames: result, colors } : null);
    }
    async function start(area) {
      $("setup").hidden = true;
      hint.textContent = t("A gravação começa em 2 segundos…");
      const { duration, capacity, fps } = area;
      colors = area.colors;
      const interval = 1000 / fps;
      const canvas = document.createElement("canvas");
      canvas.width = area.width;
      canvas.height = area.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.imageSmoothingQuality = "high";
      let began,
        lastSecond,
        due = 0,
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
          if (duration && elapsed >= duration) {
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
          if (elapsed < due) {
            timer = setTimeout(tick, Math.min(200, Math.ceil(due - elapsed)));
            return;
          }
          // Keep timestamps across compaction so the GIF still plays in real time.
          if (frames.length === capacity) {
            for (let i = 0; i < capacity / 2; i++) frames[i] = frames[2 * i];
            frames.length = capacity / 2;
            spacing *= 2;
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
          // Follow the target cadence without taking bursts after a slow frame.
          due = Math.max(due + spacing, elapsed + spacing * 0.75);
          if (duration) due = Math.min(due, duration);
          timer = setTimeout(
            tick,
            Math.max(
              0,
              Math.min(200, Math.ceil(began + due - recordingTime())),
            ),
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
          "Arraste para selecionar. Mova pelo centro ou ajuste pelas bordas e pelos cantos. A gravação começa 2 s após o clique.",
        );
        $("stopHelp").textContent =
          (desktop
            ? t(
                "Para parar, pressione Ctrl+Shift+F9 ou clique no ícone do Fotograma ao lado do relógio.",
              )
            : t("Para terminar, volte aqui e clique em Parar e editar.")) +
          " " +
          t("Menos cores podem reduzir o tamanho do GIF.");
        async function pickArea() {
          if (!hidden) minimize(true);
          try {
            const rect = await desktop.selectArea(
              preview.width,
              preview.height,
              crop.current(),
            );
            if (!done && rect) crop.set(rect);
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
          start(crop.output()).catch(() => finish(null, true));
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
