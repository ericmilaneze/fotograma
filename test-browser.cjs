const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
(async()=>{
const b=await chromium.launch({channel:"msedge",headless:true});
try{
 const p=await b.newPage({locale:"pt-BR",viewport:{width:900,height:650}});
 p.setDefaultTimeout(7000);
 await p.goto(require("node:url").pathToFileURL(require("node:path").resolve("Fotograma.html")).href);
 await p.waitForSelector(".tile");
 await p.evaluate(()=>{
 navigator.mediaDevices.getDisplayMedia=async()=>{
 const canvas=document.createElement("canvas");
 canvas.width=1920;canvas.height=1080;
 const ctx=canvas.getContext("2d");
 let i=0;
 setInterval(()=>{ctx.fillStyle=i++%4?"blue":"red";ctx.fillRect(0,0,1920,1080)},50);
 window.testStream=canvas.captureStream(20);
 return window.testStream;
 };
 });
 await p.click("#record");
 await p.waitForSelector("#setup:visible");
 assert.equal(await p.innerText("#dimensions"),"1280 × 720 px");
 const box=await p.locator("#preview").boundingBox();
 assert(Math.abs(box.width/box.height-16/9)<.01);
 await p.click("#startCapture");
 await p.waitForSelector("#stopCapture:visible");
 await p.waitForTimeout(850);
 await p.click("#stopCapture");
 await p.waitForSelector("#name:text('Gravação.gif')");
 assert.equal(await p.evaluate(()=>testStream.getVideoTracks()[0].readyState),"ended");
 assert(await p.locator(".tile").count()>=4);
 console.log("OK Edge, simulated video, scaling, early stop, track released");
}finally{await b.close()}
})();
