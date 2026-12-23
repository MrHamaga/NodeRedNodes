const assert=require('node:assert/strict');
const pw=require(process.env.PW_MODULE||'playwright');
const site=require('../site.example.json');
const html=require('../build.cjs').build({...site,blueTitle:process.env.BLUE_TITLE || 'Sam og Alex'}).html;
(async()=>{
 const browser=await pw.chromium.launch({executablePath:process.env.PW_EXE});
 try{
 const page=await browser.newPage({viewport:{width:1024,height:600},timezoneId:'Europe/Copenhagen'});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const time='2026-12-20T14:00:00+01:00';
 await page.clock.setFixedTime(new Date(time));
 const today='2026-12-20',monday='2026-12-21';
 let days={[today]:{date:today,home:'0012',menu:'Pasta med tomatsauce',cook:'sam',rev:2}};
 days['2026-12-26']={date:'2026-12-26',home:'0110',menu:'Risengrød',cook:'kim',rev:4};
 days['2026-12-22']={date:'2026-12-22',home:'0000',menu:'Pizza',cook:'takeaway',rev:1};
 days['2026-12-23']={date:'2026-12-23',home:'0000',menu:'Suppe',cook:'',rev:1};
 days['2026-12-25']={date:'2026-12-25',home:'0000',menu:'',cook:'ude',rev:1};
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
 const strip=()=>page.locator('#week .day').allTextContents();
 assert.deepEqual(await strip(),['Søn20','Man21','Tir22','Ons23','Tor24','Fre25','Lør26']);
 assert.equal(await txt('#wn'),'Uge 51–52');
 assert.equal(await page.locator('#week .today[aria-current=date]').textContent(),'Søn20');
 const missingDates=()=>page.locator('#week .day:has(.missingCook)').allTextContents();
 assert.deepEqual(await missingDates(),['Man21','Ons23','Tor24']);
 assert.equal(await page.locator('#week [aria-description="Mangler madansvarlig"]').count(),3);
 const assignedDates=()=>page.locator('#week .day:has(.avatar)').allTextContents();
 assert.deepEqual(await assignedDates(),['Søn20','Lør26']);
 assert.equal(await page.locator('#week .today').getAttribute('aria-description'),'Sam laver mad');
 assert.equal(await page.locator('#week .avatar svg').count(),2);
 for(let i=0;i<7;i++){
  const day=page.locator('#week .day').nth(i);
  await day.click();
  assert.equal(await txt('#editorDay'),await day.getAttribute('aria-label'));
  assert.equal(await page.evaluate(()=>draft.date),'2026-12-'+(20+i));
  if(i===6)assert.equal(await page.inputValue('#menu'),'Risengrød');
  await page.click('#overlay .close');
 }
 await page.click('#wn');
 assert.equal(await txt('#weektitle'),'Uge 51');
 assert.equal(await txt('#rows .row:first-child .when small'),'14/12');
 await page.click('#next');
 await page.waitForSelector('#rows .row:nth-child(6) .menu:text("Risengrød")');
 assert.deepEqual(await page.locator('#rows .row:has(.missingCook) .when small').allTextContents(),['21/12','23/12','24/12','27/12']);
 assert.equal(await txt('#rows .row:first-child .when small'),'21/12');
 await page.click('#daytab');
 await page.waitForSelector('#tomorrow.missing');
 for(const [instant,dates] of [
  ['2026-12-20T23:00:00Z',['Man21','Tir22','Ons23','Tor24','Fre25','Lør26','Søn27']],
  ['2026-12-31T22:59:59Z',['Tor31','Fre1','Lør2','Søn3','Man4','Tir5','Ons6']],
  ['2026-12-31T23:00:00Z',['Fre1','Lør2','Søn3','Man4','Tir5','Ons6','Tor7']],
  ['2027-03-28T22:00:00Z',['Man29','Tir30','Ons31','Tor1','Fre2','Lør3','Søn4']]
 ]){
  await page.clock.setFixedTime(new Date(instant));
  await page.evaluate(()=>clock());
  assert.deepEqual(await strip(),dates);
  assert.equal(await txt('#wn'),dates[0]==='Man21'?'Uge 52':dates[0]==='Man29'?'Uge 13':'Uge 53–1');
 }
 await page.clock.setFixedTime(new Date(time));
 await page.evaluate(()=>clock());
 await page.waitForSelector('#tomorrow.missing');
 await page.click('#meal');
 assert.equal(await page.inputValue('#menu'),'Pasta med tomatsauce');
 await page.click('#overlay .close');
 const portrait=await page.screenshot({clip:{x:0,y:0,width:90,height:160},type:'jpeg'});
 await page.route('**/familie/fotos?id=b1234567890',r=>r.fulfill({contentType:'image/jpeg',body:portrait}));
 await page.evaluate(()=>updateImages({b1234567890:{v:1}}));
 await page.waitForSelector('.photo.portrait #scenery',{timeout:3000});
 assert(await page.locator('#frameLabel').evaluate(el=>el.hidden));
 assert.equal(await page.locator('#scenery').evaluate(el=>getComputedStyle(el).objectFit),'contain');
 await page.locator('#scenery').press('Enter');await page.waitForSelector('#largePic');
 await page.click('#hidePic');await page.evaluate(()=>updateImages({}));
 await require('./idle.cjs')(page,time);
 for(const [width,height] of [[1024,600],[1280,800],[800,480],[390,844],[360,800],[320,640]]){
  await page.setViewportSize({width,height});
  const metrics=await page.evaluate(()=>{
   const box=s=>document.querySelector(s).getBoundingClientRect();
   const overlap=(a,b)=>box(a).bottom>box(b).top+1;
   return {photo:box('.hero').height,overflow:document.documentElement.scrollWidth>innerWidth,overlap:(innerWidth>740?overlap('#nextEvent','.people'):overlap('#tomorrow','.people')||overlap('.week','#nextEvent')||box('.member:last-child .replies').bottom>innerHeight+1)||overlap('.people','.week')||overlap('#tomorrow','.week'),height:document.documentElement.scrollHeight,
   clipped:[...document.querySelectorAll('.replies button,.member .who,#meal small,#tomorrow')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className)}
  });
  console.log(width,JSON.stringify(metrics));
  // Keep attendance above the fold on phones; preserve the landscape frame.
  if(width>=741) assert(metrics.photo>height*.48);
  else assert(metrics.photo>=132&&metrics.photo<=200);
  if(process.env.PREVIEW&&[1024,390,800].includes(width))await page.screenshot({path:'dist/home-'+width+'.png',fullPage:true});
  if(metrics.overflow||metrics.overlap||metrics.clipped.length||width>=741&&metrics.height>height+1)errors.push('layout '+width)
 }
 await page.setViewportSize({width:1024,height:600});
 await require('./themes.cjs')(page);
 // Exercise the portrait path with the fictional profiles, without live photos.
 await page.evaluate(()=>{
  document.querySelectorAll('.member .avatar svg').forEach((svg,i)=>{
   svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
   svg.style.backgroundColor=svg.parentNode.style.backgroundColor;
   portraits[people[i]]='data:image/svg+xml,'+encodeURIComponent(svg.outerHTML);
  });
  portraitRefresh();
 });
 await page.waitForSelector('.member .who img');
 const cookPhotoMatches=async (day,id)=>page.evaluate(([day,id])=>
   document.querySelector('#week .day[data-val="'+day+'"] .avatar img').src===portraits[id],[day,id]);
 assert(await cookPhotoMatches(0,'sam'));
 assert(await cookPhotoMatches(6,'kim'));
 const firstPortrait=()=>page.locator('.member:first-child .avatar').evaluate(el=>+getComputedStyle(el).opacity);
 const answer=async (i,v)=>{await page.click('.member:nth-child('+i+') [data-answer="'+v+'"]');await page.waitForSelector('.member [data-answer]:enabled',{timeout:3500})};
 await answer(1,1);assert.equal(days[today].home,'1012');assert.equal(days[today].menu,'Pasta med tomatsauce');
 assert.equal(await firstPortrait(),1);
 await answer(1,2);assert.equal(days[today].home,'2012');
 assert(await firstPortrait()<1);
 if(process.env.PREVIEW)await page.locator('#people').screenshot({path:'dist/attendance.png'});
 await answer(1,2);assert.equal(days[today].home,'0012');
 assert.equal(await firstPortrait(),1);
 assert.equal(await page.locator('.member:first-child [aria-pressed=true]').count(),0);
 conflict=true;days[today].menu='Lasagne';days[today].rev++;
 await answer(2,2);assert.equal(days[today].home,'0012');assert.match(await txt('#meal'),/Lasagne/);conflict=false;
 await page.click('#tomorrow');await page.click('[data-do=cook][data-val=alex]');await page.click('#save');
 await page.waitForSelector('#overlay',{state:'hidden',timeout:3000});assert.equal(days[monday].cook,'alex');assert.equal(posts,5);
 assert.deepEqual(await missingDates(),['Ons23','Tor24']);
 assert(await cookPhotoMatches(1,'alex'));
 await page.click('#week .day[data-val="1"]');
 await page.click('[data-do=cook][data-val=""]');
 await page.click('#save');
 await page.waitForSelector('#tomorrow.missing');
 assert.deepEqual(await missingDates(),['Man21','Ons23','Tor24']);
 assert.deepEqual(await assignedDates(),['Søn20','Lør26']);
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
