const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { pathToFileURL } = require("node:url");

// Inspect the exported GIF, including local color tables on subsequent frames.
function inspect(bytes, colors) {
  assert.equal(bytes.toString("ascii", 0, 6), "GIF89a");
  const size = flags => flags & 128 ? 2 << (flags & 7) : 0;
  const global = size(bytes[10]);
  assert.equal(global, colors);
  let offset = 13 + 3 * global, frames = 0, duration = 0;
  while (bytes[offset] !== 0x3b) {
    const type = bytes[offset++];
    if (type === 0x21) {
      if (bytes[offset++] === 0xf9) duration += bytes.readUInt16LE(offset + 2) * 10;
    } else {
      assert.equal(type, 0x2c);
      const local = size(bytes[offset + 8]);
      assert((local || global) <= colors);
      offset += 10 + 3 * local;
      frames++;
    }
    while (bytes[offset]) offset += 1 + bytes[offset];
    offset++;
  }
  return { frames, duration };
}

(async () => {
  const browser = await chromium.launch({channel:"msedge", headless:true});
  try {
    const page = await browser.newPage({viewport:{width:900,height:650}});
    page.setDefaultTimeout(12000);
    await page.goto(pathToFileURL(require("node:path").resolve("Fotograma.html")).href);
    await page.waitForSelector(".tile");
    await page.selectOption("#language","pt-BR");
    assert.equal((await page.locator("#save").boundingBox()).y,
      (await page.locator("#copy").boundingBox()).y);
    await page.selectOption("#language","en");
    await page.evaluate(() => {
      navigator.mediaDevices.getDisplayMedia = async () => {
        const canvas = document.createElement("canvas");
        canvas.width=window.sourceCanvas ? 640 : 1920;
        canvas.height=window.sourceCanvas ? 360 : 1080;
        const ctx=canvas.getContext("2d");
        const gradient=ctx.createLinearGradient(0,0,canvas.width,0);
        gradient.addColorStop(0,"black");
        gradient.addColorStop(.5,"red");
        gradient.addColorStop(1,"white");
        ctx.fillStyle=gradient;
        const stream=canvas.captureStream(30);
        ctx.fillRect(0,0,canvas.width,canvas.height);
        window.sourceCanvas=canvas;
        return stream;
      };
    });
    await page.click("#record");
    await page.waitForSelector("#setup:visible");
    assert.equal(await page.inputValue("#fps"),"10");
    assert.equal(await page.inputValue("#resolution"),"720");
    assert.equal(await page.inputValue("#quality"),"256");
    assert.equal(await page.innerText("#quality option:checked"),"High · 256 colors");
    for(const [resolution,size] of Object.entries({
      original:"1920 × 1080", half:"960 × 540",1080:"1920 × 1080",
      720:"1280 × 720",480:"853 × 480",360:"640 × 360",
    })) {
      await page.selectOption("#resolution",resolution);
      assert.equal(await page.innerText("#dimensions"),size+" px");
    }
    await page.selectOption("#seconds","3");
    await page.selectOption("#fps","30");
    await page.selectOption("#resolution","1080");
    await page.waitForSelector("#rateHint:visible");
    await page.selectOption("#resolution","360");
    await page.waitForSelector("#rateHint",{state:"hidden"});
    await page.selectOption("#quality","64");
    await page.selectOption("#fps","5");
    await page.evaluate(() => {
      const label = document.getElementById("exportSize");
      window.sizeLabels = [];
      window.saveWidths = new Set();
      new MutationObserver(() => {
        window.sizeLabels.push(label.textContent);
        window.saveWidths.add(document.getElementById("save").offsetWidth);
      })
        .observe(label, {subtree:true, childList:true, characterData:true});
    });
    await page.click("#startCapture");
    await page.waitForSelector("#name:text('Recording.gif')");
    await page.waitForSelector('#exportSize[title$=" bytes"]');
    const labels = await page.evaluate(() => window.sizeLabels);
    assert.equal(await page.evaluate(() => window.saveWidths.size),1);
    assert(labels.includes("…"), labels.join(", "));
    assert(labels.some(label => /^~[\d.,]+ KB$/.test(label)), labels.join(", "));
    const expectedSize=Number((await page.getAttribute("#exportSize","title")).replace(/\D/g,""));
    assert.match(await page.innerText("#save"),/^Save GIF · [\d.,]+ KB$/);
    const download=page.waitForEvent("download");
    await page.click("#save");
    const bytes=await readFile(await (await download).path());
    assert.equal(bytes.length,expectedSize);
    assert.equal(bytes.readUInt16LE(6),640);
    assert.equal(bytes.readUInt16LE(8),360);
    const {frames,duration}=inspect(bytes,64);
    assert(frames>=14 && frames<=15,String(frames));
    assert(Math.abs(duration-3000)<150,String(duration));
    await page.click("#record");
    await page.waitForSelector("#setup:visible");
    await page.selectOption("#resolution","half");
    await page.selectOption("#quality","128");
    await page.selectOption("#fps","30");
    await page.selectOption("#seconds","3");
    await page.click("#startCapture");
    await page.waitForSelector("#recorder",{state:"hidden"});
    const fastDownload=page.waitForEvent("download");
    await page.click("#save");
    const fastBytes=await readFile(await (await fastDownload).path());
    assert.equal(fastBytes.readUInt16LE(6),320);
    assert.equal(fastBytes.readUInt16LE(8),180);
    const fast=inspect(fastBytes,128);
    assert(fast.frames>=80 && fast.frames<=90,String(fast.frames));
    assert(Math.abs(fast.duration-3000)<100,String(fast.duration));
    console.log("OK: recording settings, frame rate, GIF dimensions, timing and palettes.");
  } finally {
    await browser.close();
  }
})();
