const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("fotograma", {
  language: (value) => ipcRenderer.send("language", value),
  initial: () => ipcRenderer.invoke("initial"),
  save: (name, bytes) => ipcRenderer.invoke("save", name, bytes),
  dirty: (value) => ipcRenderer.send("dirty", value),
});
