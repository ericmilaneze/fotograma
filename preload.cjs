const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("fotograma", {
  sources: () => ipcRenderer.invoke("sources"),
  choose: (id) => ipcRenderer.invoke("choose", id),
  captureHidden: (hide) => ipcRenderer.send("capture-hidden", hide),
  language: (value) => ipcRenderer.send("language", value),
  initial: () => ipcRenderer.invoke("initial"),
  save: (name, bytes) => ipcRenderer.invoke("save", name, bytes),
  dirty: (value) => ipcRenderer.send("dirty", value),
});
