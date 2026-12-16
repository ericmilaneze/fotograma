const { _electron, chromium } = require("playwright-core");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const os = require("node:os");

async function edit(page) {
  page.setDefaultTimeout(15000);
  await page.waitForSelector(".tile");
  await page.selectOption("#language", "pt-BR");
  assert.equal(await page.innerText("#copy"), "Copiar GIF");
  await page.click("#diff");
  await page.fill("#general", "270");
  await page.click("#applyTime");
}

async function windows(temp) {
  const packaged = process.argv[2];
  const app = await _electron.launch({
    executablePath: packaged ? path.resolve(packaged) : require("electron"),
    args: [...(packaged ? [] : ["."]), path.resolve("sample.gif")],
    timeout: 25000,
  });
  const output = path.join(temp, "saved.gif");
  try {
    const page = await app.firstWindow();
    await app.evaluate(({dialog,app}, {temp,output}) => {
      dialog.showMessageBoxSync = () => 1;
      dialog.showSaveDialog = async () => ({filePath: output, canceled:false});
      app.setPath("temp",temp);
      // Exercise the real PowerShell adapter, replacing only the final write
      // with a check of the Windows data object. Never touch the host clipboard.
      const cp = process.getBuiltinModule("child_process");
      const exec = cp.execFile;
      cp.execFile = (exe,args,opts,callback) => {
        if (!opts.env?.FOTOGRAMA_CLIP_FILE) return exec(exe,args,opts,callback);
        global.copyPath = opts.env.FOTOGRAMA_CLIP_FILE;
        const write = "[System.Windows.Forms.Clipboard]::SetDataObject($item, $true, 10, 100)";
        const check = `
          if ($item.GetFileDropList()[0] -ne $file) { throw 'Missing file' }
          $actual = $item.GetData('image/gif').ToArray()
          if ([Convert]::ToBase64String($actual) -ne [Convert]::ToBase64String([IO.File]::ReadAllBytes($file))) { throw 'Incorrect GIF stream' }
        `;
        if (!args.at(-1).includes(write)) throw Error("Unexpected adapter");
        args[args.length-1] = args.at(-1).replace(write,check);
        return exec(exe,args,opts,callback);
      };
    }, {temp,output});
    await edit(page);
    const dir = path.join(temp,"Fotograma-Clipboard");
    await fs.mkdir(dir,{recursive:true});
    const expired = path.join(dir,"Fotograma-00000000-0000-0000-0000-000000000000.gif");
    await fs.writeFile(expired,"test");
    await fs.utimes(expired,1,1);
    await fs.writeFile(path.join(dir,"keep.gif"),"untouched");
    await page.click("#copy");
    await page.waitForSelector("#status:text('GIF copiado.')");
    await assert.rejects(fs.access(expired),{code:"ENOENT"});
    assert.equal(await fs.readFile(path.join(dir,"keep.gif"),"utf8"),"untouched");
    const file = await app.evaluate(() => global.copyPath);
    const copied = await fs.readFile(file);
    await page.keyboard.press("Control+c");
    await page.waitForFunction(() => !document.getElementById("copy").disabled);
    const replacement = await app.evaluate(() => global.copyPath);
    assert.notEqual(replacement,file);
    await assert.rejects(fs.access(file),{code:"ENOENT"});
    await page.click("#save");
    await page.waitForSelector("#status:text('GIF salvo.')");
    assert.deepEqual(copied,await fs.readFile(output));
    assert.deepEqual(copied,await fs.readFile(replacement));
  } finally {
    await app.close();
  }
}

async function browser() {
  const edge = await chromium.launch({channel:"msedge",headless:true});
  try {
    const page = await edge.newPage();
    await page.goto(pathToFileURL(path.resolve("Fotograma.html")).href);
    await page.evaluate(() => {
      navigator.clipboard.write = async ([item]) => {
        const type = item.types[0];
        const blob = await item.getType(type);
        if (type === "text/html") {
          const doc = new DOMParser().parseFromString(await blob.text(),"text/html");
          const url = doc.querySelector("img").getAttribute("src");
          if (!url.startsWith("data:image/gif;base64,")) throw Error("Missing GIF");
          window.gif = url.split(",")[1];
        } else if (type === "image/gif") {
          window.gif = btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
        }
      };
    });
    await edit(page);
    await page.click("#copy");
    await page.waitForSelector("#status:text('GIF copiado')");
    assert(await page.evaluate(() => !!window.gif));
    const discard = page.waitForEvent("dialog");
    const opening = page.click("#record");
    await (await discard).dismiss();
    await opening;
    const pending = page.waitForEvent("download");
    await page.click("#save");
    const saved = await fs.readFile(await (await pending).path());
    assert.deepEqual(Buffer.from(await page.evaluate(() => window.gif),"base64"),saved);
    await page.evaluate(() => {
      navigator.clipboard.write = async () => { throw new Error("Denied"); };
    });
    await page.click("#copy");
    await page.waitForSelector("#status:text('Não foi possível copiar')");
    assert(await page.isEnabled("#save"));
  } finally {
    await edge.close();
  }
}

(async()=>{
  const temp = await fs.mkdtemp(path.join(os.tmpdir(),"fotograma-copy-"));
  await windows(temp);
  await browser();
  console.log("OK: clipboard file and GIF data match export, shortcut, browser and denied permission.");
})();
