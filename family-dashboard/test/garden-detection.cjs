'use strict';
// Supply labeled JPEG fixtures externally. Only an isolated loopback browser
// sees the fixtures. No input frames are uploaded or retained by the worker.
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const {motion,classify}=require('../havekamera/worker.js');
const blank=()=>new Uint8Array(640*360*4),bg=new Float32Array(640*360);
assert.deepEqual(motion(blank(),bg),[]);
const changed=blank();
for(let y=80;y<120;y++)for(let x=45;x<115;x++)changed.fill(180,4*(640*y+x),4*(640*y+x+1));
const [box]=motion(changed,bg);
assert.equal(box.x,80/640);assert.equal(box.y,100/360);
assert.deepEqual(motion(changed.fill(225),bg),[]);
const labels=new Float32Array(3*512),emb=new Float32Array(512);
emb[0]=1;labels[0]=.25;labels[1024]=.26;
assert.equal(classify(emb,labels),null);
labels[0]=.32;assert(classify(emb,labels)>.31);
console.log('PASS foreground coordinates, lighting reset, competing classes');
if(!process.env.GARDEN_ASSETS)process.exit(0);
const dir=process.env.GARDEN_ASSETS;
const server=http.createServer((req,res)=>{
 if(req.url==='/'){
  res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'none'; worker-src 'self'; img-src 'self'"});return res.end('<canvas width="640" height="360"></canvas>')
 }
 if(/^\/sample[02345]\.jpg$/.test(req.url)){
  res.setHeader('content-type','image/jpeg');
  return fs.createReadStream(path.join(dir,'..',req.url.slice(1))).on('error',()=>res.destroy()).pipe(res)
 }
 if(req.url==='/familie/birdcam/garden/detector77/worker.js'){
  res.writeHead(200,{'content-type':'application/javascript','content-security-policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'"});
  return res.end(fs.readFileSync(require.resolve('../havekamera/worker.js')))
 }
 const host='127.0.0.1:'+server.address().port;
 // Match the HTTPS listener's origin for this loopback HTTP fixture only.
 for(const name of ['origin','referer']){
  if(req.headers[name])req.headers[name]=req.headers[name].replace('http://'+host,'https://'+host)
 }
 require('../havekamera/proxy.js')(path.dirname(dir),host,/^127\.0\.0\.1$/)(req,res,true)
});
server.listen(0,'127.0.0.1',async()=>{
 let browser;
 try{
  browser=await chromium.launch();
  const page=await browser.newPage();
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,200))});
  page.on('pageerror',e=>console.error(e.message.slice(0,200)));
  await page.goto('http://127.0.0.1:'+server.address().port);
  const hits=await page.evaluate(async()=>{
   const result={};
   const c=document.querySelector('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
   const worker=new Worker('/familie/birdcam/garden/detector77/worker.js');
   const receive=()=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('worker timeout')),25000);
    worker.onerror=e=>reject(Error(e.message));
    worker.onmessage=({data})=>{clearTimeout(timer);if(data?.error)reject(Error('Worker failed'));else resolve(data)}
   });
   if(!(await receive())?.ready)throw Error('Not ready');
   async function send(){
    const buf=ctx.getImageData(0,0,640,360).data.buffer;
    const response=receive();worker.postMessage(buf,[buf]);return response
   }
   for(const i of [0,2,3,4,5]){
    const image=new Image();image.src='/sample'+i+'.jpg';await image.decode();
    result[i]=[];
    ctx.fillStyle=i%2?'#f8f8f8':'#020202';ctx.fillRect(0,0,640,360);await send();
    for(let n=0;n<5;n++){
     ctx.fillRect(0,0,640,360);
     ctx.drawImage(image,180+5*n,96,124,112);
     const hit=await send();
     if(hit)result[i].push([hit.x,hit.y,hit.score])
    }
    ctx.fillStyle=i%2?'#020202':'#f8f8f8';ctx.fillRect(0,0,640,360);await send();
   }
   worker.terminate();return result
  });
  const cached=await page.evaluate(async()=>{
   const store=await caches.open('familie-garden-detector77');
   return (await store.keys()).map(req=>new URL(req.url).pathname.split('/').pop()).sort()
  });
  assert.deepEqual(cached,['labels.bin','ort-wasm-simd-threaded.wasm','vision_model.onnx']);
  await page.route(/\.(onnx|wasm|bin)$/,route=>route.abort());
  await page.evaluate(()=>new Promise((resolve,reject)=>{
   const worker=new Worker('/familie/birdcam/garden/detector77/worker.js');
   const timeout=setTimeout(()=>reject(Error('No warm start')),15000);
   worker.onmessage=({data})=>{
    clearTimeout(timeout);worker.terminate();
    if(data?.ready)resolve();else reject(Error('Cached model failed'))
   }
  }));
  console.log('PASS warm start with model downloads blocked and only static files cached');
  console.log('Frame hits',Object.values(hits).map(a=>a.length));
  const all=[...hits[0],...hits[2],...hits[3]];
  assert(all.length>=2&&all.every(([x,y])=>Math.abs(x-.4)<.055&&Math.abs(y-.42)<.06));
  assert.equal(hits[4].length+hits[5].length,0);
  console.log('PASS real WASM inference and coordinates on fixture sequences')
 }catch(e){console.error(e);process.exitCode=1}
 finally{if(browser)await browser.close();server.close()}
})
