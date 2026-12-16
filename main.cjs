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
const { copyGif } = require("./clipboard.cjs");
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
  toolbar,
  tray,
  registered = false;
const shortcut = "Ctrl+Shift+F9";
function stopControls() {
  toolbar?.destroy();
  toolbar = null;
  if (registered) globalShortcut.unregister(shortcut);
  registered = false;
  tray?.destroy();
  tray = null;
  if (!win.isDestroyed()) win.setProgressBar(-1);
}
function toolbarBounds(crop) {
  const width = 318,
    height = 54,
    gap = 14;
  const displays = screen.getAllDisplays();
  const source = displays.find((d) => String(d.id) === displayId);
  const preferred = source ?? screen.getDisplayMatching(win.getBounds());
  const { x, y, width: w, height: h } = preferred.workArea;
  const left = x + gap,
    right = x + w - width - gap;
  const top = y + gap,
    bottom = y + h - height - gap;
  const position = (x, y) => ({ x, y, width, height });
  if (!source) return position(right, bottom);
  const bounds = source.bounds;
  const x1 = bounds.x + bounds.width * crop.left;
  const x2 = bounds.x + bounds.width * crop.right;
  const y1 = bounds.y + bounds.height * crop.top;
  const y2 = bounds.y + bounds.height * crop.bottom;
  const center = Math.min(
    right,
    Math.max(left, Math.round((x1 + x2 - width) / 2)),
  );
  if (bottom >= y2 + gap) return position(center, Math.ceil(y2 + gap));
  if (top + height <= y1 - gap)
    return position(center, Math.floor(y1 - gap - height));
  if (right >= x2 + gap) return position(right, bottom);
  if (left + width <= x1 - gap) return position(left, bottom);
  const other = displays.find((d) => d.id !== source.id);
  if (other) return position(other.workArea.x + gap, other.workArea.y + gap);
  return position(right, bottom);
}
ipcMain.on("toolbar-action", (event, action) => {
  if (event.sender !== toolbar?.webContents || win.isDestroyed()) return;
  if (action === "stop") win.webContents.send("stop-recording");
  if (action === "pause") win.webContents.send("pause-recording");
});
ipcMain.on("record-time", (event, seconds, paused) => {
  if (!trusted(event) || !toolbar) return;
  toolbar.webContents.send("clock", seconds, paused);
  if (!toolbar.isVisible()) toolbar.showInactive();
});
ipcMain.handle("controls", async (event, crop) => {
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
  const bar = new BrowserWindow({
    ...toolbarBounds(crop),
    frame: false,
    show: false,
    skipTaskbar: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    alwaysOnTop: true,
    hasShadow: false,
    backgroundColor: "#17181b",
    webPreferences: {
      preload: path.join(__dirname, "toolbar.cjs"),
      sandbox: true,
    },
  });
  toolbar = bar;
  bar.setContentProtection(true);
  bar.setAlwaysOnTop(true, "screen-saver");
  bar.on("closed", () => {
    if (toolbar === bar) toolbar = null;
  });
  await bar.loadFile("toolbar.html", {
    query: { lang: english ? "en" : "pt" },
  });
  return registered;
});
ipcMain.handle("select-area", async (event, width, height, rect) => {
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
      .loadFile("area.html", {
        query: {
          lang: english ? "en" : "pt",
          selection: JSON.stringify({ width, height, rect }),
        },
      })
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
function validateGif(event, data) {
  if (
    !trusted(event) ||
    !(data instanceof Uint8Array) ||
    Buffer.from(data.subarray(0, 6)).toString() !== "GIF89a"
  )
    throw Error();
}
ipcMain.handle("copy-gif", async (event, data) => {
  validateGif(event, data);
  await copyGif(app.getPath("temp"), data);
});
ipcMain.handle("save", async (event, name, data) => {
  validateGif(event, data);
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
