const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const html=require('../build.cjs').build().html;
const remote=fs.readFileSync(process.env.TV_REMOTE||'tv/app/assets/remote.js','utf8');
(async()=>{
 const browser=await chromium.launch();
 try{
 const page=await browser.newPage({viewport:{width:1280,height:720},timezoneId:'Europe/Copenhagen',reducedMotion:'reduce'});
 page.setDefaultTimeout(4500);
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 const date='2026-09-10';
 const at=hour=>date+'T'+hour+':00:00+02:00';
 await page.clock.setFixedTime(new Date(at('12')));
 let day={date,cook:'',home:'1102',menu:'',rev:1},posts=0,queue=false;
 await page.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url()),p=url.pathname;
  if(p==='/familie')return r.fulfill({contentType:'text/html',body:html});
  if(p.endsWith('puls')){
   if(queue&&url.searchParams.get('tv')==='1'){queue=false;return r.fulfill({body:'wheel'})}
   return r.fulfill({body:'ok'})
  }
  if(p.endsWith('fotos'))return r.fulfill({json:{items:{}}});
  if(p.endsWith('kalender'))return r.fulfill({json:{mode:'time',at:at('10'),until:'2026-09-15',events:[[1,at('17'),at('19'),'']]}});
  if(p.endsWith('madplan')){
   if(req.method()==='POST'){
    posts++;
    const input=req.postDataJSON();
    if(input.rev!==day.rev)return r.fulfill({status:409,json:{error:'Konflikt'}});
    day={...input,rev:day.rev+1};
    return r.fulfill({json:{day}})
   }
   return r.fulfill({json:{days:{[date]:day},previous:['','','','','sam','','alex']}})
  }
  return r.fulfill({status:404,body:''})
 });
 const click=s=>page.click('#'+s),visible=s=>page.waitForSelector('#'+s);
 const text=s=>page.locator('#'+s).innerText();
 await page.goto('http://127.0.0.1/familie');
 await visible('todayWheel');
 assert.match(await text('meal .label'),/Sam/i);
 await page.clock.setFixedTime(new Date(at('09')));
 await page.evaluate(()=>clock());
 assert.match(await text('meal .label'),/Spiser du/i);
 await page.selectOption('#attendanceHour',{value:'24'},{force:true});
 assert.match(await text('meal .label'),/Aftensmad/i);
 await page.clock.setFixedTime(new Date(at('14')));
 await page.evaluate(()=>clock());
 await click('meal');
 await page.evaluate(()=>{cal.at='2026-09-08T10:00:00Z';refreshCookHelp()});
 assert(await page.isHidden('#suggestCook'));assert(await page.isVisible('#cookCalendar'));
 await page.click('#openWheel');
 await require('./card-themes.cjs')(page,{'#todayWheel':'card-action','#spin':'card-action','#wheelPeople button[aria-pressed=true]':'card-action'});
 assert.match(await text('wheelHint'),/Tjek kalenderen/);
 assert.equal(await page.locator('#wheelPeople [aria-pressed=true]').count(),2);
 await page.click('#overlay .close[aria-label=Tilbage]');
 assert(await page.isVisible('#overlay .close[aria-label=Luk]'));
 await page.evaluate(at=>{cal.at=at;refreshCookHelp()},at('10'));
 await page.fill('#menu','Suppe');
 await click('openWheel');
 assert.equal(await page.locator('#wheelPeople [aria-pressed=true]').count(),2);
 assert.match(await text('wheelPeople'),/Aftale/);
 assert.equal(await page.locator('#wheelPeople button:disabled').count(),1);
 assert.ok(await page.evaluate(()=>participants()[0].end<180));
 await click('random');
 assert.equal(await page.evaluate(()=>participants()[0].end),180);
 await click('fair');
 await click('spin');await visible('accept');
 await click('decline');
 assert.equal(await page.locator('#wheelPeople [aria-pressed=true]').count(),1);
 await click('spin');await click('accept');
 assert.equal(await page.inputValue('#menu'),'Suppe');
 assert.equal(posts,0);
 await click('save');await page.waitForSelector('#overlay',{state:'hidden'});
 assert.equal(posts,1);assert.equal(day.menu,'Suppe');
 assert.match(day.cook,/^(alex|sam)$/);
 day={...day,menu:'',rev:3};await page.evaluate(()=>readPlan());
 await page.waitForFunction(()=>document.querySelector('#meal .label').textContent.includes('menuen'));
 assert.equal(await page.isVisible('#todayWheel'),false);
 queue=true;
 await page.evaluate(()=>ping());
 await page.evaluate(remote);
 await page.evaluate(()=>ping());
 await visible('wheel');
 assert.equal(await page.isVisible('#spin'),false);
 await click('nextWheel');
 assert.equal(await page.evaluate(()=>draft.date),'2026-09-11');
 assert.ok(await page.isVisible('#spin'));
 const key=k=>page.evaluate(k=>familieTv.key(k),k);
 await key('Back');await key('Back');
 day={...day,home:'0000',cook:'',rev:4};
 await page.evaluate(()=>readPlan());
 await visible('todayWheel');
 queue=true;await page.evaluate(()=>ping());
 await visible('wheel');
 assert.equal(await page.locator('#wheelPeople [aria-pressed=true]').count(),3);
 for(const [width,height] of [[1280,720],[800,480],[390,844],[320,640]]){
  await page.setViewportSize({width,height});
  assert.ok(await page.evaluate(()=>{const s=document.querySelector('#overlay .sheet');return s.scrollWidth<=s.clientWidth+1}));
  if(process.env.PREVIEW)await page.screenshot({path:'dist/wheel-'+width+'.png'})
 }
 await page.setViewportSize({width:1280,height:720});
 for(let i=0;i<6&&!(await page.evaluate(()=>familieTv.selected.id==='spin'));i++)await key('Down');
 assert.equal(await page.evaluate(()=>familieTv.selected.id),'spin');
 await key('OK');await visible('accept');
 await key('Right');
 assert.equal(await page.evaluate(()=>familieTv.selected.id),'accept');
 await key('Back');await visible('mealEdit');
 await key('Back');
 assert.equal(posts,1);
 day={...day,home:'2222',rev:5};
 await page.evaluate(()=>readPlan());
 await page.waitForSelector('#todayWheel',{state:'hidden'});
 assert.match(await text('meal'),/Ingen spiser hjemme/);
 assert.deepEqual(errors,[]);
 console.log('PASS reminders, fair and random wheel, attendance, calendar, decline, draft, save and TV request/navigation');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
