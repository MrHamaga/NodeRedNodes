'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Readable}=require('node:stream');
const {canaryTone,canarySong,canaryMotion,canaryWinner,canaryNeighbors,canaryPens}=require('../web/canary.js');
const pw=require(process.env.PW_MODULE||'playwright');
let {html,nodes}=require('../build.cjs').build();
let policy=nodes.find(n=>n.headers?.['Content-Security-Policy']).headers['Content-Security-Policy'];
const remote=fs.readFileSync(require.resolve('../tv/app/assets/remote.js'),'utf8');
const boxes=[.14,.38,.62,.86].map(x=>({x,y:.5,w:.24,h:.4,kind:'single',male:0}));
assert(canaryNeighbors(boxes[0],boxes[1]));
assert(!canaryNeighbors(boxes[0],boxes[2]));
assert(!canaryNeighbors(boxes[0],{...boxes[1],y:.8}));
const layout=boxes.map((b,i)=>({...b,kind:['double','right','split','single'][i],male:[1,0,1,0][i]}));
assert.deepEqual(canaryPens(layout).map(p=>[p.w,p.male]),[[.48,true],[.12,true],[.12,false],[.24,false]]);
const bins=new Float32Array(512).fill(-96);
assert.equal(canaryTone(bins,50),0);
bins[40]=-35;
assert.equal(canaryTone(bins,50),2000);
bins[6]=-14;
assert.equal(canaryTone(bins,50),0);
assert(!canarySong(Array(20).fill(2300)));
assert(canarySong([1500,2300,1600,2300,1600,0,0,1600,2200,2000]));
const pixels=new Uint8Array(24*24*4);
assert.equal(canaryMotion(pixels,pixels.map(()=>64)),-1);
const bird={cues:Array(12).fill({tone:2100,motion:.85})};
assert.equal(canaryWinner([bird,{...bird}]),undefined);
assert.equal(canaryWinner([{},bird]),bird);
assert.equal(canaryWinner([{cues:bird.cues.concat(Array(6).fill({tone:0,motion:.85}))}]),undefined);

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'birdcam-test-'));
const host='127.0.0.1:8444',origin='https://'+host;
const handler=require('../birdcam/proxy.js')(dir,host,/^127\.0\.0\.1$/);
function api(data,headers={},route='cages'){
 return new Promise(resolve=>{
  const raw=data?JSON.stringify(data):'';
  const req=Readable.from([raw]);
  Object.assign(req,{method:data?'POST':'GET',url:'/familie/birdcam/'+route,socket:{remoteAddress:'127.0.0.1'},
   headers:{host,origin,'x-familie':'1','content-type':'application/json','content-length':String(raw.length),...headers}});
  let status;
  handler(req,{writeHead(n){status=n},setHeader(){},end(body){resolve({status,body:body||'',contentType:'application/json'})}},true)
 })
}
(async()=>{
 if(process.env.TV_TEST_ORIGIN){
  // Read only the page. All simulated media, cage writes and remote
  // interactions below stay in the local test browser and temp directory.
  const ca=new (require('node:crypto').X509Certificate)(fs.readFileSync(process.env.TV_CA)).toString();
  html=await new Promise((resolve,reject)=>{
   const req=require('node:https').get(process.env.TV_TEST_ORIGIN+'/familie',{ca},res=>{
    if(res.statusCode!==200)return reject(Error('Dashboard HTTP '+res.statusCode));
    policy=res.headers['content-security-policy'];
    let body='';res.setEncoding('utf8');res.on('data',s=>body+=s);res.on('end',()=>resolve(body))
   });
   req.on('error',reject);req.setTimeout(8000,()=>req.destroy(Error('timeout')))
  });
  assert(html.includes('function ringInView()')&&policy);
  policy=policy.replaceAll(process.env.TV_TEST_ORIGIN,origin)
 }
 const data={revision:0,layout};
 assert.equal((await api(data,{origin:'https://other.invalid'})).status,403);
 assert.equal((await api(data,{'x-familie':undefined})).status,403);
 assert.equal((await api(data,{'content-length':'25000'})).status,413);
 for(const bad of [[layout[0]],[layout[1]],[{...boxes[0],male:2}],[{...boxes[0],x:-1}],
  [{...boxes[0],number:'5A'}],[{...boxes[0],rightNumber:'1234567'}],[{...boxes[0],number:22}]]){
  assert.equal((await api({revision:0,layout:bad})).status,400)
 }
 assert.equal(JSON.parse((await api()).body).revision,0);
 const songs=(data,h)=>api(data,h,'history');
 const event={revision:0,number:'001',box:[240,450,125,230]};
 const report=async()=>JSON.parse((await songs()).body).rows;
 assert.equal((await songs(event,{origin:'https://else.invalid'})).status,403);
 assert.equal((await songs({...event,box:[]})).status,400);
 assert.equal((await songs({...event,number:'A'})).status,400);
 assert.equal((await songs({...event,revision:1})).status,409);
 const realNow=Date.now;
 let now=Date.parse('2026-03-27T22:15:00Z');
 try{
  Date.now=()=>now;
  assert.deepEqual(await report(),[]);
  assert.equal((await songs({...event,extra:'ignored'})).status,200);
  assert.deepEqual(await report(),[{number:'001',box:event.box,start:now,last:now}]);
  now+=60000;await songs(event);await songs(event);
  assert.equal((await report()).length,1);
  assert.equal((await report())[0].last,now);
  now+=121000;await songs(event);
  now+=86400000;await songs({...event,number:'007'});
  await songs({...event,box:[360,450,125,230]});
  const grouped=require('../web/canary.js').canaryHistory(await report());
  assert.equal(grouped.length,2);
  assert.equal(grouped[0].days.size,2);
  assert.equal(grouped[0].count,3);
  assert.equal(grouped[0].number,'007');
  now+=31*86400000;assert.deepEqual(await report(),[])
 }finally{Date.now=realNow}
 console.log('PASS history validation, duplicate viewers, continuous song, distinct days, renumbering and expiry');
 const browser=await pw.chromium.launch({executablePath:process.env.PW_EXE});
 try{
  const page=await browser.newPage({hasTouch:true,viewport:{width:960,height:540}});
  page.setDefaultTimeout(5500);
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(boxes=>{
   window.boxes=boxes;
   window.Worker=class{
    constructor(){window.worker=this;setTimeout(()=>this.onmessage({data:{ready:true}}),10)}
    terminate(){this.stopped=true}
    postMessage(){
     if(!this.stopped)this.onmessage({data:{cages:window.boxes,birds:[.12,.4,.56,.68,.86].map(x=>({x,y:.5,w:.08,h:.16}))}})
    }
   };
   window.playBirds=async v=>{
    const canvas=document.createElement('canvas');
    canvas.width=960;canvas.height=540;
    const ctx=canvas.getContext('2d');
    const sound=window.testAudio=new AudioContext(),audio=sound.createMediaStreamDestination(),osc=sound.createOscillator(),gain=sound.createGain();
    osc.connect(gain);gain.connect(audio);osc.start();
    window.mode='quiet';
    let i=0;
    const draw=()=>{
     i++;
     const active=mode!=='quiet';
     gain.gain.value=active?.2:0;
     osc.frequency.value=i%2?1750:2750;
     ctx.fillStyle='#324041';ctx.fillRect(0,0,960,540);
     for(const x of [.12,.4,.56,.68,.86]){
      ctx.fillStyle='#df7140';ctx.fillRect(x*960-32,232,64,76);
      if(i%2){
       ctx.fillStyle='#ffcf21';
       if(x===.12)ctx.fillRect(x*960-32,232,64,76);
       if(x===.4&&['song','tie'].includes(mode)||x===.56&&['tie','other'].includes(mode)||
          x===.68&&mode==='unmarked')ctx.fillRect(x*960-9,237,18,14)
      }
     }
    };
    draw();window.pulse=setInterval(draw,90);
    const stream=canvas.captureStream(25);
    stream.addTrack(audio.stream.getAudioTracks()[0]);
    // Exercise the same MediaSource playback and muted capture path as hls.js.
    const media=new MediaSource();
    v.src=URL.createObjectURL(media);
    await new Promise(resolve=>media.onsourceopen=resolve);
    const mimeType='video/webm;codecs=vp8,opus';
    const buffer=media.addSourceBuffer(mimeType),queue=[];
    const flush=()=>{if(media.readyState==='open'&&!buffer.updating&&queue.length)buffer.appendBuffer(queue.shift())};
    buffer.onupdateend=flush;
    const recorder=window.recorder=new MediaRecorder(stream,{mimeType});
    recorder.ondataavailable=async e=>{queue.push(await e.data.arrayBuffer());flush()};
    window.stopTestFeed=()=>{
     recorder.ondataavailable=buffer.onupdateend=null;
     clearInterval(window.pulse);
     recorder.stop();
     stream.getTracks().forEach(t=>t.stop());
     sound.close()
    };
    recorder.start(150);
    // Let several chunks arrive before playback so the test doesn't tap
    // controls during a transient buffering event on a busy test machine.
    await new Promise(resolve=>setTimeout(resolve,650));
    await v.play()
   }
  },boxes);
  await page.route('**/*',async r=>{
   const p=new URL(r.request().url()).pathname;
   if(p==='/familie')return r.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':policy},body:html});
   if(p.endsWith('player.js'))return r.fulfill({contentType:'application/javascript',body:
    'window.Hls=class{static isSupported(){return true} static Events={};on(){} loadSource(){} attachMedia(v){if(v.closest("dialog"))playBirds(v);else v.onplaying()} destroy(){window.stopTestFeed?.();delete window.stopTestFeed}}'});
   if(p.endsWith('/history'))return r.fulfill(await songs(r.request().method()==='POST'?r.request().postDataJSON():null));
   if(p.endsWith('/cages')){
    const result=await api(r.request().method()==='POST'?r.request().postDataJSON():null);
    if(useAutomatic&&r.request().method()==='GET'){
     const plan=JSON.parse(result.body);
     delete plan.layout[2].number;
     plan.layout.forEach(c=>c.male=0);
     return r.fulfill({json:plan})
    }
    return r.fulfill(result)
   }
   if(p.endsWith('/control'))errors.push('unexpected camera command');
   if(p.endsWith('puls'))return r.fulfill({body:'ok'});
   if(p.endsWith('vejr'))return r.fulfill({status:404,body:''});
   return r.fulfill({json:{days:{},events:[],items:[],groups:[]}})
  });
  let useAutomatic=false;
  const tap=s=>page.locator(s).tap(),key=(...keys)=>page.evaluate(keys=>keys.forEach(k=>document.querySelector('#birdPanel').birdKey(k)),keys);
  const selected=page.locator('#birdMarks [aria-pressed=true]');
  const tvKey=k=>page.evaluate(k=>familieTv.key(k),k);
  const magnification=()=>page.locator('#birdPanel video').evaluate(v=>new DOMMatrix(getComputedStyle(v).transform).m11);
  async function checkCloseUp(n){
   // Read the ring and dispatch OK in the same frame so a later detector
   // sample cannot remove the target between the observation and key.
   const press=await page.evaluate(()=>{
    const video=document.querySelector('#birdPanel video');
    const zoom=()=>new DOMMatrix(getComputedStyle(video).transform).m11;
    const r=document.querySelector('#birdSinger').getBoundingClientRect();
    const status={before:zoom(),visible:r.width>0&&r.right>0&&r.left<innerWidth,
     playing:!document.querySelector('#birdPanel b').hidden,
     song:document.querySelector('#birdSong').textContent,
     hidden:document.querySelector('#birdPanel').classList.contains('videoOnly')};
    status.key=familieTv.key('OK');
    status.after=zoom();
    return status
   });
   assert(press.visible&&press.playing&&press.key===true&&press.after>press.before,JSON.stringify(press));
   console.log('PASS ring OK zoom',n,press.before,press.after,press.hidden?'from alert':'from full controls');
   assert.equal(await selected.getAttribute('aria-label'),'Fugl '+n);
   assert.equal(await page.locator('#birdFollow').getAttribute('aria-pressed'),'true');
   assert(await page.locator('#birdActions').isHidden());
   assert(await page.locator('#birdQuick').isVisible())
  }
  const waitBird=n=>page.locator('#birdMarks [aria-pressed=true][aria-label="Fugl '+n+'"]').waitFor({state:'attached'});
  const wide=async()=>{
   assert.equal(await selected.count(),0);
   assert.equal(await page.locator('#birdScale button:nth-child(2)').textContent(),'1×');
   assert(await page.locator('#birdPanel video').evaluate(v=>v.muted))
  };
  await page.goto(origin+'/familie');
  await page.evaluate(()=>{window.originalBoxes=boxes;window.boxes=[]});
  await tap('#smartOpen');await tap('#birdOpen');
  await tap('#birdSetup');
  await page.locator('#birdSheet:has-text("Søger efter bure")').waitFor();
  await key('Back');
  await tap('#birdSetup');
  await page.evaluate(()=>window.boxes=window.originalBoxes);
  await page.locator('#birdPlan').waitFor();
  await tap('#birdMale');await tap('#birdJoin');
  assert.equal(await page.locator('#birdPens button').count(),3);
  await tap('#birdPens button:nth-child(2)');await tap('#birdDivide');
  await key('OK');
  assert.equal(await page.locator('#birdPens .hasMale').count(),2);
  await page.setViewportSize({width:390,height:844});
  const field=page.getByRole('textbox',{name:'Burnummer'});
  const setNumber=async(i,n)=>{
   await tap('#birdPens button:nth-child('+i+')');
   await field.tap();await field.fill(n);await field.press('Enter');
   assert.equal(await field.inputValue(),n)
  };
  await setNumber(1,'004');
  await setNumber(2,'21');await setNumber(3,'22');
  await tap('#birdDivide');
  await tap('#birdDivide');
  await tap('#birdMale');
  assert.deepEqual(await page.locator('#birdPens button').allTextContents(),['004 ♂','21 ♂','22','4']);
  const numbered=layout.map(b=>({...b}));
  numbered[0].number='004';numbered[2].number='21';numbered[2].rightNumber='22';
  for(const [width,height] of [[320,568],[640,360],[800,480],[960,540]]){
   await page.setViewportSize({width,height});
   // The resize handler repositions the cage buttons at the next paint.
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   assert(await page.evaluate(()=>[...document.querySelectorAll('#birdPlan button:not([hidden]),#birdNumber')].every(b=>{
    const r=b.getBoundingClientRect();
    return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b
   })),String(width))
  }
  await tap('#birdApply');await page.locator('#birdCages .hasMale').first().waitFor();
  assert.deepEqual(JSON.parse((await api()).body),{revision:1,layout:numbered});
  assert.equal(await page.locator('#birdCages [data-number="004"]').count(),1);
  await tap('#birdCages [data-number="22"]');
  assert.equal(await page.locator('#birdCageNumber').innerText(),'Bur 22');
  await key('Back');
  assert.equal((await api(data)).status,409);
  // Start a fresh, untouched phone session after the editing session.
  await page.setViewportSize({width:390,height:844});
  await page.reload();await tap('#smartOpen');await tap('#birdOpen');
  await page.locator('#birdCages [data-number="004"]').waitFor();
  const ring=page.locator('#birdSinger'),song=page.locator('#birdSong');
  const cue=page.locator('#birdCue');
  async function checkCue(n){
   await cue.waitFor();
   assert.equal(await cue.innerText(),'♪ Bur '+n);
   assert(await ring.isVisible());
   assert.deepEqual(await page.locator('#birdPanel.videoOnly > :visible:not(video),#birdDock > :visible')
    .evaluateAll(els=>els.map(e=>e.id)),['birdDock','birdSinger','birdCue']);
   const rect=await ring.boundingBox();
   assert(rect.x+rect.width/2>0&&rect.x+rect.width/2<page.viewportSize().width)
  }
  await page.waitForTimeout(1100);
  await wide();
  assert(await ring.isHidden());
  await tap('#birdSound');assert(await page.locator('#birdPanel video').evaluate(v=>!v.muted));
  await tap('#birdSound');await wide();
  const logged=page.waitForResponse(r=>r.url().endsWith('/history')&&r.request().method()==='POST');
  await page.evaluate(()=>window.mode='song');
  await ring.waitFor();
  assert.equal(await song.textContent(),'♪ Bur 004 · Mulig sanger');
  await waitBird(2);
  assert.equal((await logged).status(),200);
  assert.equal((await report())[0].number,'004');
  assert.equal(await page.locator('#birdFollow').getAttribute('aria-pressed'),'true');
  await tap('#birdSong');
  assert(await page.locator('#birdPanel.inCage').count());
  await key('OK');
  assert.equal(await page.locator('#birdMarks [aria-pressed=true]').getAttribute('aria-label'),'Fugl 2');
  await key('Back');
  await page.evaluate(()=>window.mode='tie');
  // The recorder and MediaSource both buffer media. Wait for the new
  // evidence to reach the player, then check the ambiguous state holds.
  await page.locator('#birdSong:has-text("Kan ikke se hvilken fugl")').waitFor();
  await page.waitForTimeout(500);
  assert(await ring.isHidden());
  assert((await song.textContent()).includes('Kan ikke se hvilken fugl'));
  assert(!(await song.textContent()).includes('Bur'));
  await tap('#birdClean');
  assert(await cue.isHidden()&&await ring.isHidden());
  const unmarked=page.waitForResponse(r=>r.url().endsWith('/history')&&r.request().method()==='POST'&&r.request().postDataJSON().number==='22');
  await page.evaluate(()=>window.mode='unmarked');
  await checkCue('22');
  assert.equal((await unmarked).status(),200);
  const badge=await cue.boundingBox();
  await page.touchscreen.tap(badge.x+badge.width/2,badge.y+badge.height/2);
  await page.locator('#birdSong:has-text("Bur 22")').waitFor();
  assert(await cue.isHidden());
  await wide();
  assert.deepEqual(JSON.parse((await api()).body),{revision:1,layout:numbered});
  await page.evaluate(()=>window.mode='quiet');
  await song.waitFor({state:'hidden'});
  await tap('#birdHistory');
  await page.locator('.songRow:has-text("Bur 22")').waitFor();
  assert.equal(await page.locator('.songRow').count(),2);
  await tap('.songRow:has-text("Bur 22")');
  await page.locator('#birdSheet h2:has-text("Bur 22")').waitFor();
  await tap('.songRow');
  await page.locator('#birdSheet p:has-text("Tidspunkt")').waitFor();
  await key('Back','Back','Back');
  await tap('#birdSetup');
  try{await page.locator('#birdPlan').waitFor()}catch(e){
   console.error(errors,await page.evaluate(()=>({
    mode:document.querySelector('#birdDock').dataset.mode,
    status:document.querySelector('#birdPanel').innerText,
    focus:document.activeElement.id,ready:document.querySelector('#birdPanel video').readyState
   })));throw e
  }
  assert.equal(await field.inputValue(),'004');
  await setNumber(1,'');
  await tap('#birdDivide');
  assert.equal(await page.locator('#birdPens .hasMale').count(),1);
  await key('Back');
  assert.equal(await page.locator('#birdCages .hasMale').count(),2);
  const old=await page.locator('#birdCages button').first().elementHandle();
  await page.evaluate(()=>{
   const b=boxes[2];
   boxes.splice(2,1,{...b,x:.56,w:.12},{...b,x:.68,w:.12})
  });
  await old.waitForElementState('hidden');
  assert.equal(await page.locator('#birdCages .hasMale').count(),2);
  assert.equal(await page.locator('#birdCages [data-number="22"]').count(),1);
  assert.equal(await page.locator('#birdCages button').count(),4);
  await page.evaluate(()=>boxes.forEach(b=>b.y-=.1));
  await page.locator('#birdCages .hasMale').first().waitFor({state:'detached'});
  await page.evaluate(()=>boxes.forEach(b=>b.y+=.1));
  await page.locator('#birdCages .hasMale').first().waitFor();
  await tap('#birdPanel .birdBar button');
  await page.setViewportSize({width:960,height:540});
  // The Familie TV route uses the same song analysis and wide start.
  useAutomatic=true;
  await page.reload();assert.equal(await page.evaluate(remote),true);
  for(const k of ['Right','Right','Right','Right','OK','Right','Down','OK'])await tvKey(k);
  await page.locator('#birdCages [data-number="004"]').waitFor();
  await wide();
  assert.equal(await page.locator('#birdCages .hasMale').count(),0);
  await page.evaluate(()=>window.mode='other');
  await waitBird(3);
  await page.locator('#birdSong:has-text("Følger mulig sanger · Bur 2")').waitFor({state:'attached'});
  await page.locator('#birdPanel.videoOnly').waitFor({timeout:8000});
  await cue.waitFor({state:'hidden'});
  assert.equal(await tvKey('Down'),true);
  assert(await page.locator('#birdPanel video').evaluate(v=>v.muted));
  assert(await ring.isVisible());
  assert.equal(await tvKey('Down'),'native');
  await page.keyboard.press('Enter');
  assert(await page.locator('#birdPanel video').evaluate(v=>!v.muted));
  await page.locator('#birdPanel.videoOnly').waitFor({timeout:8000});
  assert.equal(await page.locator('#birdPanel > :visible:not(video)').count(),0);
  assert(await page.locator('#birdPanel video').evaluate(v=>!v.muted));
  await page.evaluate(()=>window.mode='song');
  await waitBird(2);
  await checkCue('004');
  const since=Date.now();
  await cue.waitFor({state:'hidden',timeout:4200});
  assert(Date.now()-since>2200);
  await page.waitForTimeout(900);
  // A brief MediaSource stall can clear the estimate. Check
  // that the same singer is still tracked without restarting the cue.
  await page.locator('#birdSong:has-text("Følger mulig sanger · Bur 004")').waitFor({state:'attached',timeout:1700});
  assert.equal(await selected.getAttribute('aria-label'),'Fugl 2');
  assert.equal(await page.locator('#birdPanel > :visible:not(video)').count(),0);
  assert(await page.locator('#birdPanel video').evaluate(v=>!v.muted));
  console.log('PASS brief singer ring and cage number, expiry during sustained song, touch and TV wake');
  const expiredZoom=await magnification();
  await tvKey('OK');
  assert.equal(await magnification(),expiredZoom);
  assert(await ring.isVisible());
  assert.equal(await tvKey('Down'),'native');
  await page.keyboard.press('Enter');
  await tvKey('Back');await page.waitForTimeout(950);await wide();
  assert((await song.innerText()).includes('OK for nærbillede'));
  await checkCloseUp(2);
  await page.evaluate(()=>window.mode='tie');
  await page.waitForFunction(()=>document.querySelector('#birdSong').textContent.includes('Kan ikke se hvilken fugl'));
  await tvKey('Back');await wide();
  assert(await ring.isHidden());
  await tvKey('OK');assert(await page.locator('#birdActions').isVisible());
  await tvKey('Back');await wide();
  await page.evaluate(()=>window.mode='other');
  await page.locator('#birdSong:has-text("Bur 2")').waitFor();
  await checkCloseUp(3);
  await tvKey('OK');await tvKey('Up');
  await page.locator('#birdSheet.songLog .songRow').first().waitFor();
  await tvKey('Back');
  await tvKey('Back');await wide();
  await tvKey('Back');
  // Cold start on the Birdcam profile. Use the actual TV adapter and two
  // different singers, with a quiet interval and a manual override.
  useAutomatic=false;
  await page.evaluate(()=>localStorage.setItem('familie.tvProfile','birds'));
  await page.reload();
  await page.evaluate(()=>{
   // The synthetic audio generator is the first context. Model a TV
   // that requires a native OK before the second (analysis) can run.
   window.AudioContext=class extends AudioContext{
    constructor(...args){
     super(...args);
     if(window.testAudio){window.analysis=this;this.suspend()}
    }
   }
  });
  assert.equal(await page.evaluate(remote),true);
  await page.locator('#birdCages [data-number="004"]').waitFor();
  await wide();
  await page.waitForFunction(()=>window.testAudio&&document.querySelector('#birdCages .hasMale'));
  await page.locator('#birdSong:has-text("Aktivér")').waitFor();
  await page.evaluate(()=>document.addEventListener('keydown',()=>testAudio.resume(),{once:true}));
  assert.equal(await tvKey('OK'),'native');
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>window.analysis?.state==='running');
  await wide();
  await page.evaluate(()=>window.mode='song');
  await ring.waitFor();
  assert.match(await song.textContent(),/Bur 004/);
  await waitBird(2);
  assert.equal(await page.locator('#birdFollow').getAttribute('aria-pressed'),'true');
  assert(await page.locator('#birdPanel video').evaluate(v=>v.muted));
  await page.evaluate(()=>window.mode='quiet');
  await song.waitFor({state:'hidden'});
  assert.equal(await selected.getAttribute('aria-label'),'Fugl 2');
  await page.evaluate(()=>window.mode='other');
  await waitBird(3);
  assert.match(await song.textContent(),/Følger mulig sanger · Bur 21/);
  await page.locator('#birdPanel.videoOnly').waitFor({timeout:8000});
  await page.evaluate(()=>window.mode='unmarked');
  await waitBird(4);
  await checkCue('22');
  await checkCloseUp(4);
  assert(await cue.isHidden());
  assert.match(await song.textContent(),/Følger mulig sanger · Bur 22/);
  assert(await page.locator('#birdSetup.upShortcut').isVisible());
  await page.evaluate(()=>window.mode='song');
  await page.waitForFunction(()=>document.querySelector('#birdSong').textContent.includes('Bur 004'));
  await page.locator('#birdPanel.videoOnly').waitFor({timeout:8000});
  // The next singer is outside the chosen close-up. A cage label alone
  // must not redirect OK. Wake first, then navigate to another bird.
  const heldZoom=await magnification();
  await tvKey('OK');
  assert.equal(await magnification(),heldZoom);
  assert(await page.locator('#birdQuick').isVisible());
  assert.equal(await selected.getAttribute('aria-label'),'Fugl 4');
  await page.waitForFunction(()=>!document.querySelector('#birdPanel b').hidden);
  console.log('PASS one OK on visible or temporary ring zooms in and stays on that bird, expired ring only wakes');
  await tvKey('Left');
  assert.equal(await selected.getAttribute('aria-label'),'Fugl 3');
  await page.waitForTimeout(1200);
  assert.equal(await selected.getAttribute('aria-label'),'Fugl 3');
  await tvKey('Back');
  await tvKey('Up');
  await page.locator('#birdPlan').waitFor();
  assert(await page.locator('#birdNumber').isHidden());
  assert.deepEqual(await page.locator('#birdPens button').allTextContents(),['004 ♂','21 ♂','22','4']);
  await tvKey('Back');await tvKey('Back');
  await page.locator('#birdPanel').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('familie.tvProfile')),'birds');
  assert.equal(JSON.parse((await api()).body).revision,1);
  console.log('PASS phone numbering, split cages, cancellation, reload and TV labels');
  assert.deepEqual(errors,[]);
  console.log('PASS phone and both TV entries start wide, follow only singers and show cage numbers. Manual override, mute and shared plan preserved.');
  console.log('PASS shared cage plan, divider editing, muted live audio, movement, ambiguity, exclusion and camera changes')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>{
 if(fs.existsSync(path.join(dir,'cages.json')))fs.unlinkSync(path.join(dir,'cages.json'));
 if(fs.existsSync(path.join(dir,'songs.json')))fs.unlinkSync(path.join(dir,'songs.json'));
 fs.rmdirSync(dir)
});
