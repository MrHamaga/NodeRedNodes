'use strict';
// Package once on the development machine. The Pi and viewers only use local files.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const dir=path.resolve(__dirname,'../dist/detector');
const hashes=[
 '3770b2528339b1e3340cb74360e1e40401816b009779aeb8d0cce3a4353ea3a9',
 '0e7af0f713e98521252321f7f84892c31cefccccec3ac64c84e5065b75ed5646',
 '74cc6cfc2c4510c9cd81b8ad4cebf6f6a8f305119bb365ce0eb96276da38519a',
 '50383033f893eae136392a403e8f70ade5efd90867df5695c4ca5ac640e14f38',
 'd856dc534c780068bbf6c666ce1516df2c8433d87578aa31fcdf197de7058cc2',
 '3d356f1fb6dfca6af78c56db34d9326706d0196e303f9de6b04f236ca79ed309'
];
async function build(){
 fs.mkdirSync(dir,{recursive:true});
 for(const [pkg,files] of [
  ['@tensorflow/tfjs',['tf.min.js']],
  ['@tensorflow-models/coco-ssd',['coco-ssd.min.js']],
  ['@tensorflow/tfjs-backend-wasm',['tf-backend-wasm.min.js','tfjs-backend-wasm.wasm','tfjs-backend-wasm-simd.wasm']]
 ]){
  for(const name of files)fs.copyFileSync(require.resolve(pkg+'/dist/'+name),path.join(dir,name))
 }
 fs.copyFileSync(path.join(__dirname,'worker.js'),path.join(dir,'worker.js'));
 await Promise.all(hashes.map(async (hash,i)=>{
  const name=i?'group1-shard'+i+'of5':'model.json',file=path.join(dir,name);
  const valid=bytes=>crypto.createHash('sha256').update(bytes).digest('hex')===hash;
  if(fs.existsSync(file)&&valid(fs.readFileSync(file)))return;
  const res=await fetch('https://storage.googleapis.com/tfjs-models/savedmodel/ssdlite_mobilenet_v2/'+name,{signal:AbortSignal.timeout(60000)});
  if(!res.ok)throw Error(name+' HTTP '+res.status);
  const bytes=Buffer.from(await res.arrayBuffer());
  if(!valid(bytes))throw Error('Unexpected model file '+name);
  fs.writeFileSync(file,bytes)
 }));
 console.log('Verified Birdcam detector in dist/detector')
}
build().catch(e=>{console.error(e);process.exitCode=1});
