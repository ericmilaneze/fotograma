const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  desktopCapturer,
  globalShortcut,
  screen,
  Tray,
  nativeImage,
} = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const home = pathToFileURL(path.join(__dirname, "Fotograma.html")).href;
const input = process.argv
  .slice(app.isPackaged ? 1 : 2)
  .find((arg) => /\.gif$/i.test(arg));
let win,
  dirty = false,
  english = false;

function trusted(event) {
  return (
    event.sender === win.webContents &&
    event.senderFrame === win.webContents.mainFrame &&
    event.senderFrame.url === home
  );
}

let sources = [],
  chosen,
  displayId,
  overlay,
  tray,
  registered = false;
const shortcut = "Ctrl+Shift+F9";
function stopControls() {
  if (registered) globalShortcut.unregister(shortcut);
  registered = false;
  tray?.destroy();
  tray = null;
  if (!win.isDestroyed()) win.setProgressBar(-1);
}
ipcMain.handle("controls", (event) => {
  if (!trusted(event)) return false;
  stopControls();
  const stop = () => win.webContents.send("stop-recording");
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, "icon.ico")));
  tray.on("click", stop);
  registered = globalShortcut.register(shortcut, stop);
  tray.setToolTip(
    (english ? "Fotograma: Stop and edit" : "Fotograma: Parar e editar") +
      (registered ? " (Ctrl+Shift+F9)" : ""),
  );
  win.setProgressBar(2);
  return registered;
});
ipcMain.handle("select-area", async (event) => {
  if (!trusted(event) || overlay || !displayId) return null;
  const display = screen
    .getAllDisplays()
    .find((d) => String(d.id) === displayId);
  if (!display) return null;
  const picker = (overlay = new BrowserWindow({
    ...display.bounds,
    frame: false,
    transparent: true,
    show: false,
    skipTaskbar: true,
    resizable: false,
    alwaysOnTop: true,
    enableLargerThanScreen: true,
    webPreferences: {
      preload: path.join(__dirname, "area.cjs"),
      sandbox: true,
    },
  }));
  picker.setAlwaysOnTop(true, "screen-saver");
  return new Promise((resolve) => {
    let result = null;
    function selected(e, area) {
      if (e.sender !== picker.webContents) return;
      result = area;
      picker.close();
    }
    ipcMain.on("area-selected", selected);
    picker.once("closed", () => {
      ipcMain.removeListener("area-selected", selected);
      overlay = null;
      resolve(result);
    });
    picker
      .loadFile("area.html", { query: { lang: english ? "en" : "pt" } })
      .then(() => {
        if (picker.isDestroyed()) return;
        picker.setBounds(display.bounds);
        picker.show();
      })
      .catch(() => picker.destroy());
  });
});
ipcMain.handle("sources", async (event) => {
  if (!trusted(event)) return [];
  const list = await desktopCapturer.getSources({
    types: ["screen", "window"],
    thumbnailSize: { width: 240, height: 140 },
  });
  sources = list.filter((source) => source.id !== win.getMediaSourceId());
  return sources.map(({ id, name, thumbnail }) => ({
    id,
    name,
    preview: thumbnail.toDataURL(),
  }));
});
ipcMain.handle("choose", (event, id) => {
  if (!trusted(event)) return false;
  chosen = sources.find((source) => source.id === id);
  displayId = chosen?.display_id;
  if (!id) {
    overlay?.close();
    stopControls();
  }
  sources = [];
  return !!chosen;
});
ipcMain.on("capture-hidden", (event, hide) => {
  if (!trusted(event)) return;
  win.webContents.setBackgroundThrottling(!hide);
  if (hide) win.minimize();
  else if (win.isMinimized()) win.restore();
});
ipcMain.handle("initial", async (event) => {
  if (!trusted(event) || !input) return null;
  try {
    const file = path.resolve(input);
    const stat = await fs.stat(file);
    if (!stat.isFile() || stat.size > 256 * 1024 * 1024) throw Error();
    return { name: path.basename(file), bytes: await fs.readFile(file) };
  } catch {
    return {
      error:
        "Não foi possível ler o arquivo. Verifique o caminho e o limite de 256 MB.",
    };
  }
});
ipcMain.on("language", (event, value) => {
  if (trusted(event)) english = value === "en";
});
ipcMain.on("dirty", (event, value) => {
  if (trusted(event)) dirty = !!value;
});
ipcMain.handle("save", async (event, name, data) => {
  if (
    !trusted(event) ||
    !(data instanceof Uint8Array) ||
    Buffer.from(data.subarray(0, 6)).toString() !== "GIF89a"
  )
    throw Error();
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: english ? "Save edited GIF" : "Salvar GIF editado",
    defaultPath: path.join(
      input ? path.dirname(path.resolve(input)) : app.getPath("pictures"),
      path.basename(name),
    ),
    filters: [
      { name: english ? "GIF image" : "Imagem GIF", extensions: ["gif"] },
    ],
  });
  if (canceled) return false;
  await fs.writeFile(filePath, data);
  return true;
});

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 680,
    minHeight: 540,
    title: "Fotograma",
    icon: path.join(__dirname, "icon.ico"),
    backgroundColor: "#101113",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.removeMenu();
  win.on("closed", () => {
    overlay?.close();
    stopControls();
  });
  win.webContents.on("render-process-gone", () => {
    overlay?.close();
    stopControls();
    if (win.isMinimized()) win.restore();
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.session.setDisplayMediaRequestHandler((request, callback) => {
    const source = chosen;
    chosen = undefined;
    if (
      source &&
      request.userGesture &&
      request.videoRequested &&
      !request.audioRequested &&
      request.frame === win.webContents.mainFrame &&
      request.frame.url === home
    ) {
      callback({ video: source });
    } else callback({});
  });
  win.webContents.session.setPermissionRequestHandler(
    (contents, permission, callback, details) =>
      callback(
        permission === "display-capture" &&
          !!chosen &&
          contents === win.webContents &&
          details.isMainFrame &&
          contents.getURL() === home,
      ),
  );
  win.on("close", (e) => {
    if (
      dirty &&
      dialog.showMessageBoxSync(win, {
        type: "question",
        message: english
          ? "Discard unsaved changes?"
          : "Descartar alterações não salvas?",
        buttons: english
          ? ["Keep editing", "Discard"]
          : ["Continuar editando", "Descartar"],
        defaultId: 0,
        cancelId: 0,
      }) !== 1
    )
      e.preventDefault();
  });
  win.loadURL(home);
});
app.on("window-all-closed", () => app.quit());
