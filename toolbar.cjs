const { ipcRenderer } = require("electron");
window.addEventListener("DOMContentLoaded", () => {
  const en = location.search === "?lang=en";
  document.documentElement.lang = en ? "en" : "pt-BR";
  const clock = document.querySelector("output");
  const pause = document.getElementById("pause");
  const stop = document.getElementById("stop");
  stop.textContent = en ? "Stop" : "Parar";
  stop.onclick = () => ipcRenderer.send("toolbar-action", "stop");
  pause.onclick = () => ipcRenderer.send("toolbar-action", "pause");
  ipcRenderer.on("clock", (_, seconds, paused) => {
    document.body.classList.toggle("paused", paused);
    clock.value = [Math.floor(seconds / 60), seconds % 60]
      .map((value) => String(value).padStart(2, "0"))
      .join(":");
    pause.textContent = paused
      ? en
        ? "Resume"
        : "Retomar"
      : en
        ? "Pause"
        : "Pausar";
  });
});
