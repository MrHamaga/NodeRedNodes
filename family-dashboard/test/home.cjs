const assert=require('node:assert/strict');
const pw=require(process.env.PW_MODULE||'playwright');
const html=require('../build.cjs').build().html;
(async()=>{
 const browser=await pw.chromium.launch({executablePath:process.env.PW_EXE});
 try{
 const page=await browser.newPage({viewport:{width:1024,height:600},timezoneId:'Europe/Copenhagen'});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const time='2026-12-20T14:00:00+01:00';
 await page.clock.setFixedTime(new Date(time));
 const today='2026-12-20',monday='2026-12-21';
 let days={[today]:{date:today,home:'0012',menu:'Pasta med tomatsauce',cook:'sam',rev:2}};
 let cal={mode:'titles',at:time,until:'2027-06-21',events:[
 [0,'2026-12-18','2026-12-22','Weekendtur'],
 [0,'2026-12-19','2026-12-21','Besøg'],
 [3,today+'T14:35:00+01:00',today+'T16:00:00+01:00','Korprøve'],
 [4,monday+'T09:00:00+01:00',monday+'T11:00:00+01:00','Morgenløb']
 ]};
 let conflict=false,fail=false,posts=0;
 await page.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),p=url.pathname;
  if(p==='/familie')return r.fulfill({contentType:'text/html',body:html});
  if(p.endsWith('puls'))return r.fulfill({body:'ok'});
  if(p.endsWith('fotos'))return r.fulfill({json:{items:{}}});
  if(p.endsWith('kalender'))return r.fulfill({json:cal,status:fail?503:200});
  if(p.endsWith('vejr'))return r.fulfill({json:{ts:Date.parse(time),current:{temperature_2m:6,weather_code:1,is_day:1,wind_speed_10m:5,apparent_temperature:3},hours:[]}});
  if(p.endsWith('madplan')){
   if(req.method()==='POST'){
    posts++;const a=req.postDataJSON();
    if(conflict||a.rev!==(days[a.date]?.rev||0))return r.fulfill({status:409,json:{error:'Konflikt'}});
    a.rev++;days[a.date]=a;return r.fulfill({json:{day:a}})
   }
   const t=Date.parse(url.searchParams.get('from'));
   return r.fulfill({json:{days:Object.fromEntries(Object.entries(days).filter(([k])=>Date.parse(k)>=t&&Date.parse(k)<t+7*86400000))}})
  }
  return r.fulfill({status:404,body:''})
 });
 await page.goto('http://127.0.0.1/familie');
 await page.waitForSelector('#tomorrow.missing',{timeout:3500}).catch(e=>{throw Error(errors.join()||e.message)});
 const txt=s=>page.locator(s).innerText();
 assert.match(await txt('#nextEvent'),/om 35 min/);assert.match(await txt('#nextEvent'),/I morgen/);
 assert.equal(await page.locator('.slot').count(),3);
 assert.match(await txt('#meal'),/Pasta/);assert.match(await txt('#meal'),/2 mangler svar/);
 const portrait=await page.screenshot({clip:{x:0,y:0,width:90,height:160},type:'jpeg'});
 await page.route('**/familie/fotos?id=b1234567890',r=>r.fulfill({contentType:'image/jpeg',body:portrait}));
 await page.evaluate(()=>updateImages({b1234567890:{v:1}}));
 await page.waitForSelector('.photo.portrait #scenery',{timeout:3000});
 assert.equal(await page.locator('#scenery').evaluate(el=>getComputedStyle(el).objectFit),'contain');
 await page.locator('#scenery').press('Enter');await page.waitForSelector('#largePic');
 await page.click('#hidePic');await page.evaluate(()=>updateImages({}));
 for(const [width,height] of [[1024,600],[1280,800],[800,480],[390,844],[360,800],[320,640]]){
  await page.setViewportSize({width,height});
  const metrics=await page.evaluate(()=>{
   const box=s=>document.querySelector(s).getBoundingClientRect();
   const overlap=(a,b)=>box(a).bottom>box(b).top+1;
   return {overflow:document.documentElement.scrollWidth>innerWidth,overlap:overlap('#nextEvent','.people')||overlap('.people','.week')||overlap('#tomorrow','.week'),height:document.documentElement.scrollHeight,
   clipped:[...document.querySelectorAll('.replies button,.member .who,#meal small,#tomorrow')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className)}
  });
  console.log(width,JSON.stringify(metrics));
  if(process.env.PREVIEW&&[1024,390,800].includes(width))await page.screenshot({path:'dist/home-'+width+'.png',fullPage:true});
  if(metrics.overflow||metrics.overlap||metrics.clipped.length||width>=741&&metrics.height>height+1)errors.push('layout '+width)
 }
 await page.setViewportSize({width:1024,height:600});
 const answer=async (i,v)=>{await page.click('.member:nth-child('+i+') [data-answer="'+v+'"]');await page.waitForSelector('.member [data-answer]:enabled',{timeout:3500})};
 await answer(1,1);assert.equal(days[today].home,'1012');assert.equal(days[today].menu,'Pasta med tomatsauce');
 await answer(1,2);assert.equal(days[today].home,'2012');
 await answer(1,2);assert.equal(days[today].home,'0012');
 conflict=true;days[today].menu='Lasagne';days[today].rev++;
 await answer(2,2);assert.equal(days[today].home,'0012');assert.match(await txt('#meal'),/Lasagne/);conflict=false;
 await page.click('#tomorrow');await page.click('[data-do=cook][data-val=alex]');await page.click('#save');
 await page.waitForSelector('#overlay',{state:'hidden',timeout:3000});assert.equal(days[monday].cook,'alex');assert.equal(posts,5);
 await page.click('.member .who');await page.waitForSelector('#profileCal');await page.click('#daytab');
 assert.match(await txt('.member:first-child .upcoming'),/Morgenløb/);
 await page.click('.member:first-child .upcoming');
 assert.equal(await page.locator('#calFilters .chosen').innerText(),'Alex');
 await page.keyboard.press('Escape');
 assert.equal(await page.isVisible('#agenda'),false);
 cal.events=[];cal.at='2026-12-18T08:00:00Z';await page.evaluate(()=>pullCalendar());
 assert.equal(await page.isVisible('#calWarning'),true);
 cal.events=[[0,monday,'2026-12-22','<test>']];cal.at=time;await page.evaluate(()=>pullCalendar());
 assert.match(await txt('#nextEvent'),/Hele dagen/);assert.match(await txt('#nextEvent'),/<test>/);assert.equal(await page.isVisible('#calWarning'),false);
 fail=true;await page.evaluate(()=>pullCalendar());assert.equal(await page.isVisible('#calWarning'),true);assert.match(await txt('#nextEvent'),/<test>/);
 await page.click('#nextEvent');await page.waitForSelector('#calFilters');
 assert.deepEqual(errors,[]);console.log('PASS attendance, conflict, weekly boundary, profiles, calendar and layout')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
