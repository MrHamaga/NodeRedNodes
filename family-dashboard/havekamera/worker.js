'use strict';
// A fixed camera permits cheap foreground proposals before classifying a crop.
// Keep a slowly adapting background so a running animal doesn't leave two
// equally strong candidates at its old and new positions on every frame.
const width=640,height=360,step=5,cols=width/step,rows=height/step;
function motion(pixels,bg){
 const cells=new Uint8Array(cols*rows);
 let changed=0;
 for(let y=0,i=0;y<height;y++){
  const row=Math.floor(y/step)*cols;
  for(let x=0;x<width;x++,i++){
   const j=i*4;
   const gray=(pixels[j]+2*pixels[j+1]+pixels[j+2])/4;
   const delta=gray-bg[i],moving=Math.abs(delta)>24;
   if(moving){cells[row+Math.floor(x/step)]++;changed++}
   bg[i]+=delta*(moving ? .08 : .35)
  }
 }
 // The first sample and abrupt changes such as switching night mode are
 // reference frames, never sightings.
 if(!bg.ready||changed>width*height*.22){
  for(let i=0;i<bg.length;i++)bg[i]=(pixels[4*i]+2*pixels[4*i+1]+pixels[4*i+2])/4;
  bg.ready=true;
  return []
 }
 const boxes=[];
 for(let n=0;n<cells.length;n++){
  if(cells[n]<5)continue;
  const stack=[n];
  let left=cols,right=0,top=rows,bottom=0,pixelCount=0;
  while(stack.length){
   const k=stack.pop();
   if(cells[k]<5)continue;
   pixelCount+=cells[k];cells[k]=0;
   const x=k%cols,y=Math.floor(k/cols);
   left=Math.min(x,left);right=Math.max(x,right);
   top=Math.min(y,top);bottom=Math.max(y,bottom);
   for(let a=Math.max(0,y-1);a<=Math.min(rows-1,y+1);a++)
    for(let b=Math.max(0,x-1);b<=Math.min(cols-1,x+1);b++)
     if(cells[a*cols+b]>=5)stack.push(a*cols+b)
  }
  const w=(right-left+1)*step,h=(bottom-top+1)*step;
  if(w<10||h<10||w>300||h>210||w>h*6||h>w*3||pixelCount<60||pixelCount<w*h*.08)continue;
  boxes.push({x:(left+right+1)*step/2/width,y:(top+bottom+1)*step/2/height,
   w:w/width,h:h/height,area:pixelCount})
 }
 return boxes.sort((a,b)=>b.area-a.area)
}
function crop(pixels,box){
 const size=Math.min(height,Math.max(46,Math.max(box.w*width,box.h*height)*1.32));
 const x0=Math.max(0,Math.min(width-size,box.x*width-size/2));
 const y0=Math.max(0,Math.min(height-size,box.y*height-size/2));
 const tensor=new Float32Array(3*65536);
 for(let y=0,i=0;y<256;y++){
  const row=Math.floor(y0+(y+.5)*size/256)*width;
  for(let x=0;x<256;x++,i++){
   const p=(row+Math.floor(x0+(x+.5)*size/256))*4;
   tensor[i]=pixels[p]/255;tensor[i+65536]=pixels[p+1]/255;tensor[i+131072]=pixels[p+2]/255
  }
 }
 return tensor
}
// Text embeddings are unit vectors. Indices 0 and 1 are rat prompts. The
// runner-up must be a non-rat label, including mouse and common garden visitors.
function classify(v,labels){
 let norm=0,rat=-1,other=-1;
 for(const x of v)norm+=x*x;
 norm=Math.sqrt(norm);
 if(!(norm>0))return null;
 for(let start=0;start<labels.length;start+=512){
  let dot=0;
  for(let i=0;i<512;i++)dot+=labels[start+i]*v[i];
  if(start<1024)rat=Math.max(rat,dot/norm);
  else other=Math.max(other,dot/norm)
 }
 return rat>=.23&&rat-other>=.003?rat:null
}
function near(a,b){
 return Math.hypot(a.x-b.x,a.y-b.y)<Math.max(.16,a.w,a.h)
}
async function run(){
 const base=new URL('./',self.location.href).href;
 importScripts(base+'ort.wasm.min.js');
 ort.env.wasm.numThreads=1;
 ort.env.wasm.wasmPaths=base;
 ort.env.wasm.proxy=false;
 // The HTTP cache can evict a large model between manual pan and resume.
 // Cache only these versioned static assets. Private browsers can opt out.
 let cache;
 try{cache=await self.caches.open('familie-garden-detector77')}catch(error){}
 const load=async(file,length)=>{
  const url=base+file;
  if(cache)try{
   const hit=await cache.match(url);
   if(hit){
    const bytes=await hit.arrayBuffer();
    if(bytes.byteLength===length)return bytes
   }
  }catch(error){}
  const res=await fetch(url,{priority:'low'});
  if(!res.ok)throw Error('Model unavailable');
  const bytes=await res.arrayBuffer();
  if(bytes.byteLength!==length)throw Error('Incomplete model asset');
  if(cache)try{await cache.put(url,new Response(bytes))}catch(error){}
  return bytes
 };
 const table=await load('labels.bin',36864);
 ort.env.wasm.wasmBinary=await load('ort-wasm-simd-threaded.wasm',11210254);
 const model=await load('vision_model.onnx',45543630);
 const labels=new Float32Array(table);
 if(labels.length!==18*512)throw Error('Unexpected text table');
 const net=await ort.InferenceSession.create(new Uint8Array(model),{executionProviders:['wasm']});
 const bg=new Float32Array(width*height);
 let last=null,missed=0,hits=0,frame=0;
 self.onmessage=async({data})=>{
  try{
   const pixels=new Uint8ClampedArray(data),boxes=motion(pixels,bg);
   if(last)boxes.sort((a,b)=>Number(near(last,b))-Number(near(last,a)));
   // One inference at a time. Sample secondary motion when foliage is busy.
   const box=boxes.length?boxes[++frame%4===0&&boxes.length>1?1:0]:null;
   if(box){
    const tensor=new ort.Tensor('float32',crop(pixels,box),[1,3,256,256]);
    const out=await net.run({pixel_values:tensor});
    const score=classify(out.image_embeds.data,labels);
    tensor.dispose();out.image_embeds.dispose();
    if(score){
     hits=last&&near(last,box)?hits+1:1;
     missed=0;last=box;
     const {x,y,w,h}=box;
     self.postMessage(hits>=2?{x,y,w,h,score}:null);
     return
    }
   }
   if(++missed>2){hits=0;last=null}
   self.postMessage(null)
  }catch(error){self.postMessage({error:true})}
 };
 self.postMessage({ready:true})
}
if(typeof module!=='undefined')module.exports={motion,crop,classify};
else run().catch(()=>self.postMessage({error:true}));
