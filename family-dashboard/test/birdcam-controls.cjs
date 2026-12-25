'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const pw=require(process.env.PW_MODULE||'playwright');
const {html,nodes}=require('../build.cjs').build();
const policy=nodes.find(n=>n.headers?.['Content-Security-Policy']).headers['Content-Security-Policy'];
const remote=fs.readFileSync(require.resolve('../tv/app/assets/remote.js'),'utf8');
const handle=require('../birdcam/proxy.js')('unused','example.invalid',/^192\.168\.0\.\d+$/);
const valid={host:'example.invalid',origin:'https://example.invalid','x-familie':'1','content-type':'application/json','content-length':'10'};
for(const extra of [{origin:undefined},{origin:'https://other.invalid'},{'x-familie':undefined},{'content-type':'text/plain'},{'content-length':'999'}]){
 let status;
 handle({method:'POST',url:'/familie/birdcam/control',headers:{...valid,...extra},socket:{remoteAddress:'192.168.0.2'}},
 {writeHead(n){status=n},setHeader(){},end(){}},true);
 assert.equal(status,extra['content-length']?413:403)
}
(async()=>{
 const browser=await pw.chromium.launch({executablePath:process.env.PW_EXE});
 try{
  const page=await browser.newPage({hasTouch:true}),commands=[],errors=[];
  await page.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve()});
  page.setDefaultTimeout(4500);
  page.on('pageerror',e=>errors.push(String(e)));
  let state={revision:0,views:{}},queued=false;
  await page.route('**/*',async r=>{
   const p=new URL(r.request().url()).pathname;
   if(p==='/familie')return r.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':policy},body:html});
   if(p.endsWith('player.js'))return r.fulfill({contentType:'application/javascript',body:
    'window.Hls=class{static isSupported(){return true} static Events={}; on(){} loadSource(){} attachMedia(v){v.onplaying()} destroy(){}}'});
   if(p.endsWith('/control')){
    assert.equal(r.request().method(),'POST');
    const req=r.request().postDataJSON();commands.push(req);
    const {action,slot,zoom,name}=req;
    if(action==='list')return r.fulfill({json:state});
    if(['Up','Left','Right','Down'].includes(action))return r.fulfill({json:{moved:true}});
    if(state.revision!==req.revision)return r.fulfill({status:409,body:''});
    if(action==='recall')return r.fulfill({json:{zoom:state.views[slot].zoom}});
    if(action==='save')state.views[slot]={zoom,name:name||'Position '+slot};
    if(action==='delete')delete state.views[slot];
    state.revision++;
    return r.fulfill({json:state})
   }
   if(p.endsWith('puls')){
    if(queued&&new URL(r.request().url()).searchParams.get('tv')==='1'){
     queued=false;
     return r.fulfill({body:'birdcam'})
    }
    return r.fulfill({body:'ok'})
   }
   if(p.endsWith('vejr'))return r.fulfill({status:404,body:''});
   return r.fulfill({json:{days:{},events:[],items:[],groups:[]}})
  });
  const click=s=>page.locator(s).tap(),key=(...keys)=>page.evaluate(keys=>keys.forEach(k=>familieTv.key(k)),keys);
  const wait=()=>page.waitForFunction(()=>!document.querySelector('#birdDock').hasAttribute('aria-busy'));
  await page.goto('https://127.0.0.1:8444/familie');
  await click('#smartOpen');
  await page.locator('#birdOpen.playing').waitFor();
  assert(await page.locator('#birdOpen video').evaluate(v=>v.muted));
  await click('#birdOpen');await page.locator('#birdPad').waitFor();
  for(const [width,height] of [[320,568],[360,780],[390,844],[412,820],[640,360],[741,520],[800,480],[1280,720]]){
   await page.setViewportSize({width,height});
   assert(await page.locator('#birdSetup').isVisible());
   const issues=await page.evaluate(()=>[...document.querySelectorAll('#birdDock button,#birdQuick button,.birdBar button')].filter(b=>{
    const r=b.getBoundingClientRect();
    return r.width&&(r.left<0||r.right>innerWidth||r.bottom>innerHeight||r.top<0||b.scrollWidth>b.clientWidth+1||
     !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))
   }).map(b=>b.textContent));
   if(issues.length)errors.push([width,issues])
  }
  await page.setViewportSize({width:360,height:720});
  await page.waitForTimeout(5300);
  assert(await page.locator('#birdClean').isVisible(),'Phone controls stay available');
  await click('#birdHide');
  assert(await page.locator('#birdSetup').isVisible());
  assert(await page.locator('#birdSound').isVisible());
  await click('#birdReveal');
  const muted=()=>page.locator('#birdPanel video').evaluate(v=>v.muted);
  assert.equal(await muted(),true);
  await click('#birdSound');assert.equal(await muted(),false);
  assert.equal(await page.locator('#birdSound').getAttribute('aria-pressed'),'true');
  await click('#birdPad [data-dir="Left"]');
  const offset=()=>page.locator('#birdPanel video').evaluate(v=>new DOMMatrix(getComputedStyle(v).transform).m41);
  assert(await offset()>0);
  await click('#birdPad [data-dir="Right"]');
  assert.equal(await offset(),0);
  assert.equal(commands.length,0);
  await click('#birdMotor');
  for(const direction of ['Left','Right']){
   await click('#birdPad [data-dir="'+direction+'"]');await wait();
   await page.waitForTimeout(700)
  }
  assert.deepEqual(commands.splice(0).map(c=>c.action),['Left','Right']);
  await click('#birdMotor');
  await click('#birdScale button:last-child');await click('#birdSave');await wait();
  await click('#birdSheet button:first-of-type');
  await page.locator('#birdSheet input').fill('Foderbræt');
  await click('#birdSheet button:first-of-type');await wait();
  assert.deepEqual(state.views[1],{name:'Foderbræt',zoom:1.5});
  await click('#birdPanel .birdBar button');
  await page.waitForFunction(()=>document.querySelector('#birdPanel video').muted);
  await click('#houseClose');
  await page.locator('#birdOpen').waitFor({state:'hidden'});
  await page.setViewportSize({width:960,height:540});await page.evaluate(remote);
  await page.evaluate(()=>{document.querySelector('#wakeHub').hidden=false});
  queued=true;
  await page.evaluate(()=>ping());
  await page.locator('#birdHint').waitFor();
  assert.equal(queued,false);
  assert(await page.locator('#wakeHub').isHidden());
  assert(await muted());
  const pictureOnly=page.locator('#birdPanel.videoOnly');
  await pictureOnly.waitFor({timeout:6500});
  assert.equal(await page.locator('#birdPanel > :visible:not(video)').count(),0);
  assert.equal(await page.evaluate(()=>familieTv.key('Down')),true);
  assert(await muted());
  assert(await page.locator('#birdHint').isVisible());
  await page.waitForTimeout(3000);
  await key('Left');
  const view=await offset();
  await page.waitForTimeout(2350);
  assert(await page.locator('#birdQuick').isVisible(),'Remote use restarts the timer');
  await pictureOnly.waitFor();
  await key('Back');
  assert.equal(await offset(),view);
  assert(await page.locator('#birdQuick').isVisible());
  await key('Back','OK');
  await page.waitForTimeout(5250);
  assert(await page.locator('#birdActions').isVisible(),'Toolbar stays open');
  await key('Back');
  console.log('PASS TV idle hide, first-key wake, navigation reset, toolbar and touch visibility');
  await key('Left','Right','Right');
  assert(await offset()<0);
  assert.equal(commands.filter(c=>c.action==='Left'||c.action==='Right').length,0);
  await key('Back','OK','Left','Left','Left','OK');
  assert.equal(await page.locator('#birdMotor').getAttribute('aria-pressed'),'true');
  await key('Left','Left','Right');await wait();
  assert.equal(commands.filter(c=>c.action==='Left').length,1);
  assert.equal(commands.at(-1).action,'Left');
  await page.waitForTimeout(700);
  await key('Right');await wait();
  assert.deepEqual(commands.filter(c=>['Left','Right'].includes(c.action)).map(c=>c.action),['Left','Right']);
  await page.waitForTimeout(700);
  await key('Back','OK','OK','OK');assert.equal(await page.locator('#birdScale button:nth-child(2)').innerText(),'2×');
  queued=true;
  await Promise.all([page.waitForResponse(r=>r.url().includes('/puls?')),page.evaluate(()=>ping())]);
  assert.equal(queued,false);
  assert.equal(await page.locator('#birdScale button:nth-child(2)').innerText(),'2×');
  await key('Right');
  assert.equal(await page.evaluate(()=>familieTv.key('OK')),'native');
  await page.keyboard.press('Enter');assert.equal(await muted(),false);
  await page.keyboard.press('Enter');assert.equal(await muted(),true);
  await key('Right','Right','OK');await wait();
  await key('OK','OK');await wait();
  assert.equal(state.views[2].zoom,2);
  await key('OK','Right','Right','OK');await wait();await key('OK','OK');await wait();
  assert.equal(commands.at(-1).action,'recall');
  assert.equal(await page.locator('#birdScale button:nth-child(2)').innerText(),'1,5×');
  await key('OK','Right','Right','OK');await wait();await key('OK','Down','Down','OK');
  await key('OK');assert.equal(commands.at(-1).action,'list');
  await key('Back','Back','Back');
  assert.equal(await page.locator('#birdPanel').isVisible(),true);
  await key('Back');
  assert.equal(await page.locator('#birdScale button:nth-child(2)').innerText(),'1×');
  await key('Back');
  assert.equal(await page.locator('#birdPanel').isVisible(),false);
  // Feed deterministic detections into the real UI. The real model and
  // camera have a separate, opt-in test in birdcam-live.cjs.
  await page.evaluate(()=>{
   window.Worker=class{
    constructor(){window.detector=this}
    terminate(){this.stopped=true}
   };
   Object.defineProperties(document.querySelector('#birdPanel video'),{
    videoWidth:{value:1920},videoHeight:{value:1080}
   });
   document.querySelector('#birdOpen').click()
  });
  await page.waitForFunction(()=>window.detector);
  const birds=(...xs)=>page.evaluate(xs=>window.detector.onmessage({data:{cages:window.testCages,birds:xs.map(x=>({x,y:.5,w:.1,h:.12}))}}),xs);
  await birds(.75,.25);
  await key('Right');assert(await offset()>0);
  await key('Right');assert(await offset()<0);
  const frozen=await offset();
  await birds(.71,.25);assert.equal(await offset(),frozen);
  await key('OK','OK');await birds(.25,.68);
  assert(await offset()>frozen);
  await key('Down');assert.equal(await page.locator('#birdScale button:nth-child(2)').innerText(),'3,5×');
  await birds(.25);await birds(.25);
  assert(await offset()<0);
  await birds(.25);assert.equal(await offset(),0);
  // Two matching worker samples establish the layout.
  await page.evaluate(()=>window.testCages=[.19,.44,.69].map(x=>({x,y:.5,w:.24,h:.23})));
  const beforeCages=commands.length;
  await birds(.16,.18,.66);
  assert.equal(await page.locator('#birdCages button').count(),0);
  assert(await page.locator('#birdSetup.upShortcut').isVisible());
  await birds(.16,.18,.66);
  assert.equal(await page.locator('#birdCages .occupied').count(),2);
  const crop=()=>page.locator('#birdPanel video').evaluate(v=>v.style.clipPath);
  await key('Right');const first=await crop();
  assert(first&&await offset()>0);
  assert(await page.locator('#birdMarks').isHidden());
  assert(await page.locator('#birdPanel .birdBar').isHidden());
  assert(await page.locator('#birdSound').isVisible());
  assert(await page.locator('#birdSetup').isVisible());
  assert.equal(await page.locator('#birdSetup.upShortcut').count(),0);
  await key('Right');assert((await crop())!==first&&await offset()<0);
  await key('Left');assert.equal(await crop(),first);
  await key('OK','Down');
  assert.equal(await page.locator('#birdPanel > :visible:not(video)').count(),0);
  await key('Back');assert.equal(await crop(),first);
  assert.equal(await page.locator('#birdCageNumber').innerText(),'Bur 1');
  await key('OK','OK');assert.equal(await crop(),'');
  await key('OK','OK');assert.equal(await crop(),first);
  await birds(.22,.66);await birds();await birds();await birds();
  assert.equal(await crop(),first);
  // One inconsistent result must not interrupt a selected view. A
  // confirmed move discards the old crop and stale occupancy.
  await page.evaluate(()=>window.testCages.forEach(c=>{c.x+=.1;c.y-=.1}));
  await birds();assert.equal(await crop(),first);
  await birds();assert.equal(await crop(),'');
  assert.equal(await page.locator('#birdCages .occupied').count(),0);
  await key('Right');assert(await crop()&&await crop()!==first);
  await key('Back');assert.equal(await crop(),'');
  await page.evaluate(()=>{delete window.familieTv;document.querySelector('#birdPanel').birdKey('OK');document.querySelector('#birdPanel').birdKey('Back')});
  await page.setViewportSize({width:390,height:844});
  await click('#birdCages [aria-label="Bur 2"]');
  assert(await crop());
  const second=await crop();
  await click('#birdClean');
  assert.equal(await page.locator('#birdPanel > :visible:not(video)').count(),0);
  await page.locator('#birdPanel video').tap();
  assert.equal(await crop(),second);
  assert(await page.locator('#birdClean').isVisible());
  assert(await page.locator('#birdActions').isHidden());
  await click('#birdBrowse button:nth-child(2)');
  assert.equal(await crop(),'');
  await click('#birdBrowse button:nth-child(2)');
  assert(await page.locator('#birdSound').isVisible());
  await click('#birdHide');
  await page.evaluate(()=>window.testCages=[]);
  await birds();await birds();await birds();await birds();
  assert.equal(await page.locator('#birdCages button').count(),0);
  assert(await page.locator('#birdPad').isVisible());
  assert(await page.locator('#birdSetup').isVisible());
  assert.equal(commands.length,beforeCages);
  await click('#birdPanel .birdBar button');
  await page.waitForFunction(()=>window.detector.stopped);
  await birds(.25);assert.equal(await page.locator('#birdMarks button').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS controls, sound, positions, stable cage framing, grouping, follow, touch and TV navigation')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
