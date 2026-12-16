const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("fotograma", {
  sources: () => ipcRenderer.invoke("sources"),
  choose: (id) => ipcRenderer.invoke("choose", id),
  captureHidden: (hide) => ipcRenderer.send("capture-hidden", hide),
  selectArea: (width, height, rect) =>
    ipcRenderer.invoke("select-area", width, height, rect),
  controls: (crop) => ipcRenderer.invoke("controls", crop),
  clock: (seconds, paused) => ipcRenderer.send("record-time", seconds, paused),
  onPause: (callback) => {
    ipcRenderer.removeAllListeners("pause-recording");
    if (callback) ipcRenderer.on("pause-recording", () => callback());
  },
  onStop: (callback) => {
    ipcRenderer.removeAllListeners("stop-recording");
    if (callback) ipcRenderer.on("stop-recording", () => callback());
  },
  language: (value) => ipcRenderer.send("language", value),
  initial: () => ipcRenderer.invoke("initial"),
  save: (name, bytes) => ipcRenderer.invoke("save", name, bytes),
  copy: (bytes) => ipcRenderer.invoke("copy-gif", bytes),
  dirty: (value) => ipcRenderer.send("dirty", value),
});
