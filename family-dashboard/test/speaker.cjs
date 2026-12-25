'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PW_MODULE||'playwright');
const web=name=>fs.readFileSync(path.join(__dirname,'../web',name),'utf8');
// Only load the speaker and Sonos modules. No traffic leaves the mock browser.
const html=web('dashboard.html').replace(/<script[\s\S]*?<\/script>/g,'').replace(/<style>[\s\S]*?<\/style>/,
 '<style>'+web('dashboard.css')+web('speaker.css')+'</style>');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PW_EXE});
 try{
  const page=await browser.newPage({viewport:{width:320,height:640}});
  page.setDefaultTimeout(4500);
  const errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  const room={name:'Nyt rum',volume:32,mute:false};
  const group={key:'private-key',rooms:[{name:'Stue',volume:12,mute:true},room],
   state:'playing',title:'<img src=x>',artist:'Kunstner',position:89,next:true,stop:true,pause:true};
  const cfg={mode:'start',zones:[],extra:{back:'',lists:[[],[],[],[]],favs:['s24861']}};
  let offline=false,conflict=false;
  await page.route('**/*',async r=>{
   const req=r.request(),url=new URL(req.url());
   if(url.pathname==='/familie')return r.fulfill({contentType:'text/html',body:html});
   if(url.pathname!=='/SmartSettings')return r.abort();
   if(url.searchParams.has('radio'))return r.fulfill({json:cfg});
   if(req.method()==='GET')return offline?r.fulfill({status:503,json:{error:'Ingen kontakt'}}):
    r.fulfill({json:{groups:[group],missing:[]}});
   const cmd=req.postDataJSON();
   writes.push(cmd);
   if(conflict)return r.fulfill({status:409,json:{error:'Konflikt'}});
   if(['mute','volume'].includes(cmd.action))room[cmd.action]=cmd.value;
   if(cmd.action==='pause')Object.assign(group,{state:'paused',play:true,pause:false,next:false});
   if(cmd.action==='play')Object.assign(group,{state:'playing',play:false,pause:true,next:true});
   return r.fulfill({json:{note:'Opdateret'}})
  });
  await page.goto('https://mock.invalid/familie');
  await page.evaluate(()=>{
   document.body.insertAdjacentHTML('beforeend','<div id="directory" style="position:fixed;inset:0;background:white;overflow:auto;z-index:99"><div id="deviceList" hidden></div></div>');
   document.getElementById('home').hidden=true;
   window.createLyricsView=()=>({active:()=>false,cover(){}});
   window.snapshots=[];
   document.addEventListener('familySpeakers',e=>snapshots.push(e.detail))
  });
  for(const name of ['speaker.js','sonos.js'])await page.addScriptTag({content:web(name)});
  await page.waitForFunction(()=>snapshots.length);
  await page.evaluate(()=>{
   const root=document.getElementById('directory');
   window.view=mountSpeaker(root,{originalName:'Nyt rum',name:'Kontor',raw:snapshots[0][0].rooms[1]},{
    open(key,button){window.shortcut=[key,button.dataset.speaker];root.hidden=true;document.getElementById('radioOpen').click()}
   })
  });
  const control=name=>page.locator('[data-speaker='+name+']');
  const volume=control('volume'),root=page.locator('.speakerControls');
  const settle=()=>page.waitForSelector('.speakerControls[aria-busy=false]');
  const refresh=async()=>{
   const before=await page.evaluate(()=>{document.dispatchEvent(new Event('familyDevices'));return snapshots.length});
   await page.waitForFunction(n=>snapshots.length>n,before)
  };
  const change=value=>volume.evaluate((s,value)=>{
   s.value=value;
   for(const event of ['input','change'])s.dispatchEvent(new Event(event))
  },value);
  assert.match(await root.innerText(),/Lydstyrke · Kontor/);
  assert.match(await root.innerText(),/Hele gruppen · Stue \+ Nyt rum/);
  assert.match(await root.innerText(),/Kunstner · <img src=x>/);
  assert.equal(await root.locator('img').count(),0);
  assert(!await root.evaluate(r=>r.outerHTML.includes('private-key')));
  assert.deepEqual(await page.evaluate(()=>snapshots[0]),[{state:'playing',rooms:group.rooms}]);
  assert(await root.evaluate(r=>r.scrollWidth<=r.clientWidth));
  await volume.focus();
  group.title='Ny sang';
  await refresh();
  assert(await volume.evaluate(s=>s===document.activeElement));
  assert.match(await root.innerText(),/Ny sang/);
  await change(41);
  assert(await control('no').evaluate(b=>b===document.activeElement));
  await control('no').click();
  assert.equal(await volume.inputValue(),'32');
  await change(50);
  group.key='changed';
  await refresh();
  assert(await control('yes').isHidden());
  assert.deepEqual(writes,[]);
  await change(40);await settle();
  assert.deepEqual(writes[0],{action:'volume',room:room.name,key:'changed',previous:32,value:40});
  await control('mute').click();await settle();
  assert.deepEqual(writes[1],{action:'mute',room:room.name,key:'changed',previous:false,value:true});
  assert.equal(await control('mute').getAttribute('aria-pressed'),'true');
  await control('next').click();await settle();
  assert.deepEqual(writes[2],{action:'next',room:room.name,key:'changed',position:89});
  await control('pause').click();await settle();
  assert(await control('next').isDisabled());
  assert(await control('play').evaluate(b=>b===document.activeElement));
  await control('play').click();await settle();
  await control('stop').click();
  assert.match(await root.innerText(),/Stop afspilning i Stue \+ Nyt rum/);
  assert.equal(writes.length,5);
  await control('yes').click();await settle();
  assert.deepEqual(writes.slice(3).map(c=>c.action),['pause','play','stop']);
  conflict=true;room.volume=17;
  await change(35);await settle();
  assert.match(await root.innerText(),/Konflikt/);
  assert.equal(await volume.inputValue(),'17');
  await change(28);
  assert(await control('yes').isVisible());
  offline=true;await refresh();
  assert(await control('yes').isHidden());
  for(const key of ['volume','mute','play','next','stop'])assert(await control(key).isDisabled());
  assert.doesNotMatch(await root.innerText(),/Ny sang/);
  offline=false;room.volume=room.mute=null;await refresh();
  assert(await volume.isDisabled()&&await control('mute').isDisabled());
  await control('open').click();
  assert.deepEqual(await page.evaluate(()=>shortcut),['sonos','open']);
  await page.click('#sMusic');
  assert.equal(await page.inputValue('#sTarget'),'changed');
  assert.match(await page.innerText('#sStations'),/DR P3/);
  await page.evaluate(()=>view.destroy());
  assert.equal(await root.count(),0);
  assert.equal(writes.length,7);
  assert.deepEqual(errors,[]);
  console.log('PASS Sonos details, aliases, group transport, confirmations, stale state, conflicts, focus and favourites')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
