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
  args:packaged?[input]:['.',input],
  timeout:process.env.CI === 'true' ? 60_000 : 25_000
 });
 try{
  const p=await app.firstWindow();
  p.setDefaultTimeout(6000);
  p.on('pageerror',console.error);
  await p.waitForSelector('.tile');
  assert.equal(await p.innerText('#version'),'v'+require('./package.json').version);
  await p.selectOption('#language','en');
  assert.equal(await p.innerText('#open'),'Open GIF');
  assert.equal(await p.innerText('#diff'),'Distinct');
  await p.selectOption('#language','pt-BR');
  assert.equal(await p.innerText('#open'),'Abrir GIF');
  assert.equal(await p.title(),'Animação teste.gif | Fotograma');
  assert.equal(await p.locator('.tile').count(),4);
  const exportSize=async()=>{
   await p.waitForSelector('#exportSize[title$=" bytes"]');
   assert.match(await p.innerText('#save'),/^Salvar GIF · [\d.,]+ (B|KB|MB)$/);
   const save=await p.locator('#save').boundingBox();
   const copy=await p.locator('#copy').boundingBox();
   assert.equal(save.y,copy.y);
   assert.equal(save.height,copy.height);
   return Number((await p.getAttribute('#exportSize','title')).replace(/\D/g,''));
  };
  const fullSize=await exportSize();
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
  assert(await exportSize()<fullSize);
  await p.click('#all');
  assert.equal(await exportSize(),fullSize);
  await p.click('.tile input[type=checkbox] >> nth=1');
  await p.click('.tile canvas >> nth=2',{modifiers:['Shift']});
  assert.equal(await p.locator('#viewer[open]').count(),0);
  await p.click('#remove');assert.equal(await p.locator('.tile').count(),2);
  const editedSize=await exportSize();
  assert(editedSize<fullSize);
  await app.evaluate(({dialog},filePath)=>{
   dialog.showSaveDialog=async()=>({canceled:false,filePath});
   dialog.showMessageBoxSync=()=>1;
  },output);
  await p.click('#save');await p.waitForSelector('#status:text("GIF salvo.")');
  assert.equal(fs.readFileSync(output).subarray(0,6).toString(),'GIF89a');
  assert.equal(fs.statSync(output).size,editedSize);
  await p.setInputFiles('#file',output);
  await p.waitForSelector('#name:text("editado.gif")');
  assert.equal(await p.locator('.tile').count(),2);
  await p.setInputFiles('#file',input);
  await p.waitForSelector('.tile >> nth=3');
  const durations=()=>p.locator('.tile .duration').evaluateAll(nodes=>nodes.map(n=>Number(n.value)));
  const original=await durations();
  await p.click('#diff');
  await p.fill('#limit','5');await p.press('#limit','Tab');
  assert.equal(await p.locator('.tile').count(),2);
  const saveCopy=async name=>{
   const expected=await exportSize();
   const file=path.join(temp,name);
   await app.evaluate(({dialog},filePath)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath})},file);
   await p.click('#save');
   await p.waitForFunction(()=>!document.querySelector('#save').disabled);
   assert(fs.existsSync(file));
   assert.equal(fs.statSync(file).size,expected);
   return file;
  };
  const filtered=await saveCopy('filtrado.gif');
  await p.click('#all');assert.deepEqual(await durations(),original);
  await p.fill('#general','250');await p.click('#applyTime');
  assert.deepEqual(await durations(),[250,250,250,250]);
  const last=p.locator('.tile .duration').last();
  await last.fill('710');await last.press('Enter');
  assert.deepEqual(await durations(),[250,250,250,710]);
  await p.click('#restoreTime');assert.deepEqual(await durations(),original);
  await p.click('#undo');assert.deepEqual(await durations(),[250,250,250,710]);
  await p.click('#diff');assert.deepEqual(await durations(),[250,710]);
  const timed=await saveCopy('tempos.gif');
  await p.selectOption('#language','en');
  assert.deepEqual(await durations(),[250,710]);
  assert.match(await p.innerText('#info'),/· 2 frames ·/);
  assert.match(await p.innerText('#save'),/^Save GIF · [\d.,]+ (B|KB|MB)$/);
  await p.selectOption('#language','pt-BR');
  await p.setInputFiles('#file',filtered);
  await p.waitForSelector('#name:text("filtrado.gif")');
  assert.deepEqual(await durations(),[original[0],original[3]]);
  await p.setInputFiles('#file',timed);
  await p.waitForSelector('#name:text("tempos.gif")');
  assert.deepEqual(await durations(),[250,710]);
  console.log('OK: abertura, zoom, setas, filtro, seleção, exclusão, exportação e reabertura.');
 }finally{
  await app.evaluate(({dialog})=>{dialog.showMessageBoxSync=()=>1});
  await app.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
