'use strict';
// Mount before Birdcam, using the same home network and HTTPS host.
const fs=require('fs'),path=require('path'),spawn=require('child_process').spawn;
module.exports=function garden(dir,host,network){
 let session;
 function stop(s){
  if(session===s)session=null;
  clearTimeout(s.timer);
  s.child.stdin.end()
 }
 function start(){
  const child=spawn('/usr/bin/python3',['-B','camera.py'],{
   cwd:dir,stdio:['pipe','pipe','ignore'],env:{PATH:'/usr/bin:/bin'}
  });
  const s=session={child,folder:null};
  child.stdin.on('error',()=>{});
  child.stdout.once('data',data=>{
   const name=data.toString().trim();
   if(/^\/dev\/shm\/have-live-[a-zA-Z0-9_-]+$/.test(name))s.folder=name;
   else stop(s)
  });
  child.once('error',()=>stop(s));
  child.once('exit',()=>stop(s));
  return s
 }
 return function handle(req,res,tls){
  const h=req.headers;
  function end(status){res.writeHead(status);res.end()}
  const source=String(req.socket.remoteAddress).replace(/^::ffff:/,'');
  if(!tls||req.method!=='GET'||h.host!==host||!network.test(source)||
    (h.origin&&h.origin!=='https://'+host)||(h['sec-fetch-site']&&h['sec-fetch-site']!=='same-origin')||
    (h.referer&&h.referer.indexOf('https://'+host+'/')!==0))return end(403);
  const asset=/^\/familie\/birdcam\/garden\/detector77\/(worker\.js|ort\.wasm\.min\.js|ort-wasm-simd-threaded\.(?:wasm|mjs)|vision_model\.onnx|labels\.bin)$/.exec(req.url);
  if(asset){
   const name=asset[1];
   res.setHeader('Cross-Origin-Resource-Policy','same-origin');
   res.setHeader('X-Content-Type-Options','nosniff');
   res.setHeader('Content-Type',name.endsWith('js')?'application/javascript':
    name.endsWith('.wasm')?'application/wasm':'application/octet-stream');
   if(name==='worker.js'){
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'")
   }else res.setHeader('Cache-Control','private, max-age=604800');
   const stream=fs.createReadStream(path.join(dir,'detector77',name));
   res.once('close',()=>stream.destroy());
   return stream.on('error',()=>res.headersSent?res.destroy():end(503)).pipe(res)
  }
  const match=/^\/familie\/birdcam\/garden\/(index\.m3u8|part\d{1,12}\.ts)$/.exec(req.url);
  if(!match)return end(404);
  const file=match[1],playlist=file==='index.m3u8';
  if(!session&&!playlist)return end(410);
  const s=session||start();
  clearTimeout(s.timer);s.timer=setTimeout(()=>stop(s),18000);
  const deadline=Date.now()+15500;
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  function serve(){
   if(res.destroyed||res.finished)return;
   if(s!==session||Date.now()>deadline)return end(503);
   if(!s.folder)return setTimeout(serve,150);
   const p=path.join(s.folder,file);
   fs.stat(p,(err,stat)=>{
    if(res.destroyed||res.finished)return;
    if(s!==session)return end(503);
    if(err&&err.code==='ENOENT'&&playlist)return setTimeout(serve,200);
    if(err||!stat.isFile()||stat.size>8*1024*1024)return end(404);
    if(playlist&&Date.now()-stat.mtime.getTime()>12000){stop(s);return end(503)}
    const stream=fs.createReadStream(p);
    res.once('close',()=>stream.destroy());
    res.setHeader('Content-Type',playlist?'application/vnd.apple.mpegurl':'video/mp2t');
    stream.on('error',()=>res.headersSent?res.destroy():end(503)).pipe(res)
   })
  }
  serve()
 }
};
