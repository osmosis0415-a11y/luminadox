const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
(async()=>{
 const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
 let browser;
 try{
  const base='http://127.0.0.1:8765/';
  for(let i=0;i<50;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
  browser=await chromium.launch({headless:true});
  for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
   const context=await browser.newContext({viewport,serviceWorkers:'block'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base,{waitUntil:'domcontentloaded'});
   assert(await page.getByRole('heading',{name:'Your workspace'}).isVisible());
   await page.goto(base+'studio.html?workspace=security#diagnostics',{waitUntil:'domcontentloaded'});
   await page.locator('#diagRun').click();
   await page.waitForFunction(()=>document.querySelector('#diagOutput')?.textContent.includes('storageWritable'));
   assert.equal(JSON.parse(await page.locator('#diagOutput').textContent()).storageWritable,true);
   await page.goto(base+'studio.html?workspace=research',{waitUntil:'domcontentloaded'});
   assert(await page.locator('#protocol').isVisible());
   assert.deepEqual(errors,[]);
   await context.close();
  }
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
