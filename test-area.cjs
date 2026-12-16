const { _electron } = require("playwright-core");
const assert = require("node:assert/strict");

(async () => {
  const packaged = process.argv[2];
  const app = await _electron.launch({
    executablePath: packaged
      ? require("node:path").resolve(packaged)
      : require("electron"),
    args: packaged ? [] : ["."],
    timeout: 25000,
  });
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(10000);
    await page.waitForSelector(".tile");
    await page.selectOption("#language", "pt-BR");
    await app.evaluate(
      ({ desktopCapturer, screen, nativeImage, globalShortcut, dialog }) => {
        desktopCapturer.getSources = async () => [
          {
            id: "screen:test",
            display_id: String(screen.getPrimaryDisplay().id),
            name: "Test",
            thumbnail: nativeImage.createEmpty(),
          },
        ];
        dialog.showMessageBoxSync = () => 1;
        globalShortcut.register = (key, fn) => {
          global.testShortcut = { key, fn };
          return true;
        };
        globalShortcut.unregister = () => {
          global.testShortcut = null;
        };
      },
    );
    await page.evaluate(() => {
      navigator.mediaDevices.getDisplayMedia = async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 800;
        canvas.height = 600;
        const ctx = canvas.getContext("2d");
        setInterval(() => {
          ctx.fillStyle = "blue";
          ctx.fillRect(0, 0, 800, 600);
          ctx.fillStyle = "red";
          ctx.fillRect(400, 0, 400, 600);
        }, 50);
        window.testStream = canvas.captureStream(20);
        return window.testStream;
      };
    });
    await page.click("#record");
    const opened = app.waitForEvent("window", { timeout: 10000 });
    await page.click("#sources button");
    const overlay = await opened;
    await overlay.waitForSelector("output", { timeout: 5000 });
    const { width, height } = await overlay.locator("body").boundingBox();
    await overlay.mouse.move(width * 0.9, height * 0.8);
    await overlay.mouse.down();
    await overlay.mouse.move(width * 0.6, height * 0.2);
    await overlay.waitForSelector("#box:visible", { timeout: 5000 });
    await overlay.mouse.up();
    const initial = await overlay.locator("#box").boundingBox();
    const drag = async (selector, dx, dy) => {
      const b = await overlay.locator(selector).boundingBox();
      const x = b.x + b.width/2, y = b.y + b.height/2;
      await overlay.mouse.move(x,y);
      await overlay.mouse.down();
      await overlay.mouse.move(x+dx,y+dy,{steps:4});
      await overlay.mouse.up();
      return overlay.locator("#box").boundingBox();
    };
    const moved = await drag("#box", -width*.1, 0);
    assert(Math.abs(moved.x - initial.x + width*.1) < width/400);
    assert.equal(moved.width, initial.width);
    const resized = await drag('[data-edge="nw"]', width*.1, height*.1);
    assert(resized.width < moved.width && resized.height < moved.height);
    await drag('[data-edge="e"]', width*.1, 0);
    await drag('[data-edge="n"]', 0, -height*.1);
    await overlay.click("#confirm");
    await page.waitForSelector("#setup:visible");
    const dimensions = await page.innerText("#dimensions");
    const [w, h] = dimensions.match(/\d+/g).map(Number);
    assert(Math.abs(w - 240) <= 2 && Math.abs(h - 360) <= 2, dimensions);
    const reopened = app.waitForEvent("window", { timeout: 10000 });
    await page.click("#pickArea");
    const again = await reopened;
    await again.waitForSelector("output", { timeout: 5000 });
    await again.waitForSelector("#box:visible", {timeout: 5000});
    const restored = await again.locator("#box").boundingBox();
    assert(Math.abs(restored.width - initial.width) < width/300);
    await again.mouse.move(width*.75,height*.5);
    await again.mouse.down();
    await again.mouse.move(width*.25,height*.3);
    await again.mouse.up();
    await again.keyboard.press("Escape");
    await page.waitForFunction(() => !document.hidden);
    assert.equal(await page.innerText("#dimensions"), dimensions);
    assert.equal(await page.inputValue("#seconds"), "0");
    const barOpened = app.waitForEvent("window", { timeout: 10000 });
    await page.click("#startCapture");
    const bar = await barOpened;
    bar.setDefaultTimeout(6000);
    await page.waitForFunction(
      () => !document.getElementById("stopCapture").hidden,
      null,
      { polling: 100 },
    );
    await bar.waitForSelector("#pause:text('Pausar')");
    const info = await app.evaluate(({ BrowserWindow, screen }) => {
      const win = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("toolbar.html"));
      return {
        handle: win.getNativeWindowHandle().readBigUInt64LE().toString(),
        display: screen.getPrimaryDisplay().bounds,
        bounds: win.getBounds(),
      };
    });
    const { display, bounds } = info;
    assert(bounds.x + bounds.width <= display.x + display.width * .6 ||
      bounds.x >= display.x + display.width * .9 ||
      bounds.y + bounds.height <= display.y + display.height * .2 ||
      bounds.y >= display.y + display.height * .8);
    // Ask Windows for the actual capture policy without taking a screenshot.
    const affinity = require("node:child_process").execFileSync("powershell.exe", [
      "-NoProfile", "-Command",
      `Add-Type -Namespace Native -Name Window -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool GetWindowDisplayAffinity(System.IntPtr window, out uint affinity);'
       [uint32]$value = 0
       if (![Native.Window]::GetWindowDisplayAffinity([IntPtr]${info.handle}, [ref]$value)) { throw 'GetWindowDisplayAffinity failed' }
       $value`,
    ], {encoding:"utf8",windowsHide:true});
    assert.equal(Number(affinity), 0x11, "WDA_EXCLUDEFROMCAPTURE");
    await bar.click("#pause");
    await bar.waitForSelector("#pause:text('Retomar')");
    const frozen = await bar.innerText("output");
    await bar.waitForTimeout(1250);
    assert.equal(await bar.innerText("output"), frozen);
    await bar.click("#pause");
    await bar.waitForSelector("#pause:text('Pausar')");
    await bar.waitForFunction(value => document.querySelector("output").innerText !== value, frozen);
    await page.waitForTimeout(600);
    const key = await app.evaluate(() => {
      const { key, fn } = global.testShortcut;
      fn();
      return key;
    });
    assert.equal(key, "Ctrl+Shift+F9");
    await page.waitForSelector("#name:text('Gravação.gif')");
    assert(bar.isClosed());
    const delays = await page.locator(".tile .duration").evaluateAll(nodes => nodes.map(n => Number(n.value)));
    assert(Math.max(...delays) < 1000, "paused time must not lengthen any frame");
    assert.equal(await app.evaluate(() => global.testShortcut), null);
    assert.equal(
      await page.evaluate(
        () => window.testStream.getVideoTracks()[0].readyState,
      ),
      "ended",
    );
    assert((await page.locator(".tile").count()) > 1);
    const pixel = await page.evaluate(() =>
      Array.from(
        document
          .getElementById("screen")
          .getContext("2d")
          .getImageData(2, 2, 1, 1).data,
      ),
    );
    assert(pixel[0] > 240 && pixel[2] < 10);
    console.log(
      "OK: desktop area selection, Esc, manual stop and shortcut cleanup.",
    );
  } finally {
    await app.close();
  }
})();
