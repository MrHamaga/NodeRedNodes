'use strict';
// This module runs in the existing Node 8 HTTPS listener, outside the flow.
const fs=require('fs'),http=require('http'),path=require('path'),spawn=require('child_process').spawn;
module.exports=function birdcam(dir,host,network){
 const socket=path.join(dir,'relay.sock');
 let current,controlling=false,settleUntil=0,listing;
 // Position files are replaced atomically. Concurrent readers can share a
 // snapshot without waiting for a motor operation or spawning extra helpers.
 function run(raw){
  return new Promise((resolve,reject)=>{
   const child=require('child_process').execFile('/usr/bin/python3',['-B','control.py'],
    {cwd:dir,timeout:5500,maxBuffer:8192,env:{HOME:process.env.HOME}},(err,output)=>{
     if(err)return reject(err);
     try{resolve(JSON.parse(output))}catch(e){reject(e)}
    });
   child.stdin.on('error',()=>{});
   child.stdin.end(raw)
  })
 }
 // Serialize shared camera commands. Never queue a held key or let the
 // browser supply a network address, a command line or raw coordinates.
 function control(req,res,end){
  if(req.headers.origin!=='https://'+host||req.headers['x-familie']!=='1'||
     req.headers['content-type']!=='application/json')return end(403);
  const length=Number(req.headers['content-length']);
  if(!Number.isInteger(length)||length<1||length>768)return end(413);
  let raw='';
  req.setEncoding('utf8');
  req.on('data',s=>{raw+=s});
  req.on('end',async()=>{
   if(res.finished||res.destroyed)return;
   let q;
   try{q=JSON.parse(raw)}catch(e){return end(400)}
   if(!q||!['Left','Right','Up','Down','list','save','recall','delete'].includes(q.action))return end(400);
   if(['save','recall','delete'].includes(q.action)&&
      (!Number.isSafeInteger(q.revision)||q.revision<0||!Number.isInteger(q.slot)||q.slot<1||q.slot>8))return end(400);
   if(q.action==='save'&&(typeof q.name!=='string'||q.name.length>24||/[\x00-\x1f\x7f]/.test(q.name)||
      ![1,1.5,2,2.5,3,3.5,4].includes(q.zoom)))return end(400);
   const read=q.action==='list';
   if(!read&&(controlling||Date.now()<settleUntil))return end(429);
   if(!read)controlling=true;
   try{
    const result=await (read?(listing||(listing=run(raw))):run(raw));
    if(result.error)return end(result.error==='stale'?409:503);
    if(result.moved||result.zoom)settleUntil=Date.now()+(result.zoom?2400:550);
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(result))
   }catch(e){end(503)}
   finally{if(read)listing=null;else controlling=false}
  })
 }
 function start(){
  if(current)return current.ready;
  try{fs.unlinkSync(socket)}catch(e){if(e.code!=='ENOENT')throw e}
  const child=spawn(path.join(dir,'relay'),[],{cwd:dir,stdio:['pipe','pipe','ignore'],
   env:{HOME:process.env.HOME,GOMEMLIMIT:'64MiB',GOMAXPROCS:'2'}});
  current=child;
  child.ready=new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>child.kill(),16000);
   child.stdout.once('data',data=>{
    if(data.toString().trim()==='ready'){clearTimeout(timer);resolve()}
   });
   function stop(){
    clearTimeout(timer);
    if(current===child)current=null;
    reject(Error('Unavailable'))
   }
   child.once('error',stop);
   child.once('exit',stop)
  });
  return child.ready
 }
 return function handle(req,res,tls){
  function end(status){if(!res.headersSent)res.writeHead(status);res.end()}
  const source=String(req.socket.remoteAddress).replace(/^::ffff:/,'');
  const h=req.headers;
  const command=req.url==='/familie/birdcam/control'&&req.method==='POST';
  if(!tls||(!command&&req.method!=='GET')||h.host!==host||!network.test(source)||
    (h.origin&&h.origin!=='https://'+host)||
    (h['sec-fetch-site']&&h['sec-fetch-site']!=='same-origin')||
    (h.referer&&h.referer.indexOf('https://'+host+'/')!==0))return end(403);
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(command)return control(req,res,end);
  const file=req.url.slice('/familie/birdcam/'.length);
  if(/^detector\/(?:worker\.js|(?:tf|tf-backend-wasm|coco-ssd)\.min\.js|tfjs-backend-wasm(?:-simd)?\.wasm|model\.json|group1-shard[1-5]of5)$/.test(file)){
   const mime=file.endsWith('.js')?'application/javascript':file.endsWith('.wasm')?'application/wasm':
    file.endsWith('.json')?'application/json':'application/octet-stream';
   res.setHeader('Content-Type',mime);
   if(file==='detector/worker.js'){
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'")
   }else res.setHeader('Cache-Control','private, max-age=86400');
   return fs.createReadStream(path.join(dir,file)).on('error',()=>end(503)).pipe(res)
  }
  if(file==='player.js'){
   res.setHeader('Content-Type','application/javascript');
   return fs.createReadStream(path.join(dir,'player.js')).on('error',()=>end(503)).pipe(res)
  }
  if(!/^[a-zA-Z0-9_-]{1,100}\.(?:m3u8|mp4)$/.test(file))return end(404);
  if(file!=='index.m3u8'&&!current)return end(410);
  let gone=false,upstream;
  res.once('close',()=>{gone=true;if(upstream)upstream.destroy()});
  Promise.resolve().then(start).then(()=>{
   if(gone)return;
   upstream=http.get({socketPath:socket,path:'/'+file,agent:false},stream=>{
    if(stream.statusCode!==200){stream.resume();return end(503)}
    res.setHeader('Content-Type',file.endsWith('.mp4')?'video/mp4':'application/vnd.apple.mpegurl');
    stream.on('error',()=>res.destroy()).pipe(res)
   });
   upstream.setTimeout(15000,()=>upstream.destroy());
   upstream.on('error',()=>{if(!gone)end(503)})
  }).catch(()=>{if(!gone)end(503)})
 }
};
