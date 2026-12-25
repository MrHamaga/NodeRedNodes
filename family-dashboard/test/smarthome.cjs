'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PW_MODULE||'playwright');
const {html}=require('../build.cjs').build({...require('../site.example.json'),motionRoom:'Badeværelse (K)'});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PW_EXE});
 try{
  const page=await browser.newPage({hasTouch:true,viewport:{width:1024,height:600}});
  const errors=[],writes=[],camera=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.setDefaultTimeout(4500);
  const snapshot={connected:true,age:0,room:'Spisestue',
   climate:{online:true,temperature:21.34,humidity:48.2,battery:90},
   motion:{online:true,occupied:false,battery:100},button:{online:true,battery:75},smoke:{online:true,battery:85}};
  let online=true,lights=3;
  await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url()),p=url.pathname;
   if(req.method()!=='GET')writes.push(p);
   if(p==='/familie')return r.fulfill({contentType:'text/html',body:html});
   if(p.includes('/birdcam/')){camera.push(p);return r.fulfill({status:503,body:''})}
   if(p.endsWith('/puls'))return r.fulfill({body:'ok'});
   if(p.endsWith('/vejr')&&url.searchParams.has('aqara')){
    const now=Date.now();
    return r.fulfill({json:online?{...snapshot,at:now,now,history:[],
     tado:{at:now,validFor:60000,radiators:Array.from({length:4},(_,i)=>({label:'100'+i,heating:i===1}))}}:{connected:false}})
   }
   if(p.endsWith('/lys'))return r.fulfill({json:online?{ok:true,slot:0,rooms:[{lit:lights,online:4,total:4,level:60},{lit:0,online:3,total:3,level:0}]}:{ok:false}});
   if(p.endsWith('/vejr'))return r.fulfill({status:503,body:''});
   if(p==='/SmartSettings'&&url.searchParams.has('radio'))return r.fulfill({status:503,body:''});
   return r.fulfill({json:{days:{},events:[],items:{},groups:[]}})
  });
  const tap=s=>page.locator(s).tap(),read=s=>page.locator(s).innerText();
  await page.goto('http://127.0.0.1/familie');
  await page.waitForSelector('#indoor');
  assert.equal(await page.locator('.nav #lightsOpen,.nav #birdOpen').count(),0);
  await tap('#smartOpen');
  await page.waitForSelector('#lightsOpen:has-text("3 tændt")');
  assert.match(await read('#climateOpen'),/21,3° · 48,2 %/);
  assert.match(await read('#climateOpen'),/1 af 4 varmer/);
  assert.match(await read('#motionOpen'),/Badeværelse \(K\)/);
  assert.match(await read('#devicesOpen'),/Alle enheder/);
  assert.match(await read('#birdLocked'),/HTTPS/);
  assert.match(await read('#gardenLocked'),/HTTPS/);
  assert.equal(await page.locator('#gardenOpen,#gardenPanel').count(),0);
  assert(await page.isHidden('#houseFavorites'));
  for(const [id,room] of [['houseDining','dining'],['houseLiving','living']]){
   await tap('#'+id);
   assert.equal(await page.getAttribute('[data-room='+room+']','aria-pressed'),'true');
   await tap('#lightsClose');
   await page.waitForSelector('#'+id+':focus')
  }
  await tap('#houseSound');
  await page.waitForSelector('#sonosPanel');
  await tap('#sClose');
  await page.waitForSelector('#houseSound:focus');
  for(const [width,height] of [[320,568],[390,844],[740,480],[741,520],[800,480],[1024,600],[1280,720],[1920,1080]]){
   await page.setViewportSize({width,height});
   for(const name of ['gray','jul','winamp','modern','blue','sund','nat']){
    const bad=await page.evaluate(name=>{
     const root=document.documentElement;
     root.dataset.layout=['nat','sund','jul'].includes(name)?'gray':name==='modern'?'winamp':name;
     root.dataset.theme=name==='nat'?'sund':name;
     root.toggleAttribute('data-night',name==='nat');
     return Array.from(document.querySelectorAll('#houseSheet,#houseQuick button,.houseCard,.houseLabel,header button, .houseCard strong,.houseCard small'))
      .filter(el=>el.clientWidth&&(el.scrollWidth>el.clientWidth+1||el.getBoundingClientRect().right>innerWidth+1))
      .map(e=>e.id||e.textContent)
    },name);
    if(bad.length)errors.push([width,name,bad]);
    if(process.env.PREVIEW&&[320,390,800,1024].includes(width)&&['sund','nat','jul'].includes(name))
     await page.screenshot({path:'dist/hjem-'+name+'-'+width+'.png'})
   }
  }
  await tap('#motionOpen');
  assert.match(await read('#houseInfo'),/Ingen bevægelse/);
  snapshot.motion.occupied=true;
  snapshot.smoke.battery=15;
  lights=0;
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForSelector('#houseInfo:has-text("Bevægelse registreret")');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#lightsOpen:has-text("Slukket")');
  await tap('#devicesOpen');
  assert.match(await read('#houseInfo'),/Lavt batteri · 15\s%/);
  await tap('#houseBack');
  await tap('#climateOpen');
  await page.waitForSelector('#climateSummary');
  assert(await page.isHidden('#climateChart'));
  await tap('#chartToggle');
  await page.waitForSelector('#climateChart');
  assert(await page.isHidden('#nowWx'));
  await tap('#wxClose');
  await tap('#houseClose');
  assert.match(await page.getAttribute('#smartOpen','title'),/Røgalarm/);
  await tap('#weather');
  assert(await page.isVisible('#nowWx'));
  await tap('#wxClose');
  assert(await page.isHidden('#smartHome'));
  online=false;
  await tap('#smartOpen');
  await page.waitForSelector('#lightsOpen:has-text("Ingen kontakt")');
  await page.waitForSelector('#devicesOpen:has-text("Ingen kontakt")');
  assert.match(await read('#motionOpen'),/Ingen kontakt/);
  assert.deepEqual(camera,[]);
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[]);
  console.log('PASS Hjem cards, motion, low battery, updates, offline, weather shortcut, HTTP privacy and themes')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
