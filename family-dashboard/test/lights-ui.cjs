'use strict';
const assert=require('node:assert/strict');
const {html}=require('../build.cjs').build();
const pw=require(process.env.PW_MODULE||'playwright');
(async()=>{
 const browser=await pw.chromium.launch({executablePath:process.env.PW_EXE});
 try{
  const page=await browser.newPage({hasTouch:true}),writes=[],errors=[];
  page.setDefaultTimeout(4500);
  page.on('pageerror',e=>errors.push(String(e)));
  const state={ok:true,rooms:[{total:7,online:2,lit:2,level:65},{total:3,online:2,lit:0,level:0}],slot:1,connected:false,colour:'danmark',bothColour:null};
  let offline=false;
  await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url());
   if(url.pathname==='/familie')return r.fulfill({contentType:'text/html',body:html});
   if(url.pathname.endsWith('/lys')){
    if(offline)return r.fulfill({status:503,body:''});
    if(req.method()==='POST'){
     writes.push(req.postDataJSON());
     if(req.postDataJSON().action==='redYellow'){
      state.colour='redYellow';
      const both=req.postDataJSON().room==='both';
      if(both)state.bothColour='redYellow';
      return r.fulfill({json:{ok:true,accepted:both?[true,true]:[true]}})
     }
     return r.fulfill({json:{ok:true,accepted:[true,false]}})
    }
    return r.fulfill({json:state})
   }
   if(url.pathname.endsWith('/puls'))return r.fulfill({body:'ok'});
   if(url.pathname.endsWith('/vejr'))return r.fulfill({status:404,body:''});
   return r.fulfill({json:{days:{},events:[],items:{},groups:[]}})
  });
  await page.goto('http://127.0.0.1/familie');
  const tap=s=>page.locator(s).tap(),read=s=>page.locator(s).innerText();
  await tap('#smartOpen');
  for(const [width,height] of [[320,640],[390,844],[741,520],[800,480],[1024,600],[1280,720]]){
   await page.setViewportSize({width,height});
   for(const name of ['gray','jul','sund','blue','winamp','modern']){
    const bad=await page.evaluate(name=>{
     const root=document.documentElement;
     root.dataset.layout=['jul','sund'].includes(name)?'gray':name==='modern'?'winamp':name;
     root.dataset.theme=name;
     root.classList.add('christmas');
     return [...document.querySelectorAll('header button')].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.width&&(r.right>innerWidth+1||el.scrollWidth>el.clientWidth+2||r.height>document.querySelector('header').clientHeight+1)
     }).map(el=>el.id)
    },name);
    if(bad.length)errors.push([width,name,bad])
   }
   await page.evaluate(()=>{document.documentElement.dataset.layout='gray';document.documentElement.dataset.theme='jul'});
   await tap('#lightsOpen');await page.waitForSelector('[data-light=on]:enabled');
   assert.equal(await read('#lightLevel'),'65 %');
   if(width===1024)await require('./card-themes.cjs')(page,{
    '#lightBox':'paper','.lightScenes button':'card-surface','.lightRooms [aria-pressed=true]':'card-action'
   });
   assert.equal(await page.getAttribute('[data-room=both]','aria-pressed'),'true');
   assert.match(await read('#lightCount'),/Spisestue · 2 af 7.*\nStue · 2 af 3/);
   assert.equal(await page.locator('#lightColours button:visible').count(),7);
   assert.equal(await page.getAttribute('[data-light=danmark]','aria-pressed'),'false');
   if(process.env.PREVIEW)await page.screenshot({path:'dist/both-'+width+'.png'});
   assert(await page.locator('#lightBox').evaluate(b=>b.scrollWidth<=b.clientWidth&&b.scrollHeight<=b.clientHeight+1),'Both rooms must fit at '+width);
   await tap('[data-room=dining]');
   assert.match(await read('#lightCount'),/^2 af 7/);
   assert.equal(await read('#lightNow'),'Fokus');
   assert.equal(await page.locator('#lightColours button:visible').count(),7);
   assert.equal(await page.getAttribute('[data-light=danmark]','aria-pressed'),'true');
   const fit=await page.evaluate(()=>{
    const box=document.querySelector('#lightBox');
    return [box.scrollWidth-box.clientWidth,box.scrollHeight-box.clientHeight,...Array.from(box.querySelectorAll('button'),b=>b.scrollWidth-b.clientWidth)]
   });
   if(Math.max(...fit)>1)errors.push([width,'overflow',fit]);
   if(process.env.PREVIEW)await page.screenshot({path:'dist/lights-'+width+'.png'});
   await tap('#lightsClose');
  }
  assert.deepEqual(writes,[]);
  await tap('#lightsOpen');await tap('[data-room=living]');
  await page.waitForSelector('[data-light=on]:enabled');
  assert(await page.isHidden('#lightColours'));
  assert.equal(await read('#lightLevel'),'Slukket');
  assert(await page.isDisabled('[data-light=up]'));
  await tap('[data-room=both]');assert(await page.isVisible('#lightColours'));await tap('[data-light=scene2]');
  await page.waitForSelector('#lightMessage:text("Intet svar")');
  assert.deepEqual(writes,[{room:'both',action:'scene2'}]);
  await page.keyboard.press('Escape');
  await tap('#lightsOpen');await tap('[data-light=down]');
  assert.deepEqual(writes[1],{room:'both',action:'down'});
  await page.waitForSelector('#lights[aria-busy=false]');
  await tap('[data-room=dining]');
  await tap('[data-light=redYellow]');
  await page.waitForSelector('[data-light=redYellow][aria-pressed=true]');
  assert.deepEqual(writes[2],{room:'dining',action:'redYellow'});
  await tap('[data-room=both]');
  await tap('[data-light=redYellow]');
  await page.waitForSelector('[data-light=redYellow][aria-pressed=true]');
  assert.deepEqual(writes[3],{room:'both',action:'redYellow'});
  await tap('#lightsClose');offline=true;await tap('#lightsOpen');
  await page.waitForSelector('#lightMessage:text("Prøver igen")');
  assert(await page.isDisabled('[data-light=on]'));
  assert.deepEqual(errors,[]);
  console.log('PASS lights layout, touch, partial failure, default room and offline state');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
