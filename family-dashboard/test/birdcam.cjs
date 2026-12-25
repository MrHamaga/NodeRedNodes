'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {plumage,combine,detectCages}=require('../birdcam/worker.js');
// Approximate the scale, wire spacing and colours of the wide cage view
// without keeping any camera frames in the repository.
const detail={width:960,height:540,data:new Uint8ClampedArray(960*540*4)};
function patch(x,y,w,h,rgb,bars=false){
 for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
  if(!bars||i%5)detail.data.set(rgb,(j*detail.width+i)*4)
 }
}
patch(400,430,200,30,[206,156,130]);
patch(820,460,55,50,[132,71,28]);
patch(70,390,16,12,[217,77,64],true);
patch(601,444,12,15,[155,83,78],true);
const detections=plumage(detail);
assert.equal(detections.length,2);
assert(Math.abs(detections[0].x-78/960)<.005);
assert(Math.abs(detections[1].y-451/540)<.005);
const weak={...detections[0],weak:true};
assert.equal(combine([],[weak],[]).length,0);
assert.equal(combine([],[weak],[weak]).length,1);
assert.equal(combine([detections[0]],detections,[]).length,2);
assert.deepEqual(detectCages(detail),[]);
for(const [dx,dy] of [[0,0],[83,-47],[-58,79]]){
 detail.data.fill(0);
 const starts=[80,225,440,607];
 for(const y of [65,245]){
  for(const x of starts)patch(x+dx,y+dy,({80:137,225:207,440:159,607:155})[x],130,[245,245,245],true);
  // A hanging feeder doesn't span the full opening.
  patch(281+dx,y+dy+51,35,60,[34,34,34]);
 }
 const rects=detectCages(detail);
 assert.equal(rects.length,8);
 rects.forEach((rect,i)=>{
  assert(Math.abs((rect.x-rect.w/2)*960-starts[i%4]-dx)<10);
  assert(Math.abs(rect.y*540-(i<4?130:310)-dy)<5)
 })
}
detail.data.fill(255);
assert.deepEqual(detectCages(detail),[]);
detail.data.fill(0);
for(const x of [10,198,386,574])patch(x,0,180,60,[245,245,245],true);
patch(0,0,360,19,[230,230,230]);
assert.equal(detectCages(detail).length,4);
const {html,nodes}=require('../build.cjs').build();
const policy=nodes.find(n=>n.headers?.['Content-Security-Policy']).headers['Content-Security-Policy'];
assert(policy.includes('media-src blob: https://127.0.0.1:8444/familie/birdcam/;'));
assert(policy.includes('worker-src https://127.0.0.1:8444/familie/birdcam/detector/worker.js https://127.0.0.1:8444/familie/birdcam/garden/detector77/worker.js;'));
const {birdcamHttpsPort,...legacySite}=require('../site.example.json');
const cameraPolicy=site=>require('../build.cjs').build(site).nodes.find(n=>n.headers?.['Content-Security-Policy']).headers['Content-Security-Policy'];
assert.equal(cameraPolicy(legacySite),policy);
assert.equal(cameraPolicy({...legacySite,birdcamHttpsPort:9443}),policy.replaceAll(':8444',':9443'));
assert.equal(cameraPolicy({...legacySite,birdcamHttpsPort:443}),policy.replaceAll(':8444',''));
for(const port of [0,65536,1.5,'8444; *'])assert.throws(()=>cameraPolicy({...legacySite,birdcamHttpsPort:port}),/Invalid Birdcam HTTPS port/);
const pw=require(process.env.PW_MODULE||'playwright');
const handle=require('../birdcam/proxy.js')('unused','example.invalid',/^192\.168\.0\.\d+$/);
const headers={host:'example.invalid'};
for(const file of ['../control.py','worker.js?x','group1-shard6of5','other.js']){
 let status;
 handle({method:'GET',url:'/familie/birdcam/detector/'+file,headers,socket:{remoteAddress:'192.168.0.2'}},
  {writeHead(n){status=n},setHeader(){},end(){}},true);
 assert.equal(status,404)
}
for(const extra of [{tls:false},{method:'POST'},{headers:{...headers,origin:'https://external.invalid'}},
 {headers:{...headers,'sec-fetch-site':'cross-site'}},{headers:{host:'external.invalid'}},{socket:{remoteAddress:'10.0.0.4'}}]){
 let status;
 handle({method:'GET',url:'/familie/birdcam/index.m3u8',headers,socket:{remoteAddress:'192.168.0.2'},...extra},
  {writeHead(n){status=n},end(){}},extra.tls!==false);
 assert.equal(status,403)
}
(async()=>{
 const browser=await pw.chromium.launch({executablePath:process.env.PW_EXE});
 try{
  const page=await browser.newPage({hasTouch:true}),errors=[],requests=[];
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>{
   const p=new URL(r.request().url()).pathname;
   if(p==='/familie')return r.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':policy},body:html});
   if(p.includes('/birdcam/')){requests.push(p);return r.fulfill({status:503,body:''})}
   if(p.endsWith('puls'))return r.fulfill({body:'ok'});
   if(p.endsWith('vejr'))return r.fulfill({status:404,body:''});
   return r.fulfill({json:{days:{},events:[],items:[],groups:[]}})
  });
  await page.goto('http://example.invalid/familie');
  assert.equal(await page.locator('#birdOpen').count(),0);
  await page.goto('https://127.0.0.1:8444/familie');
  await page.locator('#birdOpen').waitFor({state:'attached'});
  assert.equal(requests.length,0);
  const remote=fs.readFileSync(require.resolve('../tv/app/assets/remote.js'),'utf8');
  for(const [width,height] of [[320,640],[390,844],[455,800],[480,800],[741,520],[800,480],[960,540],[1024,600],[1120,630],[1280,720],[1920,1080]]){
   await page.setViewportSize({width,height});
   if(width===960)await page.evaluate(remote);
   for(const name of ['gray','jul','sund','blue','winamp','modern']){
    const bad=await page.evaluate(name=>{
     const root=document.documentElement;
     root.dataset.layout=['jul','sund'].includes(name)?'gray':name==='modern'?'winamp':name;
     root.dataset.theme=name;
     root.classList.add('christmas');
     return [...document.querySelectorAll('header button')].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.width&&(r.right>innerWidth+1||el.scrollWidth>el.clientWidth+2||r.height>document.querySelector('header').clientHeight+1)
     }).map(el=>el.id||el.className)
    },name);
    if(bad.length)errors.push([width,name,bad])
   }
  }
  await page.locator('#smartOpen').tap();
  await page.locator('#birdOpen:has-text("Intet billede")').waitFor();
  await require('./card-themes.cjs')(page,{'#birdOpen':'card-surface','#gardenOpen':'card-surface'});
  // A live preview keeps the video behind readable themed labels.
  await page.locator('#birdOpen').evaluate(b=>b.classList.add('playing'));
  await require('./card-themes.cjs')(page,{'#birdOpen .houseLabel':'card-surface','#birdOpen strong':'card-surface'});
  await page.locator('#birdOpen').evaluate(b=>b.classList.remove('playing'));
  await page.locator('#birdOpen').tap();
  const retry=page.locator('#birdPanel .birdNote button');
  await retry.waitFor();
  await retry.tap();
  await page.waitForFunction(()=>!document.querySelector('#birdPanel .birdNote button').hidden);
  assert.equal(requests.length,3);
  await page.keyboard.press('Escape');
  await page.locator('#birdPanel').waitFor({state:'hidden'});
  assert.equal(await page.locator('#birdPanel video').getAttribute('src'),null);
  assert.deepEqual(errors,[]);
  console.log('PASS Birdcam access, layout, on-demand loading, retry and close')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
