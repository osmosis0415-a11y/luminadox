// Two separate browser processes stand in for presenter and audience devices,
// paired by the manual offer/answer exchange (no signalling server).
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
(async()=>{
 const server=spawn('python3',['-m','http.server','8766','--bind','127.0.0.1'],{stdio:'ignore'});
 const browsers=[];const errors=[];
 try{
  const base='http://127.0.0.1:8766/';
  for(let i=0;i<50;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
  const open=async(name,viewport)=>{const b=await chromium.launch({headless:true});browsers.push(b);const p=await (await b.newContext({viewport,serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(name+': '+e.message));return p;};
  const pres=await open('presenter',{width:1440,height:900}),aud=await open('audience',{width:1280,height:720});
  const synced=t=>aud.waitForFunction(t=>document.querySelector('#audience-slide h2')?.textContent===t,t,{timeout:15000});
  await pres.goto(base+'slides.html?deck=skin-seminar');
  await pres.locator('#slide-list li').first().waitFor();
  await pres.locator('#present').click();
  await aud.goto(base+'audience.html');
  assert(await aud.locator('#receiver-setup').isVisible());
  await pres.locator('#peer-panel summary').click();
  await pres.locator('#peer-offer').click();
  await pres.waitForFunction(()=>document.querySelector('#peer-offer-text').value.includes('a=candidate'),null,{timeout:20000});
  await aud.locator('#receiver-offer').fill(await pres.locator('#peer-offer-text').inputValue());
  await aud.locator('#receiver-answer').click();
  await aud.waitForFunction(()=>document.querySelector('#receiver-answer-text').value.includes('a=candidate'),null,{timeout:20000});
  await pres.locator('#peer-answer-text').fill(await aud.locator('#receiver-answer-text').inputValue());
  await pres.locator('#peer-connect').click();
  await synced(await pres.locator('#show-slide h2').textContent());
  await pres.locator('#next').click();
  await synced(await pres.locator('#show-slide h2').textContent());
  for(let i=0;i<10;i++)await pres.locator('#next').click();
  await synced(await pres.locator('#show-slide h2').textContent());
  await pres.locator('#pointer-toggle').click();
  await pres.locator('#show-slide').hover({position:{x:60,y:60}});
  await aud.locator('.cast-pointer').waitFor({state:'visible',timeout:15000});
  await pres.locator('#peer-close').click();
  await aud.locator('#receiver-setup').waitFor({state:'visible',timeout:15000});
  assert.deepEqual(errors,[]);
  console.log('PASS: two-device WebRTC pairing, slide sync, pointer and disconnect');
 }finally{for(const b of browsers)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exit(1);});
