'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const {html}=require('../build.cjs').build();
const remote=fs.readFileSync(process.env.TV_REMOTE||'tv/app/assets/remote.js','utf8');

(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720},hasTouch:true});
  page.setDefaultTimeout(4000);
  const errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  const rooms=[35,52,15].map((volume,i)=>({name:'Rum '+(i+1),volume,mute:false}));
  const groups=[{key:'pair',rooms:rooms.slice(0,2),state:'playing',title:'Musik',stop:true},
    {key:'single',rooms:rooms.slice(2),state:'playing',title:'Radio',stop:true}];
  const cfg={mode:'start',zones:['Rum 1'],extra:{back:''}};
  let hold;
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.pathname==='/familie')return route.fulfill({contentType:'text/html',body:html});
   if(url.pathname==='/SmartSettings'){
    if(url.searchParams.has('radio'))return route.fulfill({json:cfg});
    if(req.method()==='GET')return route.fulfill({json:{groups,missing:[]}});
    const cmd=req.postDataJSON();
    writes.push(cmd);
    if(hold)await hold;
    const room=rooms.find(r=>r.name===cmd.room);
    if(room.volume!==cmd.previous)return route.fulfill({status:409,json:{error:'Konflikt'}});
    room.volume=cmd.value;
    return route.fulfill({json:{note:'Ok'}});
   }
   if(url.pathname.endsWith('puls'))return route.fulfill({body:'ok'});
   if(url.pathname.endsWith('fotos'))return route.fulfill({json:{items:{}}});
   if(url.pathname.endsWith('kalender'))return route.fulfill({json:{mode:'off'}});
   return route.fulfill({status:404,body:''});
  });
  const key=(k,n=1)=>page.evaluate(([k,n])=>{
   for(let i=0;i<n;i++)familieTv.key(k);
   return familieTv.selected.getAttribute('aria-label')||familieTv.selected.id;
  },[k,n]);
  const slider=i=>page.locator('.sLevel input').nth(i-1);
  const confirm=page.locator('#sConfirm');
  const open=async()=>{
   await page.locator('#radioOpen').click();
   await slider(1).waitFor();
   await page.waitForSelector('#sStart:enabled');
  };
  await page.goto('http://mock.local/familie');
  await open();
  // A real touch still prompts immediately for any target over 40, even a reduction.
  await slider(2).tap({position:{x:Math.round((await slider(2).boundingBox()).width*.46),y:16}});
  await confirm.waitFor();
  assert.equal(await slider(2).inputValue(),'52');
  await page.click('#sNo');
  await page.click('#sClose');
  const first='Lydstyrke · Rum 1',second='Lydstyrke · Rum 2',third='Lydstyrke · Rum 3';
  for(const theme of ['sund','winamp','modern','blue','gray','jul']){
   await page.evaluate(theme=>localStorage.setItem('familie.theme',theme),theme);
   await page.reload();
   await page.evaluate(remote);
   await open();
   assert.equal(await key('Down',2),first,theme);
   assert.equal(await key('Up'),'sStop',theme);
   assert.equal(await key('Right'),'sRadio',theme);
   if(theme==='sund'){
    await key('OK');
    await page.waitForSelector('#radioClose');
    assert(await page.isHidden('#sonosPanel'));
    assert.equal(await key('Back'),'sRadio');
    await page.waitForSelector('#sStop:enabled');
    assert(await page.isHidden('#radioPanel'));
   }
   assert.equal(await key('Left'),'sStop',theme);
   assert.equal(await key('OK'),'sNo',theme);
   assert.match(await page.textContent('#sQuestion'),/Stop alle/);
   assert.equal(await key('Back'),'sStop',theme);
   assert.equal(await key('Down'),first,theme);
   assert.equal(await key('Down'),second,theme);
   assert.equal(await key('Down'),third,theme);
   assert.equal(await key('Up',2),first,theme);
   assert(await slider(1).evaluate(el=>el.clientWidth>150&&el.closest('.sheet').scrollWidth<=el.closest('.sheet').clientWidth));
   if(process.env.PREVIEW)await page.screenshot({path:'dist/tv-volume-'+theme+'.png'});
  }
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now()+1000));
  const tick=ms=>page.clock.runFor(ms);
  const settled=async(action=()=>tick(500))=>{
   const original=await slider(1).elementHandle();
   await action();
   await original.waitForElementState('hidden');
  };
  await key('Right',19);
  await tick(450);
  await key('Right');
  await tick(499);
  assert.equal(await slider(1).inputValue(),'55');
  assert.equal(await page.locator('.sLevel output').first().textContent(),'55');
  assert(await confirm.isHidden());
  await tick(1);
  assert.match(await page.textContent('#sQuestion'),/Rum 1 til 55/);
  assert.deepEqual(writes,[]);
  await key('Right');
  await settled(()=>key('OK'));
  assert.deepEqual(writes,[{action:'volume',room:'Rum 1',key:'pair',value:55,previous:35}]);
  assert.equal(await key('Left',3),first);
  await settled();
  await key('Right');
  await settled();
  assert.deepEqual(writes.map(c=>c.value),[55,52,53]);
  await key('Left',13);
  await settled();
  await key('Right');
  await tick(500);
  assert(await confirm.isVisible());
  await key('Back');
  assert.equal(await slider(1).inputValue(),'40');
  await key('Down',2);
  await key('Right',11);
  await tick(500);
  assert(await confirm.isVisible());
  await key('Back');
  assert.equal(await slider(3).inputValue(),'15');
  assert.equal(writes.length,4);
  // Moving to another room or continuing while Sonos is slow must preserve both edits.
  let release;
  hold=new Promise(resolve=>{release=resolve});
  await key('Right');
  const post=page.waitForRequest(r=>r.method()==='POST');
  await tick(500);
  await post;
  await key('Right',2);
  await key('Up');
  await key('Left');
  await tick(500);
  assert.equal(writes.length,5);
  await settled(release);
  assert.deepEqual(writes.slice(4).map(c=>[c.room,c.previous,c.value]),[
   ['Rum 3',15,16],['Rum 3',16,18],['Rum 2',52,51]]);
  // A stale adjustment must not overwrite a volume set elsewhere.
  await key('Left');
  rooms[1].volume=31;
  await settled();
  assert.equal(await page.textContent('#sNote'),'Konflikt');
  assert.equal(await slider(2).inputValue(),'31');
  assert.equal(await key('Left'),second);
  await key('Back');
  await tick(600);
  assert.equal(writes.length,8);
  assert.deepEqual(errors,[]);
  console.log('PASS Sonos TV navigation, held arrows, confirmations, queued edits and touch');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
