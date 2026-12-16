const { ipcRenderer } = require("electron");
window.addEventListener("DOMContentLoaded", () => {
  const box = document.getElementById("box");
  const hint = document.querySelector("output");
  const send = (rect) => ipcRenderer.send("area-selected", rect);
  hint.textContent =
    location.search === "?lang=en"
      ? "Drag to select an area · Esc to go back"
      : "Arraste para selecionar uma área · Esc para voltar";
  let start;
  function rectangle(event) {
    const x = Math.max(0, Math.min(innerWidth, event.clientX));
    const y = Math.max(0, Math.min(innerHeight, event.clientY));
    return {
      left: Math.min(start.x, x),
      top: Math.min(start.y, y),
      width: Math.abs(x - start.x),
      height: Math.abs(y - start.y),
    };
  }
  document.onpointerdown = (event) => {
    if (event.button || !event.isPrimary) return;
    document.body.setPointerCapture(event.pointerId);
    start = { x: event.clientX, y: event.clientY };
  };
  document.onpointermove = (event) => {
    if (!start) return;
    const rect = rectangle(event);
    document.body.className = "dragging";
    hint.hidden = true;
    box.hidden = false;
    for (const [key, value] of Object.entries(rect))
      box.style[key] = value + "px";
  };
  document.onpointerup = (event) => {
    if (!start) return;
    const rect = rectangle(event);
    start = null;
    if (rect.width < 2 || rect.height < 2) {
      document.body.className = "";
      hint.hidden = false;
      box.hidden = true;
      return;
    }
    send([
      rect.left / innerWidth,
      rect.top / innerHeight,
      (rect.left + rect.width) / innerWidth,
      (rect.top + rect.height) / innerHeight,
    ]);
  };
  document.onkeyup = (event) => {
    if (event.key === "Escape") send(null);
  };
});
