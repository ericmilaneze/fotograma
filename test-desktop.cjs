const { _electron }=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'fotograma-'));
const input=path.join(temp,'Animação teste.gif'),output=path.join(temp,'editado.gif');
fs.copyFileSync('sample.gif',input);
(async()=>{
 const packaged=process.argv[2];
 const app=await _electron.launch({
  executablePath:packaged?path.resolve(packaged):require('electron'),
  args:packaged?[input]:['.',input],timeout:25000
 });
 try{
  const p=await app.firstWindow();
  p.setDefaultTimeout(6000);
  p.on('pageerror',console.error);
  await p.waitForSelector('.tile');
  assert.equal(await p.title(),'Animação teste.gif | Fotograma');
  assert.equal(await p.locator('.tile').count(),4);
  await p.click('#screen');
  await p.waitForSelector('#viewer[open]');
  const width=()=>p.locator('#large').evaluate(el=>el.clientWidth);
  const fit=await width();
  await p.click('#plus');assert(await width()>fit);
  await p.click('#actual');assert.equal(await width(),10);
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.innerText('#frameId'),'Quadro 2');
  await p.keyboard.press('Escape');
  await p.click('.tile canvas >> nth=3');
  assert.equal(await p.innerText('#frameId'),'Quadro 4');
  await p.click('#closeZoom');
  await p.click('#diff');assert.equal(await p.locator('.tile').count(),3);
  await p.click('#all');
  await p.click('.tile input >> nth=1');
  await p.click('.tile canvas >> nth=2',{modifiers:['Shift']});
  assert.equal(await p.locator('#viewer[open]').count(),0);
  await p.click('#remove');assert.equal(await p.locator('.tile').count(),2);
  await app.evaluate(({dialog},filePath)=>{
   dialog.showSaveDialog=async()=>({canceled:false,filePath});
   dialog.showMessageBoxSync=()=>1;
  },output);
  await p.click('#save');await p.waitForSelector('#status:text("GIF salvo.")');
  assert.equal(fs.readFileSync(output).subarray(0,6).toString(),'GIF89a');
  await p.setInputFiles('#file',output);
  await p.waitForSelector('#name:text("editado.gif")');
  assert.equal(await p.locator('.tile').count(),2);
  console.log('OK: abertura, zoom, setas, filtro, seleção, exclusão, exportação e reabertura.');
 }finally{
  await app.evaluate(({dialog})=>{dialog.showMessageBoxSync=()=>1});
  await app.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
