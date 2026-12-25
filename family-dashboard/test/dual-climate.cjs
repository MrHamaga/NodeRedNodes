'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PW_MODULE||'playwright');
const {html}=require('../build.cjs').build();
const checkCardThemes=require('./card-themes.cjs');
function luminance(rgb){
 const [r,g,b]=rgb.match(/\d+/g).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PW_EXE});
 try{
  const page=await browser.newPage({hasTouch:true,viewport:{width:1024,height:600}});
  page.setDefaultTimeout(6000);
  const errors=[],writes=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const settings={room:'Spisestue',room2:'Fuglerum'};
  const now=Date.parse('2026-03-20T23:00:00Z');
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(()=>localStorage.setItem('familie.theme','sund'));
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
    return r.fulfill({json:{...settings,connected:true,at:now,age:0,now,
     climate:{online:true,temperature:21.5,humidity:50,battery:95},climate2:sensor,
     history:[[now-300000,21,49]],history2:[[now-300000,24,52]],
     tado:{at:now,validFor:60000,radiators:[1,2,3,4].map(i=>({
      label:'100'+i,temperature:18+i,humidity:40+i,target:20,heating:i===1}))},
     motion:{online:true},smoke:{online:true},button:{online:true}}});
   }
   if(p.endsWith('/vejr'))return r.fulfill({json:{ts:now,
    current:{weather_code:61,temperature_2m:14,apparent_temperature:11,wind_speed_10m:7},
    hours:[[now/1000+3600,15,61,12,95,10,1]]}});
   if(p.includes('/birdcam/'))return r.fulfill({status:503,body:''});
   return r.fulfill({json:{days:{},events:[],items:{},groups:[]}})
  });
  const refresh=()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  const text=s=>page.locator(s).innerText();
  await page.goto('https://127.0.0.1:8444/familie');
  await page.click('#weather');
  await page.waitForSelector('#wxHours .wxRow:not(.head)');
  await page.waitForSelector('#aqara .aqDevices');
  await page.waitForSelector('#chartToggle');
  assert(await page.isHidden('#heatDetails'));
  assert(await page.isHidden('#climateChart'));
  await page.tap('#chartToggle');
  await page.waitForSelector('#climateChart');
  await checkCardThemes(page,{'#aqara':'card-surface'});
  assert(await page.evaluate(()=>{
   const style=q=>getComputedStyle(document.querySelector(q));
   return document.documentElement.hasAttribute('data-night')&&
    style('#detailBox').backgroundColor===style('#houseSheet').backgroundColor&&
    style('.wxRow.head').backgroundColor===style('#detailBox').backgroundColor&&
    style('#nowWx').color===style('#houseSheet').color;
  }));
  await page.click('#wxClose');
  await page.click('#smartOpen');
  await page.waitForSelector('#devicesOpen:has-text("Alle enheder")');
  await page.click('#devicesOpen');
  assert.match(await text('#houseInfo'),/Fuglerum[\s\S]*100\s%/);
  await page.click('#houseBack');
  await page.click('#climateOpen');
  await page.waitForSelector('#chartToggle');
  assert.match(await text('#climateSummary'),/Spisestue[\s\S]*21,5 °C[\s\S]*50 %[\s\S]*Fuglerum[\s\S]*25 °C[\s\S]*53,6 %/);
  for(const id of ['heatToggle','chartToggle']){
   assert.equal(await page.getAttribute('#'+id,'aria-expanded'),'false');
   assert(await page.isHidden('#'+await page.getAttribute('#'+id,'aria-controls')));
   assert((await page.locator('#'+id).boundingBox()).height>=44);
  }
  await page.locator('#chartToggle').press('Enter');
  await page.waitForSelector('#climateLegend .trace5');
  assert(await page.isHidden('#heatDetails'));
  await page.tap('#heatToggle');
  await page.waitForSelector('#heatDetails');
  await refresh();
  await page.waitForSelector('#climateChart');
  assert(!await page.isVisible('#nowWx'));
  assert.equal(await page.locator('.sensorReading').count(),2);
  assert.equal(await page.locator('#climateChart path.trace5').count(),2);
  assert.deepEqual(await page.locator('#climateRange .trace5 td').allTextContents(),['24','25','52','53,6']);
  await page.click('#climateSpan');
  assert.match(await text('#climateSpan'),/^1 t/);
  const colors=await page.locator('.climateSeries:first-child path').evaluateAll(paths=>paths.map(p=>getComputedStyle(p).stroke));
  assert.equal(new Set(colors).size,6);
  const night=luminance(await page.locator('#detailBox').evaluate(el=>getComputedStyle(el).backgroundColor));
  for(const color of colors)assert((luminance(color)+.05)/(night+.05)>=3,'Low contrast on Sund night chart: '+color);
  await page.click('#climateLegend .trace1');
  await page.waitForSelector('#climateLegend .trace1[aria-pressed=false]');
  await page.click('#moveSensor');
  await page.selectOption('#sensorPick','2');
  assert.equal(await page.inputValue('#sensorRoom'),'Fuglerum');
  const fields=page.locator('#sensorEditor input');
  await checkCardThemes(page,{
   '#tado, #sensorEditor select, #sensorEditor input, #climateLegend [aria-pressed=false]':'paper',
   '#climateSummary>div, .sensorReading, #sensorEditor, #climateLegend [aria-pressed=true], #climateRange thead':'card-surface',
   '#heatToggle, #chartToggle, #moveSensor, #cancelRoom, #climateSpan':'card-button',
   '#saveRoom':'card-action'
  });
  await fields.nth(1).fill('24');
  await fields.nth(2).fill('55');
  for(const [width,height] of [[320,568],[390,844],[800,480],[1024,600],[1920,1080]]){
   await page.setViewportSize({width,height});
   assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#sensorEditor, #detailBox, #climateSummary, #heatDetails, #climateChart')]
    .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.id)),[],String(width));
  }
  await page.tap('#heatToggle');
  await page.tap('#chartToggle');
  await page.click('#saveRoom');
  await page.waitForSelector('#sensorWarnings:has-text("Fuglerum")');
  assert.match(await text('#sensorWarnings'),/Temperatur over 24 °C · Fugt under 55 %/);
  assert(await page.isHidden('#heatDetails'));
  assert(await page.isHidden('#climateChart'));
  await page.waitForSelector('#moveSensor:focus');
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
  console.log('PASS weather and climate themes, second T1, history, room choice, thresholds, Birdcam, offline and relocation');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
