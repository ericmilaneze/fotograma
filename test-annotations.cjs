const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { GIFEncoder } = require("gifenc");

(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 650 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve("Fotograma.html")).href);
    await page.waitForSelector(".tile");
    await page.selectOption("#language", "en");
    const click = selector => page.click(selector);
    const tool = name => click('[data-tool="' + name + '"]');
    const pixel = (x,y,id="large") => page.evaluate(([x,y,id]) =>
      Array.from(document.getElementById(id).getContext("2d").getImageData(x,y,1,1).data), [x,y,id]);
    const drag = async (x,y,u,v) => {
      const box = await page.locator("#large").boundingBox();
      const move = (a,b) => page.mouse.move(box.x+a*box.width/240,box.y+b*box.height/120);
      await move(x,y);
      await page.mouse.down();
      await move(u,v);
      await page.mouse.up();
    };
    await page.locator(".tile input[type=checkbox]").nth(2).click();
    await page.locator(".tile input[type=checkbox]").first().click({modifiers:["Shift"]});
    await click("#annotate");
    assert.equal(await page.getAttribute("#toggleTools","aria-pressed"),"true");
    const red=[255,64,64,255];
    await drag(60,40,10,10);
    assert.deepEqual(await pixel(30,10),red);
    await drag(30,20,40,30);
    assert.deepEqual(await pixel(40,20),red);
    await drag(70,50,90,60);
    assert.deepEqual(await pixel(90,40),red);
    await page.fill("#weight","6");
    await page.keyboard.press("Enter");
    await page.locator("#ink").evaluate(el=>{
      el.value="#ff00ff";
      el.dispatchEvent(new Event("change"));
    });
    const pink=[255,0,255,255];
    assert.deepEqual(await pixel(40,22),pink);
    await click("#copySelected");
    await click("#forward");
    assert.deepEqual(await pixel(40,22),pink);
    await page.keyboard.press("Control+z");
    await click("#forward");
    assert.notDeepEqual(await pixel(40,22),pink);
    await click("#back");
    await drag(40,20,40,20);
    await click("#copySelected");
    await click("#forward");
    await drag(40,20,40,20);
    await page.keyboard.press("Delete");
    assert.notDeepEqual(await pixel(40,22),pink);
    await click("#back");
    assert.deepEqual(await pixel(40,22),pink);
    await click("#undoMark");
    await click("#back");
    await tool("circle");
    await drag(100,10,140,50);
    assert.deepEqual(await pixel(120,10),pink);
    await tool("arrow");
    await drag(150,30,210,30);
    assert.deepEqual(await pixel(180,30),pink);
    assert.deepEqual(await pixel(193,39),pink);
    await tool("line");
    await drag(10,100,80,100);
    assert.deepEqual(await pixel(40,100),pink);
    await click("#copyAll");
    await click("#back");
    assert.deepEqual(await pixel(40,100),pink);
    await click("#forward");
    await tool("text");
    await drag(100,70,100,70);
    assert.equal(await page.evaluate(()=>document.activeElement.id),"captionText");
    await page.keyboard.type("GIF");
    await page.keyboard.press("Enter");
    const hasText = () => page.evaluate(()=>{
      const data=document.querySelector("#large").getContext("2d").getImageData(100,70,45,30).data;
      return new Uint32Array(data.buffer).includes(0xffff00ff);
    });
    assert(await hasText());
    await page.keyboard.press("Delete");
    assert(!(await hasText()));
    await page.keyboard.press("Control+z");
    assert(await hasText());
    await click("#closeZoom");
    assert.deepEqual(await pixel(40,22,"screen"),pink);
    await page.evaluate(()=>{
      navigator.clipboard.write=async ([item])=>{
        const type=item.types[0],blob=await item.getType(type);
        window.copied=type==="text/html" ? (await blob.text()).split("base64,")[1].split('"')[0] :
          btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
      };
    });
    await click("#copy");
    await page.waitForFunction(()=>window.copied);
    const pending=page.waitForEvent("download");
    await click("#save");
    const bytes=await readFile(await (await pending).path());
    assert.deepEqual(Buffer.from(await page.evaluate(()=>window.copied),"base64"),bytes);
    assert.equal(await page.getAttribute("#exportSize","title"),bytes.length.toLocaleString("en")+" bytes");
    await page.setInputFiles("#file",{name:"marks.gif",mimeType:"image/gif",buffer:bytes});
    await page.waitForSelector("#name:text('marks.gif')");
    for(let i=0;i<4;i++){
      assert.equal((await pixel(40,22,"screen")).join()===pink.join(),i<3);
      assert.deepEqual(await pixel(40,100,"screen"),pink);
      await click("#next");
    }
    const transparent=GIFEncoder();
    transparent.writeFrame(new Uint8Array(240*120),240,120,{
      palette:[[0,0,0],[255,255,255]], transparent:true
    });
    transparent.finish();
    await page.setInputFiles("#file",{name:"clear.gif",mimeType:"image/gif",buffer:Buffer.from(transparent.bytes())});
    await page.waitForSelector("#name:text('clear.gif')");
    const thumbAlpha=()=>page.locator(".tile canvas").evaluate(el=>
      el.getContext("2d").getImageData(140,70,1,1).data[3]);
    await click("#annotate");
    await tool("line");
    await drag(30,60,200,60);
    assert.equal(await thumbAlpha(),255);
    await click("#deleteMark");
    assert.equal(await thumbAlpha(),0);
    await click("#undoMark");
    assert.equal(await thumbAlpha(),255);
    assert.deepEqual(errors,[]);
    console.log("OK: annotations, range, undo, clipboard, size and reopened GIF.");
  } finally {
    await browser.close();
  }
})();
