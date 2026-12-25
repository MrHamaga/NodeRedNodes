// A dedicated worker belongs to one visible player. It receives only the
// unzoomed image and never writes video frames to storage or the network.
window.gardenDetect=function gardenDetect(video,notify){
 const panel=video.closest('dialog');
 const active=()=>panel?.open&&!document.hidden&&!video.paused&&!video.ended;
 let worker,timer,deadline,stopped=false,lastTime=-1;
 const canvas=document.createElement('canvas');
 canvas.width=640;canvas.height=360;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 function stop(){
  if(stopped)return;
  stopped=true;clearTimeout(timer);clearTimeout(deadline);
  worker?.terminate();worker=null;
  canvas.width=canvas.height=0;
  document.removeEventListener('visibilitychange',check);
  window.removeEventListener('pagehide',stop);
  panel?.removeEventListener('close',stop);
  for(const name of ['pause','ended','emptied','error'])video.removeEventListener(name,stop)
 }
 function check(){if(!active())stop()}
 function fail(){
  if(stopped)return;
  stop();notify({error:true})
 }
 function sample(){
  if(stopped)return;
  if(!active())return stop();
  if(video.readyState<2||video.currentTime===lastTime){timer=setTimeout(sample,180);return}
  lastTime=video.currentTime;
  try{
   ctx.drawImage(video,0,0,640,360);
   const image=ctx.getImageData(0,0,640,360);
   worker.postMessage(image.data.buffer,[image.data.buffer]);
   deadline=setTimeout(fail,15000)
  }catch{fail()}
 }
 if(!active())return stop;
 document.addEventListener('visibilitychange',check);
 window.addEventListener('pagehide',stop);
 panel.addEventListener('close',stop);
 for(const name of ['pause','ended','emptied','error'])video.addEventListener(name,stop);
 try{
  worker=new Worker('/familie/birdcam/garden/detector77/worker.js');
  worker.onerror=fail;
  worker.onmessage=({data})=>{
   clearTimeout(deadline);
   if(stopped)return;
   if(!active())return stop();
   if(data?.error)return fail();
   if(!data?.ready)notify(data);
   if(!stopped)timer=setTimeout(sample,data?.ready?0:180)
  };
  deadline=setTimeout(fail,120000)
 }catch{timer=setTimeout(fail,0)}
 return stop
};
