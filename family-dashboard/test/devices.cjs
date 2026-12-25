'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PW_MODULE||'playwright');
const {html}=require('../build.cjs').build({...require('../site.example.json'),tadoRooms:[['1000','Kontor'],['1001','Stue'],['1002','Soveværelse'],['1003','Spisestue']]});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PW_EXE});
 try{
  const page=await browser.newPage({viewport:{width:1024,height:600},hasTouch:true});
  page.setDefaultTimeout(4500);
  const errors=[],writes=[],garden=[];
  page.on('pageerror',e=>errors.push(e.stack));
  const devices=[{kind:'bridge',name:'Hue Bridge',online:true}];
  for(const [kind,count] of [['light',32],['motion',4],['plug',2],['switch',4]]){
   for(let i=0;i<count;i++)devices.push({kind,key:devices.length.toString(16).padStart(24,'0'),battery:kind==='motion'?65+i:undefined,name:i===8?'<img src=x onerror=alert()>':kind+' '+(i+1),online:i!==4,on:i?false:true,
    room:i<7?'Spisestue':i<10?'Stue':'Værelse',control:i<7?'dining':i<10?'living':null})
  }
  let online=true,reads=0;
  await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url()),p=url.pathname;
   if(req.method()!=='GET')writes.push(p);
   if(p==='/familie')return r.fulfill({contentType:'text/html',body:html});
   if(p.includes('/birdcam/garden/'))garden.push(p);
   if(p.includes('/birdcam/'))return r.fulfill({status:503,body:''});
   if(p.endsWith('/puls'))return r.fulfill({body:'ok'});
   if(p.endsWith('/vejr')&&url.searchParams.has('aqara'))return r.fulfill({json:{
    room:'Spisestue',room2:'Fuglerum',connected:true,at:Date.now(),age:0,now:Date.now(),
    climate:{online:true,temperature:21.5,humidity:52,battery:98},climate2:{online:true,temperature:22.5,battery:99},
    motion:{online:true,occupied:false},smoke:{online:true,battery:15},button:{online:true},
    tado:{at:Date.now(),validFor:70000,radiators:[{label:'1000',temperature:22,target:21,heating:false}]}}});
   if(p.endsWith('/vejr'))return r.fulfill({status:503,body:''});
   if(p==='/SmartSettings'&&url.searchParams.has('radio'))return r.fulfill({status:503,body:''});
   if(p.endsWith('/lys')&&url.searchParams.get('devices')==='1'){
    reads++;return r.fulfill({json:online?{ok:true,devices}:{ok:false}})
   }
   if(p.endsWith('/lys'))return r.fulfill({json:{ok:true,slot:1,rooms:[{lit:1,online:4,total:7,level:50},{lit:0,online:2,total:3,level:0}]}});
   if(p==='/SmartSettings'&&url.searchParams.has('sonos'))return r.fulfill({json:{groups:[{state:'playing',rooms:[{name:'Rum 2',volume:20}]}],missing:[]}});
   return r.fulfill({json:{days:{},events:[],items:{},groups:[]}})
  });
  const click=s=>page.locator(s).first().click(),text=s=>page.locator(s).innerText();
  const cat=k=>'[data-category='+k+']',action=k=>'[data-device-action='+k+']';
  await page.goto('https://127.0.0.1/familie');
  await click('#smartOpen');
  assert.equal(reads,0);
  await click('#devicesOpen');
  await page.waitForSelector('[data-category=all] span:has-text("66")');
  assert.equal(await page.locator('.deviceRow').count(),66);
  assert.equal(await page.locator('.deviceRow img').count(),0);
  assert.equal(await page.locator(action('dining')).count(),7);
  assert.equal(await page.locator(action('living')).count(),3);
  assert.match(await text('#directory'),/Aqara M100/);
  assert.match(await text('#directory'),/Aqara G100/);
  assert.match(await text('#directory'),/Spiller · Lyd 20/);
  assert.match(await text('#directory'),/Mål 21.*Hviler/);
  for(const [width,height] of [[320,568],[390,844],[740,480],[800,480],[1024,600],[1280,720],[1920,1080]]){
   await page.setViewportSize({width,height});
   for(const name of ['gray','jul','winamp','modern','blue','sund','nat']){
    const bad=await page.evaluate(name=>{
     const root=document.documentElement;
     root.dataset.layout=['nat','sund','jul'].includes(name)?'gray':name==='modern'?'winamp':name;
     root.dataset.theme=name==='nat'?'sund':name;
     root.toggleAttribute('data-night',name==='nat');
     return [...document.querySelectorAll('#houseSheet,#directory,.deviceNav,.deviceNav button,#deviceList,.deviceRow,.deviceAction,.deviceState')]
      .filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(e=>e.id||e.className)
    },name);
    if(bad.length)errors.push([width,name,bad.slice(0,4)]);
    if(process.env.PREVIEW&&[390,1024].includes(width)&&name==='gray')await page.screenshot({path:'dist/devices-'+width+'.png'})
   }
  }
  // Every row is independently inspectable. Inspecting cameras must not start a stream.
  const all=await page.evaluate(()=>{
   const ids=[];
   for(const b of document.querySelectorAll('[data-detail]')){
    ids.push(b.dataset.detail);
    b.click();
    assertOpen();
    document.getElementById('houseBack').click();
    if(document.activeElement.dataset.detail!==b.dataset.detail)throw Error('Focus lost on '+b.dataset.detail);
    function assertOpen(){
     if(document.getElementById('deviceDetail').hidden||
        document.getElementById('deviceName').textContent!==b.querySelector('strong').textContent)
      throw Error('Could not inspect '+b.dataset.detail);
    }
   }
   return ids
  });
  assert.equal(new Set(all).size,66);
  assert.deepEqual(garden,[]);
  assert.deepEqual(writes,[]);
  const inspect=id=>'[data-detail="'+id+'"]';
  const first='hue:'+devices[1].key;
  await click(cat('rooms'));
  await click('[data-device-room="Spisestue"]');
  assert.equal(await page.locator('[data-detail]').count(),19);
  assert.equal(await page.locator(inspect(first)).count(),1);
  await click(inspect(first));
  assert.equal(await text('#deviceName'),'light 1');
  await click('#deviceFavorite');
  assert.equal(await page.getAttribute('#deviceFavorite','aria-pressed'),'true');
  await click('#deviceDetail '+action('dining'));
  await click('#lightsClose');
  await page.waitForSelector('#deviceDetail');
  await page.waitForFunction(()=>document.activeElement?.dataset.deviceAction==='dining');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.detail),first);
  await click(cat('battery'));
  const levels=await page.locator('.deviceRow .deviceState small').allTextContents();
  assert.deepEqual(levels.map(s=>Number(s.match(/\d+/)[0])),[15,65,66,67,68,98,99]);
  await page.reload();
  await click('#smartOpen');
  const shortcut='[data-favorite-device="'+first+'"]';
  await page.waitForSelector(shortcut+':enabled');
  assert.match(await text(shortcut),/light 1[\s\S]*Tændt/);
  for(const [width,height] of [[320,568],[390,844],[800,480],[960,540],[1024,600]]){
   await page.setViewportSize({width,height});
   assert(await page.evaluate(()=>houseSheet.scrollWidth<=houseSheet.clientWidth+1&&
    (innerWidth<=740||houseSheet.scrollHeight<=houseSheet.clientHeight+1)),width+'px Hjem with favorite')
  }
  const remoteScript=require('node:fs').readFileSync(process.env.TV_REMOTE_JS||'tv/app/assets/remote.js','utf8');
  await page.evaluate(remoteScript);
  const remote=(...keys)=>page.evaluate(keys=>{
   for(const key of keys)familieTv.key(key);
   return familieTv.selected.id||familieTv.selected.dataset.favoriteDevice
  },keys);
  assert.equal(await remote('Up'),first);
  devices[1].on=false;
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForSelector(shortcut+':has-text("Slukket")');
  assert.equal(await remote(),first);
  assert.equal(await remote('OK'),'deviceFavorite');
  assert.equal(await text('#deviceName'),'light 1');
  assert.equal(await remote('Back'),first);
  assert.equal(await remote('Up','Right'),'houseLiving');
  assert.equal(await remote('OK'),'lightsClose');
  assert.equal(await page.getAttribute('[data-room=living]','aria-pressed'),'true');
  await remote('Back');
  await page.waitForSelector('#houseLiving:focus');
  assert.deepEqual(writes,[]);
  await page.reload();
  await click('#smartOpen');
  await click('#devicesOpen');
  await page.waitForSelector('[data-category=all] span:has-text("66")');
  await click(cat('favorites'));
  assert.equal(await page.locator('[data-detail]').count(),1);
  await click(inspect(first));
  // Stable key across rename, resort and refresh. The framework must leave edits intact.
  await page.evaluate(()=>{
   const editor=document.createElement('input');
   editor.id='sampleEdit';
   editor.value='Kladde';
   document.getElementById('deviceControls').append(editor);
   editor.focus()
  });
  devices[1].name='Nyt navn';
  devices.push(devices.splice(1,1)[0]);
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForSelector('#deviceName:has-text("Nyt navn")');
  assert.equal(await page.inputValue('#sampleEdit'),'Kladde');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'sampleEdit');
  await click('#houseBack');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.detail),first);
  await click(inspect(first));
  await click('#deviceFavorite');
  await click('#houseBack');
  assert.equal(await page.locator('[data-detail]').count(),0);
  assert.match(await text('#deviceList'),/Gør til favorit/);
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('familySensors',{detail:{
   room:'Spisestue',room2:'Fuglerum',data:{connected:true,extra:[{key:'new1',name:'Ny knap',kind:'switch',online:true,battery:44}]}
  }})));
  await click(cat('switch'));
  await click(inspect('m100:new1'));
  assert.equal(await text('#deviceName'),'Ny knap');
  assert.match(await text('#deviceStatus'),/44\s%/);
  await click('#houseBack');
  for(const [category,key,panel,close] of [['heat','climate','wxView','wxClose'],['light','living','lights','lightsClose'],['sound','sonos','sonosPanel','sClose'],['camera','bird','birdPanel'],['camera','garden','gardenPanel']]){
   await click(cat(category));
   await click(action(key)+':visible');
   await page.waitForSelector('#'+panel);
   if(key==='living')assert.equal(await page.getAttribute('[data-room=living]','aria-pressed'),'true');
   if(key==='climate')await page.keyboard.press('Escape');
   else if(close)await click('#'+close);
   else await page.locator('#'+panel).evaluate(d=>d.close());
   await page.waitForSelector(cat(category)+'[aria-pressed=true]');
   await page.waitForFunction(k=>document.activeElement?.dataset.deviceAction===k,key,{timeout:3500});
  }
  // A prior command may still be in flight when reopening a specific room.
  let release;
  const hold=new Promise(resolve=>{release=resolve});
  const targets=[];
  await page.route('**/familie/lys',async r=>{
   if(r.request().method()!=='POST')return r.fallback();
   targets.push(r.request().postDataJSON().room);
   if(targets.length===1)await hold;
   return r.fulfill({json:{ok:true,accepted:[true]}})
  });
  await click(cat('light'));
  await click(action('dining'));
  await click('[data-light=on]');
  await page.waitForSelector('#lights[aria-busy=true]');
  await click('#lightsClose');
  await click(action('living'));
  assert.equal(await page.getAttribute('[data-room=living]','aria-pressed'),'true');
  release();
  await page.waitForSelector('#lights[aria-busy=false]');
  await click('[data-light=on]');
  await page.waitForSelector('#lights[aria-busy=false]');
  assert.deepEqual(targets,['dining','living']);
  await click('#lightsClose');
  await click(cat('light'));
  online=false;
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForSelector('.deviceNotice:has-text("Ingen kontakt")');
  assert.match(await text('#deviceList'),/Ukendt status/);
  assert.doesNotMatch(await text('#deviceList'),/Tændt/);
  await page.keyboard.press('Escape');
  assert(await page.isVisible('#devicesOpen'));
  assert(await page.isHidden('#houseFavorites'));
  await click('#devicesOpen');
  await click(cat('sensor'));
  await click(inspect('climate'));
  await click('#deviceFavorite');
  await click('#houseBack');
  await click('#houseBack');
  await click('[data-favorite-device="climate"]');
  assert.equal(await text('#deviceName'),'Spisestue');
  await click('#deviceFavorite');
  await click('#houseBack');
  assert(await page.isHidden('#houseFavorites'));
  assert.equal(await page.evaluate(()=>document.activeElement.id),'devicesOpen');
  // Focus the last shortcut beyond the visible strip. Inspecting the tile never opens a feed.
  await page.evaluate(()=>localStorage.setItem('familie.deviceFavorites.v1',JSON.stringify(['climate','motion','smoke','garden'])));
  await page.reload();
  const before=reads,streams=garden.length;
  await click('#smartOpen');
  await page.waitForSelector('[data-favorite-device="garden"]');
  await page.evaluate(remoteScript);
  assert.equal(await remote('Up','Right','Right','Right'),'garden');
  assert(await page.evaluate(()=>houseFavorites.scrollLeft>0));
  assert.equal(reads,before);
  assert.equal(await remote('OK'),'deviceFavorite');
  assert.equal(await text('#deviceName'),'Havekamera');
  assert.equal(await remote('Back'),'garden');
  assert.equal(garden.length,streams);
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[]);
  console.log('PASS 66 details, favorites, rooms, batteries, new devices, refresh focus, shortcuts, labels, layout, privacy and offline status')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
