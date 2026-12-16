const { buildSync } = require("esbuild");
const fs = require("node:fs");
const crypto = require("node:crypto");
const read = (file) => fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const worker = buildSync({
  entryPoints: ["src/encode-worker.js"],
  bundle: true,
  write: false,
  target: "es2022",
  minify: true,
}).outputFiles[0].text;
const js = buildSync({
  define: { ENCODER_SOURCE: JSON.stringify(worker) },
  entryPoints: ["src/editor.js"],
  bundle: true,
  format: "esm",
  write: false,
  loader: { ".gif": "base64" },
  target: "es2022",
  minify: true,
}).outputFiles[0].text;
const license = read("node_modules/gifenc/LICENSE.md");
const hash = crypto.createHash("sha256").update(js).digest("base64");
const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'">`;
const html = read("src/index.html")
  .replace("<!-- version -->", "v" + require("./package.json").version)
  .replace(
    "<!-- policy -->",
    () => policy + "\n<!-- gifenc 1.0.3\n" + license + "\n-->",
  )
  .replace("/* styles */", () => read("src/style.css") + "\n" + read("src/crop.css"))
  .replace("/* bundle */", () => js);
if (!html.includes(js) || !html.includes(policy))
  throw Error("Incomplete HTML bundle");
fs.writeFileSync("Fotograma.html", html);
