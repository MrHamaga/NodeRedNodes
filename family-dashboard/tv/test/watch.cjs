const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=require('../../site.example.json');
const assets='../app/assets/';
const remote=fs.readFileSync(require.resolve(assets+'remote.js'),'utf8'),watch=fs.readFileSync(require.resolve(assets+'watch.js'),'utf8');
const channels=Array.from({length:11},(_,i)=>'ch'+(i+1));
const actions=[...channels,'guide','disney','netflix','max','dr','youtube','pluto','spotify','remoteplay','ps5','inputs','live'];
(async()=>{
 const {tvAssets}=await import('../watch-config.mjs');
 const source=require(assets+'football.json');
 const stock=tvAssets(source);
 assert.deepEqual(stock.guide.defaults,[]);
 assert.equal(stock.guide.stations.find(([k])=>k==='tv3max')[1].length,1);
 assert.throws(()=>tvAssets(source,{channels:{ch1:-1}}));
 const {guide:catalog}=tvAssets(source,{
   channels:Object.fromEntries(channels.map((id,i)=>[id,101+i])),
   ps5Input:'example/passthrough',favourites:['AGF','Liverpool','Barcelona']
 });
 const {html}=require('../../build.cjs').build(site);
 fs.mkdirSync('out',{recursive:true});
 const browser=await chromium.launch();
 try{
  for(const width of [960,1280,1920]){
   const page=await browser.newPage({viewport:{width,height:width*9/16}});
   const errors=[];
   const live=process.env.TV_FEED_TEST==='1';
   let offline=false,partial=false,footballCalls=0;
   const now=Date.now();
   let programmeRequests=0;
   const programmes=process.env.TV_PROGRAMME_TEST==='1'?JSON.parse(fs.readFileSync('out/programmes.json','utf8')):null;
   const demo=Object.fromEntries(channels.slice(0,10).map((id,i)=>[id,[
     [now+1800000,now+3600000,'Nyhederne'],
     [now-1800000,now+1800000,i===0?'Wales – Danmark':i===1?'En meget lang titel med mange ord som skal forkortes på kortet':'Program '+i],
     [now-3600000,now-1800000,'Slut']
   ]]));
   const sample=site=>live?fs.readFileSync('out/'+site+'.tsv','utf8').trim().split(/\r?\n/).map(x=>x.split('\t')):
     site==='campo'?[[now+600000,'A','B','','Viaplay','TV3+'],[now+660000,'C','D','','Disney+'],
     [now+670000,'E','F','','Viaplay'],[now+700000,'G','H','','TV 2 SPORT X'],[now+720000,'I','J','','TV 2 PLAY'],[now+600000,'QPR','Wolves','','TV3+','Viaplay']]:
     [[now+600000,'A','B','Premier League','Viaplay Sport','TV3 Plus'],[now+660000,'C','D','La Liga','Disney Plus'],
      [now+700000,'G','H','Serie A','TV2 Play'],[now+600000,'Queens Park Rangers','Wolverhampton','Championship','Viaplay Sport']];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>{
    const p=new URL(r.request().url()).pathname;
    if(p.endsWith('/tv-programmes')){
      programmeRequests++;
      return offline?r.abort():r.fulfill({json:programmes||demo});
    }
    if(p.includes('/tv-guide/')){
      const site=p.split('/').pop();
      if(offline||partial&&site==='tvbolden')return r.abort();
      return r.fulfill({json:{saved:partial?now-7200000:now,rows:sample(site)}});
    }
    if(p==='/familie')return r.fulfill({contentType:'text/html',body:html});
    if(p.endsWith('player.js'))return r.fulfill({contentType:'application/javascript',body:'window.Hls=class{static isSupported(){return false}}'});
    if(p.endsWith('puls'))return r.fulfill({body:'ok'});
    if(p.endsWith('fodbold')){
     if(++footballCalls>1)return r.fulfill({status:503,body:''});
     return r.fulfill({json:{day:'2026-12-01',next:[],results:[],leagues:[
      {name:'Liga A',teams:[]},{name:'Liga B',teams:[]}
     ]}})
    }
    if(p.endsWith('vejr'))return r.fulfill({status:404,body:''});
    return r.fulfill({json:{days:{},events:[],items:[],groups:[]}})
   });
   const start=async()=>{
    await page.goto('https://dashboard.example.invalid/familie');
    assert(await page.evaluate(remote));await page.evaluate(c=>{window.tvCatalog=c;window.tvStars=[]},catalog);assert(await page.evaluate(watch));
   };
   const key=async(...keys)=>{let response;for(const k of keys)response=await page.evaluate(k=>familieTv.key(k),k);return response};
   const visible=s=>page.locator(s).isVisible();
   const profile=()=>page.evaluate(()=>localStorage.getItem('familie.tvProfile'));
   await start();
   assert.equal(programmeRequests,0);
   await key('Left');
   assert.equal(await page.evaluate(()=>familieTv.selected.id),'watchOpen');
   await key('OK');assert(await visible('#seTv'));assert(!await visible('#tvProfiles'));
   await page.waitForSelector('.station:not(.idle)',{timeout:3000});
   assert.equal(programmeRequests,1);
   assert(await page.locator('#seTv').evaluate(d=>d.scrollHeight<=d.clientHeight+1));
   assert.equal(footballCalls,0);assert.equal(await profile(),null);
   assert.equal(await key('Down','OK'),'watch:ch1');
   if(width===1280)await page.screenshot({path:programmes?'out/now-playing.png':'out/now-playing-demo.png'});
   if(!programmes){
     assert.equal(await page.locator('.station.chosen strong').innerText(),'Wales – Danmark');
     assert.match(await page.locator('.programme').innerText(),/30 min tilbage[\s\S]*Næste kl.*Nyhederne/);
     assert.equal(await page.locator('.station.idle').count(),1);
     assert.match(await page.locator('.station.idle').innerText(),/TV3 MAX/);
     const progress=await page.locator('.station.chosen').evaluate(el=>parseFloat(el.style.getPropertyValue('--elapsed')));
     assert(progress>=50&&progress<51);
   }
   assert.equal(await key('Up','Right','OK'),'lineups');
   await key('Right','OK');
   await page.waitForSelector('.tvStandings',{timeout:3500});
   assert((await page.locator('#tvFootball').innerText()).includes('Tilbage Se TV'));
   await key('Right');assert((await page.locator('.tvStandings').innerText()).includes('Liga B'));
   await key('Back');assert(await visible('#footballOpen.chosen'));assert(!await visible('#tvFootball'));
   await key('OK','OK');assert(!await visible('#tvFootball'));
   await key('Right','OK');await page.waitForSelector('.fixture.active',{timeout:3500});
   await key('Left','Up');assert.equal(await page.locator('.manage').count(),0);
   await key('Right','Back','Up','Left','OK');
   assert(await visible('#tvProfiles'));assert(!await visible('#seTv'));
   await key('Down');assert(await visible('#seTv'));assert(!await visible('#tvProfiles'));
   await key('Back');assert.equal(await profile(),null);
   await key('Right','Right','OK','Left','Left','OK');
   assert(await visible('#seTv'));assert((await page.locator('#seTv > footer').innerText()).includes('Madplan'));
   await key('Back');assert(await visible('#plan'));
   await start();
   await key('OK');assert(await visible('#tvProfiles'));assert(!await visible('#seTv'));
   await key('Right','OK');
   await page.waitForSelector('.watchHint',{timeout:3500});
   await key('OK');assert(await visible('#seTv'));
   assert.deepEqual(await page.locator('#seTv button').evaluateAll(bs=>bs.filter(b=>b.scrollWidth>b.clientWidth+1||b.getBoundingClientRect().bottom>innerHeight).map(b=>b.innerText)),[]);
   assert(await page.locator('#seTv .choices').evaluateAll(grids=>grids.every(g=>g.clientWidth>=innerWidth*.89)));
   if(width===1280)await page.screenshot({path:'out/se-tv.png'});
   assert.equal(await key('Right','OK'),'lineups');
   assert(await visible('#lineupsOpen.chosen'));
   assert.equal(await key('Down','Up','OK'),'lineups');
   if(width===1280)await page.screenshot({path:'out/lineups-menu.png'});
   await key('Left');
   assert(await visible('#matchOpen.chosen'));
   await key('OK');await page.waitForSelector('#matchGuide .fixture.active',{timeout:3500});
   assert(await page.locator('#matchGuide header').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   const guideText=()=>page.locator('#matchGuide').innerText();
   assert((await guideText()).includes('TVbolden'));
   assert(await page.locator('#matchGuide').evaluate(e=>e.scrollHeight<=e.clientHeight+1));
   if(width===1280&&live)await page.screenshot({path:'out/guide.png'});
   if(live){
    for(let i=0;i<150;i++){
      const active=page.locator('.fixture.active');
      if((await active.locator('.where').innerText()).startsWith('Disney+'))break;
      const previous=await active.innerText();
      await key('Down');
      if(previous===await active.innerText())break;
    }
    assert.equal(await key('OK'),'watch:disney');
    if(width===1280)await page.screenshot({path:'out/disney-in-mine.png'});
   }
   if(!live){
    assert.equal(await page.locator('#matchGuide .tabs .on').innerText(),'Mine kanaler inkl. Disney+');
    assert.equal(await page.locator('.fixture').count(),3);
    assert.equal(await key('OK'),'watch:ch5');
    await key('Down');
    assert.equal(await page.locator('.fixture.active .where').innerText(),'Disney+');
    assert.equal(await key('OK'),'watch:disney');
    await key('Down');assert((await guideText()).includes('uenige'));
    assert.equal(await key('OK'),'watch:ch1');
   }
   await key('Right');assert.equal(await key('OK'),'watch:disney');
   if(!live)assert.equal(await page.locator('.fixture').count(),1);
   if(width===1280&&live)await page.screenshot({path:'out/disney-guide.png'});
   if(live){await key(...Array(6).fill('Down'));assert.equal(await key('OK'),'watch:disney')}
   await key('Right');
   if(!live){
    assert.equal(await page.locator('.fixture').count(),6);
    assert.equal(await key('Down','OK'),true);
    assert((await guideText()).includes('Ingen genvej'));
   }
   assert(await page.locator('.fixture.unavailable').first().isVisible());
   assert(await page.locator('.fixture.unavailable .kick').first().evaluate(e=>+getComputedStyle(e).opacity<.8));
   if(live&&width===1280)await page.screenshot({path:'out/dimmed.png'});
   await key('Right');assert(await visible('#matchGuide .manage.active'));
   await key('Up');assert(await visible('.alerts.active'));
   assert.equal(await key('OK'),'alerts:off');
   await key('Right','Left');assert((await guideText()).includes('slået fra'));
   assert.equal(await key('Up','OK'),'alerts:on');
   await key('Down');
   await key('OK');assert(await visible('.team.active'));
   assert((await guideText()).includes('15 min.'));
   const name=await page.locator('.team.active span').innerText();
   const set=await key('OK');assert.deepEqual(JSON.parse(decodeURIComponent(set.slice(6))),[name]);
   await key('Right','OK');assert.equal(await page.locator('.team.saved').count(),2);
   if(width===1280&&live)await page.screenshot({path:'out/teams.png'});
   await key('Back');assert((await guideText()).includes('2 valgt'));
   if(!live){
    assert.equal(await page.locator('.fixture').count(),1);
    assert.equal(await key('Down','OK'),'watch:ch5');
    await key('Up')
   }
   await key('OK','OK','Right');assert.equal(await key('OK'),'stars:%5B%5D');
   await key('Back','Back');assert(await visible('#matchOpen.chosen'));
   partial=true;await key('OK');await page.getByText(/Delvis oversigt/).waitFor({timeout:3000});
   assert((await guideText()).includes('gemt'));
   await key('Back');partial=false;offline=true;await key('OK');
   await page.getByText(/Kampguiden er ikke/).waitFor({timeout:3000});
   offline=false;await key('OK');await page.waitForSelector('.fixture.active');
   await key('Back','Down');
   if(!programmes){
     offline=true;
     const advance=ms=>page.evaluate(stamp=>{
       Date.now=()=>stamp;
       document.dispatchEvent(new Event('visibilitychange'));
     },now+ms);
     const failed=page.waitForEvent('requestfailed',r=>r.url().endsWith('/tv-programmes'));
     await advance(1800000);await failed;
     assert.equal(await page.locator('.station.chosen strong').innerText(),'Nyhederne');
     await advance(3600000);
     assert.equal(await page.locator('.station.idle').count(),11);
     offline=false;
   }
   for(let i=0;i<actions.length;i++){
    assert.equal(await key('OK'),'watch:'+actions[i]);
    await key('Right');
    if(i%4===3)await key('Down');
   }
   await key('OK');assert(await visible('#tvProfiles'));assert(!await visible('#seTv'));
   await key('Back');assert(await visible('#tvFootball'));
   await start();await key('OK','Up');assert.equal(await key('OK'),'watch:ps5');
   await key('Back','Back','OK','Right','OK');
   assert(!await visible('#seTv'));assert(await visible('#birdPanel'));
   await key('Back','Left','OK');assert(await visible('#seTv'));
   assert.equal(await key('Right','OK'),'lineups');
   await key('Right','OK');await page.getByText(/Prøv igen/).filter({visible:true}).first().waitFor({timeout:3500});
   await key('Back','Back');assert.equal(await profile(),'birds');
   await key('Right','OK','Right','OK');
   assert(!await visible('#tvFootball'));assert(!await visible('#seTv'));
   await page.evaluate(()=>localStorage.setItem('familie.tvProfile','football'));
   await start();
   await page.evaluate(()=>document.getElementById('tvFootball').close());
   await key('OK');assert(!await visible('#seTv'));assert(await visible('#tvProfiles'));
   await page.reload();assert(await page.evaluate(remote));
   await page.evaluate(c=>{window.tvReminders=false;window.tvCatalog=c},catalog);assert(await page.evaluate(watch));
   await key('OK','OK');await page.waitForSelector('.fixture.active');
   await key('Left');
   assert((await guideText()).includes('3 valgt'));
   assert((await guideText()).includes('slået fra'));
   assert.equal(await key('Back','Right','OK'),'lineups');
   await key('Left','OK');await page.waitForSelector('.fixture.active');await key('Left');
   assert.equal(await key('Up','OK'),'alerts:on');await key('Down');
   if(live&&width===1280)await page.screenshot({path:'out/mine-hold.png'});
   await key('OK');
   assert.deepEqual(await page.locator('.team.saved span').allTextContents(),catalog.defaults);
   if(width===1280&&live)await page.screenshot({path:'out/teams.png'});
   await page.reload();assert(await page.evaluate(remote));
   await page.evaluate(c=>window.tvCatalog=c,stock.guide);assert(await page.evaluate(watch));
   await key('OK','Down');assert.equal(await key('OK'),true);
   assert.equal(await page.locator('#seTv button.chosen').getAttribute('aria-disabled'),'true');
   await key('Up','Up');assert.equal(await key('OK'),true);
   assert.deepEqual(errors,[]);
   console.log('PASS direct Se TV, Fodbold and Back, unchanged profiles, restricted settings, favourites, guide, lineups, offline and 23 destinations at',width);
   await page.close()
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
