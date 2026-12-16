const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("confirmArea", (rect) =>
  ipcRenderer.send("area-selected", rect),
);
