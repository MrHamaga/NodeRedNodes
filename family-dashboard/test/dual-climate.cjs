'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PW_MODULE||'playwright');
const {html}=require('../build.cjs').build();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PW_EXE});
 try{
  const page=await browser.newPage({viewport:{width:1024,height:600}});
  page.setDefaultTimeout(6000);
  const errors=[],writes=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const settings={room:'Spisestue',room2:'Fuglerum'};
  let sensor={online:true,battery:100,temperature:25.04,humidity:53.56};
  await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url()),p=url.pathname;
   if(p==='/familie')return r.fulfill({contentType:'text/html',body:html});
   if(p.endsWith('/puls'))return r.fulfill({body:'ok'});
   if(p.endsWith('/indeklima')){
    const data=req.postDataJSON();
    writes.push(data);
    settings.room2=data.room;
    settings.limits2=data.limits;
    return r.fulfill({json:settings});
   }
   if(p.endsWith('/vejr')&&url.searchParams.has('aqara')){
    const now=Date.now();
    return r.fulfill({json:{...settings,connected:true,at:now,age:0,now,
     climate:{online:true,temperature:21.5,humidity:50,battery:95},climate2:sensor,
     history:[[now-300000,21,49]],history2:[[now-300000,24,52]],
     motion:{online:true},smoke:{online:true},button:{online:true}}});
   }
   if(p.includes('/birdcam/')||p.endsWith('/vejr'))return r.fulfill({status:503,body:''});
   return r.fulfill({json:{days:{},events:[],items:{},groups:[]}})
  });
  const refresh=()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  const text=s=>page.locator(s).innerText();
  await page.goto('https://127.0.0.1:8444/familie');
  await page.click('#smartOpen');
  await page.waitForSelector('#devicesOpen:has-text("Alle enheder")');
  await page.click('#devicesOpen');
  assert.match(await text('#houseInfo'),/Fuglerum[\s\S]*100\s%/);
  await page.click('#houseBack');
  await page.click('#climateOpen');
  await page.waitForSelector('#climateLegend .trace5');
  assert.equal(await page.locator('.sensorReading').count(),2);
  assert.equal(await page.locator('#climateChart path.trace5').count(),2);
  assert.deepEqual(await page.locator('#climateRange .trace5 td').allTextContents(),['24','25','52','53,6']);
  await page.click('#moveSensor');
  await page.selectOption('#sensorPick','2');
  assert.equal(await page.inputValue('#sensorRoom'),'Fuglerum');
  const fields=page.locator('#sensorEditor input');
  await fields.nth(1).fill('24');
  await fields.nth(2).fill('55');
  for(const [width,height] of [[320,568],[390,844],[800,480],[1024,600],[1920,1080]]){
   await page.setViewportSize({width,height});
   assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#sensorEditor, #detailBox, #heatDetails, #climateChart')]
    .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.id)),[],String(width));
  }
  await page.click('#saveRoom');
  await page.waitForSelector('#sensorWarnings:has-text("Fuglerum")');
  assert.match(await text('#sensorWarnings'),/Temperatur over 24 °C · Fugt under 55 %/);
  assert.deepEqual(writes,[{room:'Fuglerum',previous:'Fuglerum',sensor:2,limits:[null,24,55,null],previousLimits:[null,null,null,null]}]);
  await page.click('#wxClose');
  await page.waitForSelector('#climateOpen.outside');
  await page.click('#birdOpen');
  await page.waitForSelector('#birdClimate.outside');
  assert.match(await text('#birdClimate'),/⚠ 25° · 53,6 %/);
  for(const [width,height] of [[320,568],[390,844],[800,480],[1280,720]]){
   await page.setViewportSize({width,height});
   assert(await page.evaluate(()=>{
    document.querySelector('.birdBar b').hidden=false;
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    return rect('#birdClimate').right<=rect('.birdBar button').left&&rect('.birdBar button').right<=innerWidth;
   }));
  }
  sensor={...sensor,temperature:24,humidity:55};
  await refresh();
  await page.waitForSelector('#birdClimate:not(.outside):has-text("24°")');
  sensor={online:false};
  await refresh();
  await page.waitForSelector('#birdClimate:has-text("Ingen kontakt")');
  settings.room2='Køkken';
  await refresh();
  await page.waitForSelector('#birdClimate',{state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('PASS second T1, history, room choice, thresholds, Birdcam, offline and relocation');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
