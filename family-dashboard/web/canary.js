// The detector reports openings. A pen is the space a bird can actually use.
function canaryPens(layout){
 const result=[];
 layout.forEach((box,i)=>{
  const {x,y,w,h,kind,male}=box;
  const add=(rect,bit)=>result.push({...rect,index:i,bit,male:!!(male&bit),
   number:bit===2?box.rightNumber:box.number});
  if(kind==='right')return;
  if(kind==='split'){
   add({x:x-w/4,y,w:w/2,h},1);
   add({x:x+w/4,y,w:w/2,h},2)
  }else if(kind==='double'){
   const next=layout[i+1],left=x-w/2,right=next.x+next.w/2;
   const top=Math.min(y-h/2,next.y-next.h/2),bottom=Math.max(y+h/2,next.y+next.h/2);
   add({x:(left+right)/2,y:(top+bottom)/2,w:right-left,h:bottom-top},1)
  }else add({x,y,w,h},1)
 });
 // Preserve explicit numbers, including leading zeroes. Reuse an available
 // automatic number if its usual position has already been claimed.
 const used=new Set(result.map(p=>p.number).filter(Boolean));
 let next=1;
 for(const [i,p] of result.entries()){
  if(p.number)continue;
  const normal=String(i+1);
  if(used.has(normal))continue;
  p.automatic=normal;used.add(normal)
 }
 for(const p of result){
  if(p.number||p.automatic)continue;
  while(used.has(String(next)))next++;
  p.automatic=String(next++)
 }
 return result
}
function canaryNeighbors(a,b){
 if(!b||a.kind!=='single'||b.kind!=='single')return false;
 const gap=b.x-a.x-(a.w+b.w)/2;
 return Math.abs(a.y-b.y)<Math.min(a.h,b.h)*.35&&gap>=-.005&&gap<Math.min(.04,a.w*.35,b.w*.35)
}

// The camera sends 8 kHz mono. Look for changing, prominent high tones,
// never infer direction from loudness. A whistle or music can still fool this.
function canaryTone(bins,hz){
 let peak=-Infinity,frequency=0,low=-Infinity,total=0,n=0;
 for(let i=1;i*hz<3850&&i<bins.length;i++){
  const db=bins[i];
  if(i*hz<1100){low=Math.max(low,db);continue}
  total+=Math.max(-100,db);n++;
  if(db>peak){peak=db;frequency=i*hz}
 }
 return peak>-76&&peak>low-6&&peak>total/n+18?frequency:0
}
function canarySong(tones){
 const notes=tones.filter(Boolean);
 return notes.length>=8&&tones.slice(-4).some(Boolean)&&
  notes.filter((f,i)=>i&&Math.abs(f-notes[i-1])>120).length>=3
}
// Compare the upper part of a stationary box with the rest of that same
// bird. Reject hops, broad light changes and noise. These are motion cues,
// not recognition of anatomical features or individual voices.
function canaryMotion(before,after){
 let upper=0,lower=0;
 for(let i=0;i<after.length;i+=4){
  const delta=Math.abs(after[i+1]-before[i+1]);
  if(delta<12)continue;
  if(i<after.length/2)upper+=delta;
  else lower+=delta
 }
 const pixels=after.length/8;
 if(lower>7*pixels||upper>24*pixels)return -1;
 return Math.min(1,Math.max(0,(upper-1.6*lower)/pixels/3))
}
function canaryWinner(candidates){
 const scores=candidates.map(t=>{
  const samples=t.cues||[];
  const on=samples.filter(s=>s.tone),off=samples.filter(s=>!s.tone);
  const mean=a=>a.reduce((sum,s)=>sum+s.motion,0)/Math.max(1,a.length);
  // When there are no gaps in the song, require stronger movement.
  const score=on.length>=6&&on.filter(s=>s.motion>.3).length>=4?
   mean(on)-(off.length>=3?mean(off):.22):0;
  return {t,score}
 }).sort((a,b)=>b.score-a.score);
 if(scores.length&&scores[0].score>.28&&scores[0].score-(scores[1]?.score||0)>.18)return scores[0].t
}

// Only connect a copy of the camera's audio to the analyser. The original
// player keeps its own volume and mute controls, even if capture fails.
function canaryMonitor(video,candidates,display){
 let context,stream,source,analyser,bins,timer,last=-1,advanced=0,tones=[],previous=[];
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=24;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 function forget(t){t.patch=null;t.cues=[]}
 function clear(title=''){
  previous.forEach(forget);previous=[];tones=[];
  display(title)
 }
 function stop(){
  clearInterval(timer);timer=null;
  source?.disconnect();
  stream?.getTracks().forEach(t=>t.stop());
  context?.close().catch(()=>{});
  stream=source=analyser=context=null;
  last=-1;clear()
 }
 function sampleBird(t,tone){
  const {x,y,w,h}=t,old=t.patch;
  if(!old||Math.abs(old.x-x)>w*.22||Math.abs(old.y-y)>h*.22){
   forget(t);t.patch={x,y,w,h}
  }
  const p=t.patch,W=video.videoWidth,H=video.videoHeight;
  ctx.drawImage(video,(p.x-p.w/2)*W,(p.y-p.h/2)*H,p.w*W,p.h*H,0,0,24,24);
  const pixels=ctx.getImageData(0,0,24,24).data;
  if(p.pixels){
   const motion=canaryMotion(p.pixels,pixels);
   if(motion<0)t.cues=[];
   else{
    t.cues.push({tone,motion});
    if(t.cues.length>20)t.cues.shift()
   }
  }
  p.pixels=pixels
 }
 function tick(){
  try{
   const birds=candidates();
   if(!birds||video.readyState<2||video.paused){
    clear();return
   }
   if(video.currentTime===last){
    if(performance.now()-advanced>300)clear();
    return
   }
   advanced=performance.now();
   if(context.state!=='running')return clear(window.familieTv?'OK · Aktivér sangsøgning':'Tryk for at aktivere sangsøgning');
   if(!source){
    const audio=stream.getAudioTracks();
    if(!audio.length){display('Sangsøgning mangler lyd');return}
    source=context.createMediaStreamSource(new MediaStream(audio));
    source.connect(analyser)
   }
   if(video.currentTime-last>.3||video.currentTime<last)clear();
   last=video.currentTime;
   analyser.getFloatFrequencyData(bins);
   const tone=canaryTone(bins,context.sampleRate/analyser.fftSize);
   tones.push(tone);
   if(tones.length>20)tones.shift();
   for(const t of previous)if(!birds.includes(t))forget(t);
   previous=birds;
   for(const t of birds)sampleBird(t,tone);
   if(!canarySong(tones))return display('');
   const bird=canaryWinner(birds);
   display(bird?'Mulig sanger':'Mulig sang · Kan ikke se hvilken fugl',bird)
  }catch{stop();display('Sangsøgning utilgængelig')}
 }
 function start(){
  if(timer)return;
  try{
   context=new AudioContext();
   stream=video.captureStream();
   stream.getVideoTracks().forEach(t=>t.stop());
   analyser=context.createAnalyser();
   analyser.fftSize=1024;analyser.smoothingTimeConstant=.15;
   bins=new Float32Array(analyser.frequencyBinCount);
   timer=setInterval(tick,80)
  }catch{stop();display('Sangsøgning utilgængelig')}
 }
 function resume(){if(context?.state==='suspended')context.resume().catch(()=>{})}
 return {start,clear,stop,resume,get suspended(){return context?.state==='suspended'}}
}
// Count distinct local days as well as episodes. Repeated evidence on
// different days comes first, independent of any known male markers.
function canaryHistory(rows){
 const date=new Intl.DateTimeFormat('da-DK',{timeZone:'Europe/Copenhagen',day:'numeric',month:'short'});
 const time=new Intl.DateTimeFormat('da-DK',{timeZone:'Europe/Copenhagen',hour:'2-digit',minute:'2-digit'});
 const groups=new Map();
 for(const row of rows.slice().sort((a,b)=>b.last-a.last)){
  const key=row.box.join(',');
  if(!groups.has(key))groups.set(key,{box:row.box,number:row.number,last:row.last,days:new Map(),count:0});
  const group=groups.get(key),day=date.format(row.start);
  if(!group.days.has(day))group.days.set(day,[]);
  group.days.get(day).push({number:row.number,time:time.format(row.start)});
  group.count++
 }
 return [...groups.values()].sort((a,b)=>b.days.size-a.days.size||b.count-a.count||b.last-a.last)
}
if(typeof module!=='undefined')module.exports={canaryPens,canaryNeighbors,canaryTone,canarySong,canaryMotion,canaryWinner,canaryHistory};
