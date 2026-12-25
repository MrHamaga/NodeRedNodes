'use strict';
// Exercise the candidate UI against real HTTPS HLS. No control requests, audio
// playback, frame exports or changes to the running dashboard.
const fs=require('node:fs'),path=require('node:path'),https=require('node:https');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {html,nodes}=require('../build.cjs').build();
const policy=nodes.find(n=>n.headers?.['Content-Security-Policy']).headers['Content-Security-Policy'];
const home=new URL(process.env.BIRDCAM_ORIGIN);
assert.equal(home.protocol,'https:');
const deployed=process.argv.includes('--deployed');
const origin=deployed?home.origin:'https://127.0.0.1:8444',base='/familie/birdcam/';
const ca=new (require('node:crypto').X509Certificate)(fs.readFileSync(process.env.BIRDCAM_CA||
 path.join(process.env.LOCALAPPDATA,'FamilieNodeRed','Familie-NodeRED-CA.cer'))).toString();
const serve=require('../birdcam/proxy.js')(path.resolve(__dirname,'../dist'),'127.0.0.1:8444',/^127\.0\.0\.1$/);
const server=require('node:http').createServer((req,res)=>{
 req.headers.host='127.0.0.1:8444';serve(req,res,true)
});
function stream(file){
 return new Promise((resolve,reject)=>{
  const req=https.get(new URL(file===null?'/familie':base+file,home),{ca},res=>{
   const data=[];
   res.on('data',d=>data.push(d));
   const csp=res.headers['content-security-policy'];
   res.on('end',()=>resolve({status:res.statusCode,headers:csp?{'content-security-policy':csp}:{},contentType:res.headers['content-type'],body:Buffer.concat(data)}))
  });
  req.setTimeout(24000,()=>req.destroy(Error('Camera timeout')));
  req.on('error',reject)
 })
}
(async()=>{
 if(!deployed)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:960,height:540}});
  const errors=[],blocked=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
  await page.addInitScript(()=>{
   window.samples=[];
   window.Worker=class extends Worker{
    constructor(...args){
     super(...args);
     this.addEventListener('message',({data})=>{
      samples.push({t:performance.now(),ready:data.ready,birds:data.birds?.length,error:data.error,reason:data.reason})
     })
    }
   }
  });
  await page.context().route('**/*',async r=>{
   const u=new URL(r.request().url()),p=u.pathname;
   if(u.origin===origin&&p===base+'history')return r.fulfill({json:{rows:[],recorded:false}});
   if(u.origin!==origin||r.request().method()!=='GET'||p.endsWith('/control')){
    blocked.push(p);return r.abort()
   }
   if(p==='/familie')return r.fulfill(deployed?await stream(null):{contentType:'text/html',headers:{'Content-Security-Policy':policy},body:html});
   if(p===base+'cages')return r.fulfill(deployed?await stream('cages'):{json:{revision:0,layout:[]}});
   if(p.startsWith(base+'detector/')){
    if(deployed)return r.fulfill(await stream(p.slice(base.length)));
    const res=await fetch('http://127.0.0.1:'+server.address().port+p);
    if(!res.ok)console.log(p,res.status);
    return r.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())})
   }
   if(p.startsWith(base)&&/^(player\.js|[\w-]+\.(m3u8|mp4))$/.test(p.slice(base.length))){
    try{return await r.fulfill(await stream(p.slice(base.length)))}catch{return r.abort()}
   }
   if(p.endsWith('puls'))return r.fulfill({body:'ok'});
   if(p.endsWith('/vejr'))return r.fulfill({json:{ts:Date.now(),current:{temperature_2m:6,weather_code:1,is_day:1,wind_speed_10m:5,apparent_temperature:3},hours:[]}});
   return r.fulfill({json:{days:{},events:[],items:[],groups:[]}})
  });
  await page.goto(origin+'/familie');
  if(deployed)assert(await page.evaluate(()=>ping.toString().includes('puls?v=overview82')));
  await page.evaluate(()=>document.querySelector('#birdOpen').click());
  await page.locator('#birdPanel b').waitFor({timeout:35000});
  console.log('Live resolution',await page.locator('#birdPanel video').evaluate(v=>[v.videoWidth,v.videoHeight]));
  const moves=await page.evaluate(()=>{
   const video=document.querySelector('#birdPanel video'),panel=document.querySelector('#birdPanel');
   const t=performance.now();
   const offsets=['Left','Right','Right'].map(key=>{
    panel.birdKey(key);
    return new DOMMatrix(getComputedStyle(video).transform).m41
   });
   panel.birdKey('Back');
   return {offsets,ms:performance.now()-t}
  });
  console.log('Three digital presses',moves);
  assert(moves.offsets[0]>0&&moves.offsets[2]<0);
  await page.waitForFunction(()=>samples.length||document.querySelector('#birdCount').textContent.includes('utilgængelig'),null,{timeout:50000});
  console.log('Detector',await page.evaluate(()=>samples[0]||document.querySelector('#birdCount').textContent));
  assert(await page.evaluate(()=>samples[0]?.ready));
  if(process.env.BIRDCAM_PAIR==='1'){
   await page.waitForFunction(()=>{
    const panel=document.querySelector('#birdPanel');
    const marks=document.querySelectorAll('#birdCages button.occupied');
    if(marks.length<2)return false;
    const video=panel.querySelector('video');
    const selected=()=>video.style.clipPath;
    panel.birdKey('Right');
    const first=selected();
    panel.birdKey('Right');
    const second=selected();
    panel.birdKey('Left');
    const switched=first&&second&&first!==second&&selected()===first;
    const clear=panel.classList.contains('inCage')&&!document.querySelector('#birdMarks').getClientRects().length;
    panel.birdKey('Back');
    return !!(switched&&clear&&!selected())
   },null,{timeout:45000});
   console.log('PASS switching between two live cages, clear view and Back')
  }
  await page.waitForTimeout(Number(process.env.BIRDCAM_SECONDS||15)*1000);
  const samples=await page.evaluate(()=>window.samples);
  console.log('Live samples',samples.length-1,'with birds',samples.filter(s=>s.birds>0).length,'max birds',Math.max(...samples.map(s=>s.birds||0)));
  assert(samples.length>=3&&!samples.some(s=>s.error));
  const total=await page.locator('#birdCages button').count();
  console.log('Visible cage openings',total);
  if(total){
   assert(await page.locator('#birdSetup').isVisible());
   await page.locator('#birdSetup').click();
   await page.locator('#birdPlan').waitFor({timeout:5000});
   await page.locator('#birdMale').click();
   await page.locator('#birdCancel').click();
   assert(await page.locator('#birdPlan').isHidden());
   console.log('PASS live cage editor, local toggle and cancel')
  }
  if(process.env.BIRDCAM_ANALYSER==='1'){
   // Exercise the real muted HLS path without saving a plan or assigning a
   // sex to any bird. Only count available spectra. Discard all media.
   const frames=await page.evaluate(async()=>{
    const video=document.querySelector('#birdPanel video');
    let frames=0;
    const tone=canaryTone;
    window.canaryTone=(bins,hz)=>{
     if(bins.some(Number.isFinite))frames++;
     return tone(bins,hz)
    };
    const monitor=canaryMonitor(video,()=>[],()=>{});
    try{
     monitor.start();
     await new Promise(resolve=>setTimeout(resolve,3000))
    }finally{monitor.stop();window.canaryTone=tone}
    return frames
   });
   console.log('Muted camera audio samples',frames);
   assert(frames>5)
  }
  assert(await page.locator('#birdPanel video').evaluate(v=>v.muted&&!v.paused));
  // Optional positive control after the unmodified live test. Replace only the
  // detector's input in this test with a pair of moving reference photos.
  if(process.env.BIRDCAM_REFERENCE){
   await page.evaluate(async url=>{
    const img=new Image();img.src=url;await img.decode();
    const original=CanvasRenderingContext2D.prototype.drawImage;
    window.shift=0;
    CanvasRenderingContext2D.prototype.drawImage=function(...args){
     if(!(args[0] instanceof HTMLVideoElement)||this.canvas.width!==960)return original.apply(this,args);
     this.setTransform(960/300,0,0,540/300,0,0);
     this.fillStyle='#56795b';this.fillRect(0,0,300,300);
     if(window.shift===null)return;
     original.call(this,img,15+window.shift,60,112,112);
     original.call(this,img,167,122,112,112)
    }
   },'data:image/jpeg;base64,'+fs.readFileSync(process.env.BIRDCAM_REFERENCE).toString('base64'));
   await page.waitForFunction(()=>!document.querySelector('#birdDock').classList.contains('browsing')&&
    document.querySelectorAll('#birdMarks button').length===2&&
    document.querySelectorAll('#birdMarks button:not([hidden])').length===2,null,{timeout:8000});
   const key=(...keys)=>page.evaluate(keys=>keys.forEach(k=>document.querySelector('#birdPanel').birdKey(k)),keys);
   const pan=()=>page.locator('#birdPanel video').evaluate(v=>new DOMMatrix(getComputedStyle(v).transform).m41);
   await key('Right');assert(await pan()>0);
   await key('Right');assert(await pan()<0);
   await key('Left','OK');
   await page.evaluate(()=>window.shift=24);
   const before=await pan();
   await page.waitForFunction(x=>new DOMMatrix(getComputedStyle(document.querySelector('#birdPanel video')).transform).m41<x-15,before,{timeout:5000});
   await key('OK','Down','Back');
   assert.equal(await pan(),0);
   await page.locator('#birdMarks button').first().click();
   assert.notEqual(await pan(),0);
   await page.evaluate(()=>window.shift=null);
   await page.locator('#birdMarks button').first().waitFor({state:'detached',timeout:6000});
   assert.equal(await pan(),0);
   console.log('PASS reference birds, switching, following motion, touch selection and loss recovery')
  }
  await page.locator('#birdPanel .birdBar button').click();
  assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
  console.log('PASS real stream, digital pan, local inference, no control or external requests')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{if(server.listening)server.close()});
