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
    const timedBar = app.waitForEvent("window", {timeout:10000});
    await page.click("#startCapture");
    const controls = await timedBar;
    await controls.waitForSelector("#pause:text('Pause')", {timeout:6000});
    await app.evaluate(({ BrowserWindow }) => {
      const all = BrowserWindow.getAllWindows();
      const target = all.find(win => win.getTitle() === "Crop test");
      const bar = all.find(win => win.webContents.getURL().includes("toolbar.html"));
      const { x, y } = target.getBounds();
      // Place the toolbar across the red part of the captured test window.
      bar.setPosition(x + 100, y + 120);
    });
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
    const clean = await page.evaluate(async base64 => {
      const decoder = new ImageDecoder({
        type: "image/gif", data: Uint8Array.from(atob(base64), c => c.charCodeAt(0)),
      });
      await decoder.tracks.ready;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d",{willReadFrequently:true});
      try {
        for (let i=0;i<decoder.tracks.selectedTrack.frameCount;i++) {
          const {image} = await decoder.decode({frameIndex:i});
          canvas.width=image.displayWidth;
          canvas.height=image.displayHeight;
          ctx.drawImage(image,0,0);
          image.close();
          const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
          for (let p=0;p<pixels.length;p+=4) {
            if (pixels[p]<245 || pixels[p+1]>10 || pixels[p+2]>10 || pixels[p+3]!==255) return false;
          }
        }
        return true;
      } finally { decoder.close(); }
    },fs.readFileSync(output).toString("base64"));
    assert(clean,"The saved red crop must contain no toolbar pixels");
    await page.setInputFiles("#file", output);
    await page.waitForSelector("#name:text('crop.gif')");
    assert.deepEqual(await verify(),original);
    await page.click("#record");
    await page.click("#sources button");
    await page.waitForSelector("#setup:visible");
    await page.selectOption("#seconds","0");
    const barOpened = app.waitForEvent("window", {timeout:10000});
    await page.click("#startCapture");
    const bar = await barOpened;
    bar.setDefaultTimeout(6000);
    await bar.waitForSelector("#pause:text('Pause')");
    await bar.waitForSelector("output:text('00:01')");
    await bar.click("#pause");
    await bar.waitForSelector("#pause:text('Resume')");
    await bar.waitForTimeout(1300);
    await bar.click("#stop");
    await page.waitForSelector("#name:text('Recording.gif')");
    const duration = await page.locator(".tile .duration").evaluateAll(nodes =>
      nodes.reduce((sum,n) => sum + Number(n.value),0));
    assert(duration >= 900 && duration < 2200, "stop during pause: " + duration);
    assert(bar.isClosed());
    console.log("OK: window capture, cancel, crop, auto-stop, save and reopen.");
  } finally {
    await app.close();
  }
})();
