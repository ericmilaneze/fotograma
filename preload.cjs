const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("fotograma", {
  sources: () => ipcRenderer.invoke("sources"),
  choose: (id) => ipcRenderer.invoke("choose", id),
  captureHidden: (hide) => ipcRenderer.send("capture-hidden", hide),
  selectArea: () => ipcRenderer.invoke("select-area"),
  controls: () => ipcRenderer.invoke("controls"),
  onStop: (callback) => {
    ipcRenderer.removeAllListeners("stop-recording");
    if (callback) ipcRenderer.on("stop-recording", () => callback());
  },
  language: (value) => ipcRenderer.send("language", value),
  initial: () => ipcRenderer.invoke("initial"),
  save: (name, bytes) => ipcRenderer.invoke("save", name, bytes),
  dirty: (value) => ipcRenderer.send("dirty", value),
});
