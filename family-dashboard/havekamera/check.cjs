'use strict';
const assert=require('assert'),http=require('http');
const handle=require('./proxy.js')(__dirname,'example.test',/^127\.0\.0\.1$/);
const server=http.createServer((req,res)=>handle(req,res,true));
server.listen(0,'127.0.0.1',async()=>{
 const get=file=>new Promise((resolve,reject)=>{
  http.get({host:'127.0.0.1',port:server.address().port,path:'/familie/birdcam/garden/'+file,
   headers:{host:'example.test'}},r=>{
   const chunks=[];r.on('data',c=>chunks.push(c));r.on('end',()=>resolve([r.statusCode,Buffer.concat(chunks)]))
  }).on('error',reject)
 });
 try{
  assert.equal((await get('../account.json'))[0],404);
  assert.equal((await get('part0.ts'))[0],410);
  const [status,data]=await get('index.m3u8');
  assert.equal(status,200);
  const file=data.toString().match(/part\d+\.ts/)[0];
  const [ts,segment]=await get(file);
  assert.equal(ts,200);assert.equal(segment[0],0x47);
  if(process.argv.includes('--pipe'))process.stdout.write(segment);
  else console.log('PASS HLS segment',segment.length,'bytes');
 }catch(e){console.error(e.message);process.exitCode=1}
 finally{server.close()}
})
