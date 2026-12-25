const fs=require('node:fs'),assert=require('node:assert/strict');
const path=require('node:path');
const pw=require(process.env.PW_MODULE||'playwright');
const html=require('../../build.cjs').build().html;
const js=fs.readFileSync(process.env.TV_REMOTE_JS || path.join(__dirname,'../app/assets/remote.js'),'utf8');
const {origin}=require('../app.example.json');
(async()=>{
 const browser=await pw.chromium.launch({executablePath:process.env.PW_EXE});
 try {
  for(const [width,height] of [[960,540],[1280,720],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height},timezoneId:'Europe/Copenhagen'});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   let refresh=false;
   await page.route('**/*',async r=>{
    const {pathname:p,origin:site}=new URL(r.request().url());
    if(site!==origin || r.request().method()!=='GET')return r.abort();
    if(p==='/familie')return r.fulfill({contentType:'text/html',body:html});
    if(p.endsWith('puls')){const reload=refresh;refresh=false;return r.fulfill({body:reload?'reload':'ok'})}
    if(p.endsWith('/lys')&&new URL(r.request().url()).searchParams.has('devices'))return r.fulfill({json:{ok:true,devices:Array.from({length:16},(_,i)=>({name:'Lampe '+(i+1),key:i.toString(16).padStart(24,'0'),online:true,kind:'light',control:'living'}))}});
    if(p.endsWith('madplan'))return r.fulfill({json:{days:{}}});
    if(p.endsWith('fotos'))return r.fulfill({json:{items:{}}});
    if(p.endsWith('kalender'))return r.fulfill({json:{mode:'titles',at:new Date().toISOString(),until:'2030-01-01',events:[]}});
    return r.fulfill({status:404,body:''});
   });
   await page.goto(origin+'/familie');
   await page.waitForSelector('#week .day',{timeout:5000});
   const start=async()=>assert.equal(await page.evaluate(js),true);
   await start();
   const cur=()=>page.evaluate(()=>{const e=familieTv.selected;return e.id||e.dataset.do||e.tagName});
   const key=async(...keys)=>{for(const k of keys)await page.evaluate(k=>familieTv.key(k),k);return cur()};
   assert.equal(await cur(),'daytab');
   await page.evaluate(()=>familieClockSpace(0,26));
   const last=await page.locator('#week .day').last().boundingBox();
   assert(last.x+last.width<=width-100, 'last meal clear of large clock');
   await page.evaluate(()=>familieClockSpace(1,26));
   assert((await page.locator('#wn').boundingBox()).x>=100, 'week clear of left clock');
   await page.evaluate(()=>familieClockSpace(-1,18));
   assert.equal(await page.locator('#week').evaluate(e=>e.style.paddingLeft+e.style.paddingRight),'');
   await page.evaluate(()=>familieClockSpace(0,18));
   assert.equal(await key('Right'),'plantab');
   assert.equal(await key('OK','Down','Down'),'edit');
   await key('OK');
   assert.equal(await cur(),'cancel');
   await key('Down');
   assert.equal(await cur(),'cook');
   await key('OK');
   assert.equal(await cur(),'cook');
   assert.equal(await key('Back'),'keepDraft');
   assert.equal(await key('Right','OK'),'edit');
   assert.equal(await key('Back'),'daytab');
   assert.equal(await key('Right','Right','OK'),'closeAgenda');
   assert.equal(await key('Back','Right','OK'),'sClose');
   assert.equal(await key('Back','Right','OK'),'climateOpen');
   await key('OK');
   assert(await page.locator('#wxView').isVisible());
   assert.equal(await key('Back'),'climateOpen');
   assert.equal(await key('Right','Right','OK'),'houseBack');
   assert.equal(await key('Back'),'motionOpen');
   assert.equal(await key('Left','Left','Down','OK'),'houseBack');
   assert.equal(await key('Down','Right'),'deviceList');
   for(let i=0;i<16&&!await page.locator('#deviceList').evaluate(e=>e.scrollTop>0);i++)await key('Down');
   assert(await page.locator('#deviceList').evaluate(e=>e.scrollTop>0));
   assert.equal(await key('Left'),'BUTTON');
   await key('Down','Down','Down','Down','Down','OK');
   assert.equal(await page.locator('[aria-pressed=true][data-category]').getAttribute('data-category'),'light');
   await key('Right');
   // The discovery area above the first row can contain several controls.
   for(let i=0;i<20&&!await page.evaluate(()=>familieTv.selected.hasAttribute('data-detail'));i++)await key('Down');
   for(let i=1;i<=16;i++){
    if(i>1)await key('Down');
    assert.equal(await page.evaluate(()=>familieTv.selected.closest('.deviceRow')?.querySelector('strong').textContent),'Lampe '+i);
   }
   assert.equal(await key('OK'),'deviceFavorite');
   assert.equal(await page.locator('#deviceName').textContent(),'Lampe 16');
   // Exercise shared navigation independently of individual hardware capabilities.
   await page.evaluate(()=>{
    const panel=document.getElementById('deviceControls');
    panel.innerHTML='<input id="tvLevel" type="range" min="0" max="10" value="4"><button id="tvAsk">Skift</button>'+
     '<div data-device-confirm hidden><button id="tvUndo">Annuller</button><button id="tvConfirm">Bekræft</button></div>';
    panel.style.cssText='display:flex;flex-direction:column;gap:12px;padding:12px';
    const prompt=panel.querySelector('[data-device-confirm]');
    panel.querySelector('#tvAsk').onclick=()=>prompt.hidden=false;
    panel.querySelector('#tvUndo').onclick=()=>prompt.hidden=true;
    panel.querySelector('#tvConfirm').onclick=()=>{throw Error('Accidental confirmation')};
   });
   assert.equal(await key('Down','Right','OK'),'tvLevel');
   assert.equal(await page.inputValue('#tvLevel'),'5');
   assert.equal(await key('Left','Down','OK'),'tvUndo');
   assert.equal(await page.inputValue('#tvLevel'),'4');
   assert.equal(await key('Right'),'tvConfirm');
   assert.equal(await key('Back'),'tvAsk');
   assert.equal(await key('Back'),'BUTTON');
   assert.equal(await page.evaluate(()=>familieTv.selected.closest('.deviceRow')?.querySelector('strong').textContent),'Lampe 16');
   assert.equal(await key('Right','OK'),'lightsClose');
   await key('Back');
   assert.equal(await page.evaluate(()=>familieTv.selected.closest('.deviceRow')?.querySelector('strong').textContent),'Lampe 16');
   assert.equal(await key('Back'),'devicesOpen');
   assert.equal(await key('Up'),'climateOpen');
   assert.equal(await key('Right','OK'),'lightsClose');
   assert.equal(await key('Back'),'lightsOpen');
   assert.equal(await key('Down','OK'),'birdOpen');
   assert(await page.locator('#birdPanel').isVisible());
   assert.equal(await key('Back','Back','Right','OK'),'closePictures');
   assert.equal(await key('Down'),'appearanceToggle');
   assert.equal(await key('Down'),'tvClock');
   assert.equal(await page.evaluate(()=>familieTv.key('OK')),'clock');
   assert.equal(await page.locator('#tvClock').count(),1);
   assert.equal(await key('Down'),'tvDictation');
   assert.equal(await page.locator('#tvDictation').innerText(),'Diktering · Ja / Nej');
   assert.equal(await page.evaluate(()=>familieTv.key('OK')),'dictation');
   assert.equal(await key('Down'),'tvMicrophone');
   assert.equal(await page.locator('#tvMicrophone').innerText(),'Mikrofontest · Ja / Nej');
   assert.equal(await page.evaluate(()=>familieTv.key('OK')),'microphone');
   assert.equal(await page.locator('#tvMicrophone').count(),1);
   assert.equal(await key('Back'),'photosBtn');
   assert.equal(await key('Right'),'askDinner');
   assert.equal(await page.evaluate(()=>familieTv.key('OK')),'dinner');
   assert(await page.evaluate(()=>document.getElementById('askDinner').getBoundingClientRect().right<=innerWidth));
   if(width===1280){
    await page.clock.setFixedTime(new Date('2026-12-27T08:59:00Z'));
    const prompt=page.locator('#weeklyPrompt');
    await prompt.evaluate(el=>{el.hidden=false;el.textContent='2 mangler svar'});
    const title=()=>page.locator('#askDinner').textContent();
    assert.equal(await title(),'Spørg familien');
    await page.clock.setFixedTime(new Date('2026-12-27T09:00:00Z'));
    await prompt.evaluate(el=>el.textContent='1 mangler svar');
    assert.equal(await title(),'Spørg om ugen');
    await prompt.evaluate(el=>el.textContent='Alle har svaret');
    assert.equal(await title(),'Spørg familien');
   }
   assert.deepEqual(errors,[]);
   await page.waitForSelector('#tv-cursor',{state:'visible'});
   // Explore each direction from every reachable home control. A trip to the
   // planner and Back resets focus. Identify controls by order across redraws.
   const missing=await page.evaluate(()=>{
     const controls=()=>[...document.querySelectorAll('button,[role=button]')]
       .filter(el=>el.offsetWidth && !el.disabled);
     function reset(){
       document.getElementById('plantab').click();
       familieTv.key('Back');
     }
     reset();
     const index=()=>controls().indexOf(familieTv.selected);
     const paths=new Map([[index(),[]]]);
     for(const path of paths.values()){
       for(const direction of ['Up','Right','Down','Left']){
         reset();
         path.forEach(key=>familieTv.key(key));
         familieTv.key(direction);
         if(!paths.has(index()))paths.set(index(),path.concat(direction));
       }
     }
     return controls().filter((el,i)=>!paths.has(i)).map(el=>el.id||el.dataset.do);
   });
   assert.deepEqual(missing,[]);
   console.log('Navigation passed at width',width);
   if(width===960){
    const reloaded=page.waitForEvent('load',{timeout:22000});
    refresh=true;
    await reloaded;
    await start();
    assert.equal(await key('Right'),'plantab');
    console.log('Heartbeat reload and navigation passed');
   }
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
