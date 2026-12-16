const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  desktopCapturer,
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
  chosen;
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
