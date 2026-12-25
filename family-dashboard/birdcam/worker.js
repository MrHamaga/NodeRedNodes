'use strict';
// In the wide cage view a bird can be just 4 pixels across at SSD resolution.
// Find compact areas of red/orange plumage before downsizing. Count pixels
// in 3px cells so thin dark cage bars don't split one bird into several.
function plumage({width,height,data}){
 const cols=Math.ceil(width/3),rows=Math.ceil(height/3);
 const cells=new Uint8Array(cols*rows),core=new Uint8Array(cols*rows);
 for(let y=0,i=0;y<height;y++){
  const row=Math.floor(y/3)*cols;
  for(let x=0;x<width;x++,i+=4){
   const r=data[i],g=data[i+1],b=data[i+2];
   // Muted red remains visible in shadow. Yellow-brown bedding has
   // considerably more green than blue even when red is dominant.
   const red=r-g-.8*Math.max(0,g-b);
   if(r>90&&red>43&&r-g>48&&g+18>b&&(g-b<13||red>51)){
    const cell=row+Math.floor(x/3);
    cells[cell]++;
    if(red>53&&r-g>56)core[cell]++
   }
  }
 }
 const found=[];
 for(let start=0;start<cells.length;start++){
  if(cells[start]<2)continue;
  let left=cols,right=0,top=rows,bottom=0,pixels=0,strong=0;
  const stack=[start];
  while(stack.length){
   const index=stack.pop();
   if(cells[index]<2)continue;
   pixels+=cells[index];strong+=core[index];cells[index]=0;
   const x=index%cols,y=Math.floor(index/cols);
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
   for(let j=Math.max(0,y-1);j<=Math.min(rows-1,y+1);j++){
    for(let k=Math.max(0,x-1);k<=Math.min(cols-1,x+1);k++){
     if(cells[j*cols+k]>=2)stack.push(j*cols+k)
    }
   }
  }
  const w=(right-left+1)*3,h=(bottom-top+1)*3;
  if(pixels<21||strong<8||strong<pixels*.28||w<6||h<6||w>65||h>65||w>4*h||h>4*w||pixels<w*h*.18)continue;
  found.push({weak:strong<35,x:(left+right+1)*1.5/width,y:(top+bottom+1)*1.5/height,
   w:(w+8)/width,h:(h+8)/height})
 }
 return found
}
function combine(birds,candidates,previous){
 for(const candidate of candidates){
  if(candidate.weak&&!previous.some(b=>Math.hypot(b.x-candidate.x,b.y-candidate.y)<.04))continue;
  if(!birds.some(b=>Math.abs(b.x-candidate.x)<b.w/2&&Math.abs(b.y-candidate.y)<b.h/2))birds.push(candidate)
 }
 return birds
}
// Locate bright runs between shelf rails. Close small gaps caused by thin
// wires, while keeping continuous upright supports separate from the mesh.
function runs(length,lit,gap,min){
 const out=[];
 let start=-1,end=-1;
 for(let i=0;i<length;i++){
  if(!lit(i))continue;
  if(start<0||i-end>gap){
   if(start>=0&&end-start>=min)out.push([start,end]);
   start=i
  }
  end=i+1
 }
 if(start>=0&&end-start>=min)out.push([start,end]);
 return out
}
function detectCages({width:w,height:h,data}){
 const bright=new Uint8Array(w*h),post=new Uint8Array(w*h),rows=new Uint16Array(h);
 for(let y=0;y<h;y++){
  let dark=0;
  for(let x=0,j=y*w;x<w;x++,j++){
   const k=j*4;
   if(data[k]>130&&data[k+1]>130&&data[k+2]>105){
    bright[j]=1;rows[y]++
   }
   if(data[k+1]<125&&data[k]<150){
    if(++dark>=3)post[j-1]=1
   }else dark=0
  }
 }
 const boxes=[];
 for(const [top,bottom] of runs(h,y=>rows[y]>w*.21,6,h*.09)){
  const height=bottom-top,mid=(top+bottom)>>1;
  if(height>h*.55)continue;
  // Search for long dark strokes, including supports leaning at the
  // sides of the lens. Narrow mesh wires rarely span three dark pixels.
  const score=new Float32Array(w);
  // When a shelf meets the image edge, some dividers extend well past
  // the row average. Measure the visible span in a local strip, so a
  // short feeder or the clock overlay cannot dominate the line score.
  const clipped=top===0||bottom===h;
  let first=top,last=bottom;
  for(let x=1;x<w-1;x++){
   if(clipped&&x%16===1){
    const l=Math.max(0,x-40),r=Math.min(w,x+56);
    const band=runs(h,y=>{
     let count=0;
     for(let i=l;i<r;i++)count+=bright[y*w+i];
     return count>(r-l)*.18
    },5,height*.4).find(([a,b])=>a<=mid&&b>=mid);
    // Include at least the global band. When clipped at the top, skip
    // the timestamp strip over the left part of the picture.
    first=Math.min(top,band?.[0]??top);
    last=Math.max(bottom,band?.[1]??bottom);
    if(top===0&&x<w*.38)first=Math.round(h*.03)
   }
   for(let slope=-4;slope<=4;slope++){
    let hits=0,n=0;
    for(let y=first+4;y<last-4;y+=2){
     const u=x+Math.round((y-mid)*slope/32);
     if(u<1||u>=w-1)continue;
     const j=y*w+u;
     if(post[j]||post[j-1]||post[j+1])hits++;
     n++
    }
    if(n&&hits>score[x]*n)score[x]=hits/n
   }
  }
  const spans=runs(w,x=>score[x]>.78,3,3);
  const cuts=[0];
  for(const [a,b] of spans){
   // At the frame edge only the inside of a dark strip borders a cage.
   if(a<=2||b>=w-2||b-a>height*.26){cuts.push(a,b);continue}
   cuts.push(Math.round((a+b)/2))
  }
  cuts.push(w);
  const row=[];
  for(let i=1;i<cuts.length;i++){
   const left=cuts[i-1],right=cuts[i],width=right-left;
   if(width<w*.052||width>Math.min(w*.37,height*(clipped?4:3.1)))continue;
   // Refine each floor and ceiling independently for perspective.
   const lo=Math.max(0,top-Math.round(height*.58)),hi=Math.min(h,bottom+Math.round(height*.58));
   const parts=runs(hi-lo,dy=>{
    let count=0;
    for(let x=left;x<right;x++)count+=bright[(dy+lo)*w+x];
    return count>width*.22
   },5,height*.35);
   const band=parts.find(([a,b])=>a+lo<=mid&&b+lo>=mid);
   if(!band)continue;
   const y1=Math.max(0,band[0]+lo-6),y2=Math.min(h,band[1]+lo+6);
   if(width<(y2-y1)*.43||width>(y2-y1)*(clipped?4:2.65))continue;
   row.push({x:(left+right)/(2*w),y:(y1+y2)/(2*h),w:width/w,h:(y2-y1)/h})
  }
  if(row.length>=2)boxes.push(...row)
 }
 return boxes
}
async function load(){
 // Predeclare the TF bundle's runtime so it can assign it in strict mode
 // without falling back to dynamic JavaScript evaluation.
 self.regeneratorRuntime=undefined;
 importScripts('tf.min.js','coco-ssd.min.js');
 const base=new URL('.',self.location.href).href;
 try{
  importScripts('tf-backend-wasm.min.js');
  tf.wasm.setWasmPaths(base);
  tf.wasm.setThreadsCount(1);
  if(!await tf.setBackend('wasm'))throw Error()
 }catch{await tf.setBackend('cpu')}
 const model=await cocoSsd.load({modelUrl:base+'model.json'});
 let previous=[];
 self.onmessage=async({data})=>{
  try{
   const image=data.image||data;
   const results=await model.detect(image,20,.45);
   const birds=results.filter(item=>item.class==='bird').map(({bbox:[x,y,w,h]})=>({
    x:(x+w/2)/image.width,y:(y+h/2)/image.height,w:w/image.width,h:h/image.height
   }));
   const candidates=data.detail?plumage(data.detail):[];
   self.postMessage({birds:combine(birds,candidates,previous),cages:data.detail?detectCages(data.detail):[]});
   previous=candidates
  }catch(e){self.postMessage({error:true,reason:e.message})}
 };
 self.postMessage({ready:tf.getBackend()})
}
if(typeof self==='undefined')module.exports={plumage,combine,detectCages};
else load().catch(e=>self.postMessage({error:true,reason:e.message}));
