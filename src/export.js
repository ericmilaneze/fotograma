import { t, locale } from "./i18n.js";
import { composite } from "./annotations.js";

const output = document.getElementById("exportSize");
const encoderURL = URL.createObjectURL(
  new Blob([ENCODER_SOURCE], { type: "text/javascript" }),
);

function formatSize(bytes) {
  const unit = bytes < 1024 ? 0 : bytes < 1024 ** 2 ? 1 : 2;
  const value = (bytes / 1024 ** unit).toLocaleString(locale(), {
    maximumFractionDigits: 2,
  });
  return value + " " + ["B", "KB", "MB"][unit];
}

// Keep one job for the current export. Only one frame at a time is copied
// into the worker, so the editor never clones an entire recording.
export function prepareExport(frames, repeat, paletteLimit) {
  const delays = frames.map((f) => f.delay);
  const marks = frames.map((f) => f.marks);
  let worker,
    timer,
    progress,
    bytes,
    failed = false;
  let count = 0,
    estimate = 0,
    needsAlpha;
  let complete;
  const ready = new Promise((resolve) => {
    complete = resolve;
  });

  function display() {
    if (bytes) {
      output.textContent = formatSize(bytes.byteLength);
      output.title = bytes.byteLength.toLocaleString(locale()) + " bytes";
    } else if (estimate && !failed) {
      const size = formatSize(estimate);
      output.textContent = "~" + size;
      output.title = t("Estimativa: ") + size;
    } else {
      output.textContent = failed ? "?" : "…";
      output.title = failed ? t("Tamanho indisponível") : t("Calculando tamanho…");
    }
  }
  function cancel() {
    clearTimeout(timer);
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
    }
    worker = null;
    complete(bytes);
  }
  function fail() {
    failed = true;
    cancel();
    display();
  }
  function send() {
    if (progress)
      progress(
        t("Salvando quadro ") + (count + 1) + t(" de ") + frames.length + "…",
        true,
      );
    try {
      worker.postMessage({
        data: composite(frames[count]),
        delay: delays[count],
        repeat,
        needsAlpha,
        paletteLimit,
        last: count + 1 === frames.length,
      });
    } catch {
      fail();
    }
  }
  function start() {
    clearTimeout(timer);
    try {
      needsAlpha = frames.some((f) => f.pixels.includes(0));
      worker = new Worker(encoderURL);
      worker.onerror = worker.onmessageerror = fail;
      worker.onmessage = ({ data }) => {
        if (typeof data === "number") {
          count++;
          estimate = Math.round((data * frames.length) / count);
          if (count <= 3 || count % 5 === 0) display();
          send();
        } else {
          bytes = data;
          cancel();
          display();
        }
      };
      send();
    } catch {
      fail();
    }
  }
  display();
  timer = setTimeout(start, 150);
  return {
    matches(list) {
      return (
        !failed &&
        frames.length === list.length &&
        frames.every(
          (f, i) =>
            f === list[i] && delays[i] === f.delay && marks[i] === f.marks,
        )
      );
    },
    cancel,
    display,
    async save(message) {
      progress = message;
      if (!worker && !bytes) start();
      const result = await ready;
      if (!result) throw Error("GIF encoding failed");
      return result;
    },
  };
}
