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
  for(const viewport of [{width:390,height:844},{width:600,height:800},{width:820,height:1180},{width:1440,height:900}]){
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
   await page.goto(base+'slides.html?deck=skin-seminar',{waitUntil:'domcontentloaded'});
   await page.locator('#slide-list li').first().waitFor();
   assert.equal(await page.locator('#slide-list li').count(),30);
   await page.locator('details').filter({hasText:'Presentation Import Hub'}).locator('summary').click();
   await page.locator('#hubSource').fill('https://example.com/test');
   await page.locator('#hubOpen').click();
   assert.match(await page.locator('#hubStatus').textContent(),/SlideShare/);
   await page.locator('#hubSource').fill('https://www.slideshare.net/example');
   await page.locator('#hubCredit').fill('Synthetic reference');
   await page.locator('#hubCite').click();
   assert.match(await page.locator('#notes').inputValue(),/Synthetic reference/);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.match(await page.locator('#notes').inputValue(),/Synthetic reference/);
   if(viewport.width===1440){
    const backupPromise=page.waitForEvent('download');
    await page.locator('#backup').click();
    const backup=await backupPromise;
    const fs=require('node:fs');
    const saved=JSON.parse(fs.readFileSync(await backup.path(),'utf8'));
    assert.equal(saved.slides.length,30);
    const exportPromise=page.waitForEvent('download',{timeout:60000});
    await page.locator('#export').click();
    const exported=await exportPromise;
    const path=await exported.path();
    const bytes=fs.readFileSync(path);
    assert.equal(bytes.subarray(0,2).toString(),'PK');
    const {execFileSync}=require('node:child_process');
    execFileSync('python3',['-c','import zipfile,sys,xml.etree.ElementTree as E; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; names=z.namelist(); assert "ppt/presentation.xml" in names; assert sum(n.startswith("ppt/slides/slide") and n.endswith(".xml") for n in names)==30; [E.fromstring(z.read(n)) for n in names if n.endswith((".xml",".rels"))]',path]);
    await page.locator('#pptx-import').setInputFiles({name:'seminar.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer:bytes});
    await page.waitForURL(url=>url.searchParams.get('deck')!=='skin-seminar');
    await page.locator('#slide-list li').first().waitFor();
    assert.equal(await page.locator('#slide-list li').count(),30);
   }
   assert.deepEqual(errors,[]);
   if(viewport.width===1440){
    await page.goto(base+'clinical-research.html');
    await page.locator('#project').fill('synthetic-qa');
    await page.locator('#password').fill('synthetic-test-passphrase');
    await page.locator('#unlock').click();
    await page.locator('#work').waitFor({state:'visible'});
    await page.getByText('Advanced variable format',{exact:true}).click();
    await page.locator('#dictionary').waitFor({state:'visible'});
    await page.locator('#dictionary').fill(JSON.stringify([{key:'age',label:'Age',type:'number',min:18,max:100,required:true}]));
    await page.locator('#schema').click();
    await page.waitForFunction(()=>!document.querySelector('#schema').disabled);
    await page.getByText('Paste AI-extracted JSON',{exact:true}).click();
    await page.locator('#incoming').fill(JSON.stringify([{studyId:'TEST-001',visit:'baseline',values:{age:35}}]));
    await page.locator('#preview').click();
    await page.locator('#verified').check();
    await page.locator('#reviewer').fill('QA');
    await page.locator('#approve').click();
    await page.locator('#chart').getByText('TEST-001').waitFor();
    const stored=await page.evaluate(()=>localStorage.getItem('lumina-clinical-v1:synthetic-qa'));
    assert(!stored.includes('TEST-001'));
    await page.locator('#lock').click();
    await page.locator('#password').fill('synthetic-test-passphrase');
    await page.locator('#unlock').click();
    await page.locator('#chart').getByText('TEST-001').waitFor();
    assert.deepEqual(errors,[]);
   }
   await page.goto(base+'my-thesis.html');
   await page.locator('#thesisName').fill('Synthetic project QA');
   await page.locator('#openPlan').click();
   await page.locator('#mpDiscipline').fill('Dermatology');
   await page.locator('#mpQuestion').fill('Synthetic research question');
   await page.locator('#mpSave').click();
   assert.match(await page.locator('#mpStatus').textContent(),/Saved/);
   await page.getByText('Check topic feasibility and budget',{exact:true}).click();
   await page.locator('#feCalculate').click();
   assert.match(await page.locator('#feOutput').textContent(),/142; recruitment months: 5/);
   await page.locator('#chapterText').fill('Synthetic introduction');
   await page.locator('#chapter').selectOption('Results');
   await page.locator('#chapter').selectOption('Introduction');
   assert.equal(await page.locator('#chapterText').inputValue(),'Synthetic introduction');
   await page.reload();
   await page.locator('#resumePlan').click();
   assert.equal(await page.locator('#mpQuestion').inputValue(),'Synthetic research question');
   assert.deepEqual(errors,[]);
   await context.close();
  }
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
