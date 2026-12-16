const { _electron } = require("playwright-core");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");

(async () => {
  const app = await _electron.launch({ args: ["."], timeout: 25000 });
  const output = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "capture-")), "crop.gif");
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(12000);
    page.on("pageerror", console.error);
    page.on("console", msg => { if (msg.type() === "error") console.error(msg.text()); });
    await page.waitForSelector(".tile");
    await page.selectOption("#language", "en");
    await app.evaluate(async ({ BrowserWindow, desktopCapturer, dialog }, filePath) => {
      const editor = BrowserWindow.getAllWindows()[0];
      const target = new BrowserWindow({ width: 400, height: 300, frame: false });
      await target.loadURL("data:text/html," + encodeURIComponent(
        "<title>Crop test</title><style>body{background:linear-gradient(to right,blue 50%,red 50%)}</style>"));
      const getSources = desktopCapturer.getSources.bind(desktopCapturer);
      desktopCapturer.getSources = async (opts) =>
        (await getSources({...opts, types:["window"]})).filter(source => source.id === target.getMediaSourceId());
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
      dialog.showMessageBoxSync = () => 1;
      editor.focus();
    }, output);
    await page.click("#record");
    await page.click("#sources button");
    await page.waitForSelector("#setup:visible");
    await page.keyboard.press("Escape");
    await page.waitForSelector("#recorder", {state:"hidden"});
    assert.match(await page.title(), /Veleiro/);
    await page.click("#record");
    await page.click("#sources button");
    await page.waitForSelector("#setup:visible");
    const rect = await page.locator("#preview").boundingBox();
    await page.mouse.move(rect.x + rect.width * .9, rect.y + rect.height * .8);
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width * .6, rect.y + rect.height * .2);
    await page.mouse.up();
    const dimensions = await page.innerText("#dimensions");
    await page.selectOption("#seconds","3");
    await page.click("#startCapture");
    await page.waitForSelector("#name:text('Recording.gif')");
    const verify = async () => {
      const result = await page.locator("#screen").evaluate(canvas => ({
        size: canvas.width + " × " + canvas.height + " px",
        color: Array.from(canvas.getContext("2d").getImageData(2,2,1,1).data),
      }));
      assert.equal(result.size, dimensions);
      // Screen capture converts through YUV, which can shift RGB slightly.
      const [r,g,b,a] = result.color;
      assert(r > 245 && g < 10 && b < 10 && a === 255);
      assert((await page.locator(".tile").count()) >= 20);
      return result;
    };
    const original = await verify();
    await page.click("#save");
    await page.waitForSelector("#status:text('GIF saved')");
    await page.setInputFiles("#file", output);
    await page.waitForSelector("#name:text('crop.gif')");
    assert.deepEqual(await verify(),original);
    console.log("OK: window capture, cancel, crop, auto-stop, save and reopen.");
  } finally {
    await app.close();
  }
})();
