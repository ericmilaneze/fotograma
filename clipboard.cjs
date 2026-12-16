const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const childProcess = require("node:child_process");
const { promisify } = require("node:util");

// FileDrop lets Explorer and attachment fields paste a file. Also offer the
// original GIF stream to applications that accept the MIME format directly.
const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$file = $env:FOTOGRAMA_CLIP_FILE
$files = New-Object System.Collections.Specialized.StringCollection
[void]$files.Add($file)
$item = New-Object System.Windows.Forms.DataObject
$item.SetFileDropList($files)
$stream = [IO.MemoryStream]::new([IO.File]::ReadAllBytes($file))
try {
  $item.SetData('image/gif', $false, $stream)
  [System.Windows.Forms.Clipboard]::SetDataObject($item, $true, 10, 100)
} finally {
  $stream.Dispose()
}`;

let previous;
async function cleanExpired(dir) {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !/^Fotograma-[0-9a-f-]{36}\.gif$/.test(entry.name)) continue;
    const file = path.join(dir, entry.name);
    const stat = await fs.stat(file).catch(() => null);
    if (stat && stat.mtimeMs < cutoff) await fs.unlink(file).catch(() => {});
  }
}
async function copyGif(temp, bytes) {
  const dir = path.join(temp, "Fotograma-Clipboard");
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, "Fotograma-" + randomUUID() + ".gif");
  await fs.writeFile(file, bytes, { flag: "wx" });
  try {
    await promisify(childProcess.execFile)(
      path.join(
        process.env.SystemRoot,
        "System32",
        "WindowsPowerShell",
        "v1.0",
        "powershell.exe",
      ),
      ["-NoProfile", "-NonInteractive", "-STA", "-Command", script],
      {
        windowsHide: true,
        timeout: 15000,
        env: { ...process.env, FOTOGRAMA_CLIP_FILE: file },
      },
    );
  } catch (error) {
    await fs.unlink(file).catch(() => {});
    throw error;
  }
  // The current file must remain available even after closing the editor.
  const old = previous;
  previous = file;
  if (old) await fs.unlink(old).catch(() => {});
  await cleanExpired(dir).catch(() => {});
}

module.exports = { copyGif };
