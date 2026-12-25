'use strict';
const fs=require('fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
let {html,nodes}=require('../../build.cjs').build();
let policy=nodes.find(n=>n.headers?.['Content-Security-Policy']).headers['Content-Security-Policy'];
const remote=fs.readFileSync(process.env.TV_REMOTE_JS||require.resolve('../app/assets/remote.js'),'utf8');
const handler=require('../../havekamera/proxy.js')('unused','example.test',/^192\.0\.2\.\d{1,3}$/);
for(const [extra,code] of [[{method:'POST'},403],[{headers:{host:'other.test'}},403],
 [{socket:{remoteAddress:'192.0.3.2'}},403],[{headers:{host:'example.test',origin:'https://outside.test'}},403],
 [{headers:{host:'example.test','sec-fetch-site':'cross-site'}},403],
 [{headers:{host:'example.test',referer:'https://outside.test/'}},403],
 [{socket:{remoteAddress:'192.0.2.2'},url:'/familie/birdcam/garden/part0.ts'},410],
 [{socket:{remoteAddress:'::ffff:192.0.2.123'},url:'/familie/birdcam/garden/part0.ts'},410],
 [{tls:false},403],[{url:'/familie/birdcam/garden/../camera.json'},404],
 [{url:'/familie/birdcam/garden/part0.ts'},410]]){
 let result;
 handler({url:'/familie/birdcam/garden/index.m3u8',method:'GET',headers:{host:'example.test'},
  socket:{remoteAddress:'192.0.2.1'},...extra},{writeHead(n){result=n},end(){}},extra.tls!==false);
 assert.equal(result,code)
}
(async()=>{
 const origin=process.env.TV_TEST_ORIGIN||'https://127.0.0.1:8444';
 if(process.env.TV_TEST_ORIGIN){
  const ca=new (require('node:crypto').X509Certificate)(fs.readFileSync(process.env.TV_CA)).toString();
  html=await new Promise((resolve,reject)=>{
   const req=require('node:https').get(origin+'/familie',{ca},res=>{
    if(res.statusCode!==200)return reject(Error('Dashboard HTTP '+res.statusCode));
    policy=res.headers['content-security-policy'];
    let body='';res.setEncoding('utf8');res.on('data',s=>body+=s);res.on('end',()=>resolve(body))
   });
   req.on('error',reject);req.setTimeout(8000,()=>req.destroy(Error('timeout')))
  });
  assert(html.includes('startGarden')&&policy)
 }
 const browser=await chromium.launch();
 try{
  for(const width of [960,1280,1920]){
   const page=await browser.newPage({viewport:{width,height:width*9/16},hasTouch:true});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   page.setDefaultTimeout(5000);
   await page.route('**/*',async r=>{
    const p=new URL(r.request().url()).pathname;
    if(p==='/familie'){
     return r.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':policy},body:html})
    }
    if(p.endsWith('player.js'))return r.fulfill({contentType:'application/javascript',body:
     'window.Hls=class{static isSupported(){return true} static Events={}; on(){} loadSource(u){this.url=u} attachMedia(v){if(this.url.includes("/garden/")){window.gardenLoads=(window.gardenLoads||0)+1;window.testPlayer=this;v.play=async()=>{}} v.onplaying()} destroy(){this.gone=true}}'});
    if(p.endsWith('puls'))return r.fulfill({body:'ok'});
    if(p.endsWith('vejr'))return r.fulfill({status:404,body:''});
    return r.fulfill({json:{days:{},events:[],items:[],groups:[]}})
   });
   // Mock inference only. Exercise the real dashboard, TV adapter and playback events.
   function mock(){
    window.scans=window.stops=0;
    window.gardenDetect=(video,callback)=>{
     if(!gardenPanel.open||document.hidden||video!==gardenPanel.querySelector('video'))throw Error('Inactive detector');
     window.detected=callback;
     scans++;
     return ()=>stops++
    }
   }
   const running=async n=>assert.equal(await page.evaluate(()=>scans-stops),n);
   const transform=()=>page.locator('#gardenPanel video').evaluate(v=>v.style.transform);
   await page.goto(origin+'/familie');
   await page.evaluate(mock);
   assert.equal(await page.locator('#gardenOpen').count(),1);
   await page.click('#smartOpen');
   await page.click('#gardenOpen');
   await page.waitForSelector('#gardenPanel.running');
   await running(1);
   if(width===960){
    for(const [w,h] of [[320,600],[390,844],[740,360],[851,540],[960,540]]){
     await page.setViewportSize({width:w,height:h});
     assert(await page.evaluate(()=>{
      const boxes=[...gardenDock.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
      return boxes.every((b,i)=>b.width>=44&&b.height>=44&&b.x>=0&&b.y>=0&&b.bottom<=innerHeight&&b.right<=innerWidth&&
       boxes.slice(i+1).every(a=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top))
     }),w+' touch controls')
    }
    await page.evaluate(()=>detected({x:.7,y:.6,w:.1,h:.07,score:.8}));
    assert.match(await transform(),/translate\(-.*scale\(4\)/);
    await page.evaluate(()=>detected(null));
    await page.waitForFunction(()=>gardenScale.textContent.includes('1×'));
    await running(1);
    await page.evaluate(()=>detected({x:.7,y:.6,w:.1,h:.07,score:.8}));
    await page.tap('#gardenPad [data-dir=Left]');
    await running(0);
    const manual=await transform();
    await page.evaluate(()=>detected({x:.15,y:.8,w:.1,h:.07,score:.8}));
    assert.equal(await transform(),manual,'late results ignored after override');
    await page.tap('#gardenScale button:nth-child(2)');
    await page.keyboard.press('ArrowDown');
    assert.match(await transform(),/translate\(0px, -.*scale\(2\)/);
    await page.tap('#gardenScale button:last-child');
    assert.match(await transform(),/scale\(2.5\)/);
    await page.tap('#gardenSave');
    await page.tap('#gardenSheet button');
    await page.tap('#gardenSound');
    assert(await page.evaluate(()=>!gardenPanel.querySelector('video').muted));
    await page.tap('#gardenSound');
    assert(await page.evaluate(()=>gardenPanel.querySelector('video').muted));
    await page.tap('#gardenSound');
    await page.tap('#gardenFollow');
    await running(1);
    for(const event of ['waiting','stalled','pause']){
     await page.evaluate(name=>gardenPanel.querySelector('video').dispatchEvent(new Event(name)),event);
     await running(0);
     await page.evaluate(()=>gardenPanel.querySelector('video').onplaying());
     await running(1)
    }
    await page.evaluate(()=>{
     Object.defineProperty(document,'hidden',{value:true,configurable:true});
     document.dispatchEvent(new Event('visibilitychange'))
    });
    await running(0);
    assert(await page.evaluate(()=>testPlayer.gone&&gardenPanel.querySelector('video').muted));
    await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
    await page.waitForSelector('#gardenPanel.running');
    await running(1);
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
    await running(0);
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
    await page.waitForSelector('#gardenPanel.running');
    await running(1);
    await page.evaluate(()=>detected({error:true}));
    await running(0);
    assert(await page.evaluate(()=>gardenPanel.classList.contains('running')&&gardenFollow.getAttribute('aria-pressed')==='false'))
   }
   await page.keyboard.press('Escape');
   await page.waitForSelector('#gardenOpen');
   assert(await page.evaluate(()=>testPlayer.gone&&document.activeElement.id==='gardenOpen'));
   await running(0);
   await page.click('#houseClose');
   await page.reload();
   await page.evaluate(mock);
   await page.evaluate(remote);
   await page.click('#smartOpen');
   const key=async(...keys)=>{for(const k of keys)await page.evaluate(k=>familieTv.key(k),k)};
   await page.waitForSelector('#gardenOpen');
   // The camera-only menu already starts on Birdcam.
   if(await page.locator('#climateOpen').count())await key('Down','Right');
   assert.equal(await page.evaluate(()=>familieTv.selected.id),'birdOpen');
   await key('Right');
   assert.equal(await page.evaluate(()=>familieTv.selected.id),'gardenOpen');
   assert.equal(await page.evaluate(()=>window.gardenLoads||0),0);
   assert(await page.evaluate(()=>houseSheet.scrollHeight<=houseSheet.clientHeight+1));
   await key('OK');
   await page.waitForSelector('#gardenPanel.running');
   assert(await page.evaluate(()=>gardenPanel.querySelector('video').muted&&testPlayer.url==='/familie/birdcam/garden/index.m3u8'));
   await running(1);
   if(width===960){
    await key('OK','Right','Right','Right','OK','OK');
    await running(0);
    assert.match(await transform(),/translate\(0px, -.*scale\(2.5\)/,'touch view recalled on TV after reload')
   }
   await key('Right','Up','OK','OK','OK','OK','OK','OK');
   assert.match(await transform(),/scale\(4\)/);
   await running(0);
   await key('Right');
   assert.equal(await page.evaluate(()=>familieTv.key('OK')),'native');
   await page.keyboard.press('Enter');
   assert(await page.evaluate(()=>!gardenPanel.querySelector('video').muted));
   await key('Right','OK');
   await running(1);
   await key('Right','Right','OK','Down','OK');
   assert(await page.evaluate(()=>!!JSON.parse(localStorage.getItem('familie.gardenViews'))[1]));
   await page.evaluate(()=>gardenPanel.querySelector('video').onerror());
   await running(0);
   await page.waitForSelector('#gardenPanel .gardenNote button');
   await key('OK');
   await page.waitForSelector('#gardenPanel.running');
   await running(1);
   assert(await page.evaluate(()=>gardenPanel.querySelector('video').muted));
   await key('Back');
   await page.waitForSelector('#gardenOpen');
   await running(0);
   assert(await page.evaluate(()=>testPlayer.gone&&gardenLoads===2&&!gardenPanel.open));
   assert.equal(await page.evaluate(()=>familieTv.selected.id),'gardenOpen');
   await key('Left','OK');
   await page.waitForSelector('#birdPanel[open]');
   await key('Back');
   assert.deepEqual(errors,[]);
   console.log('PASS',width,'Hjem, Havekamera controls, detector lifecycle, retry, Back, Birdcam');
   await page.close()
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
