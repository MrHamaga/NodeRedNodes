(()=>{
 if(location.protocol!=='https:')return;
 const open=document.getElementById('birdOpen');
 const preview=document.createElement('video');
 preview.muted=preview.playsInline=preview.disablePictureInPicture=true;
 preview.setAttribute('aria-hidden','true');
 open.prepend(preview);
 const caption=open.querySelector('strong');
 const panel=document.createElement('dialog');
 panel.id='birdPanel';
 panel.setAttribute('aria-label','Birdcam');
 panel.innerHTML='<video muted playsinline disablepictureinpicture></video>'+
  '<div class="birdBar"><span>Birdcam <b hidden>LIVE</b></span><button aria-label="Luk Birdcam" autofocus>×</button></div>'+
  '<div class="birdNote"><p role="status"></p><button hidden>Prøv igen</button></div>';
 document.body.append(panel);
 const video=panel.querySelector('video'),[close,retry]=panel.querySelectorAll('button');
 const note=panel.querySelector('.birdNote'),message=panel.querySelector('p'),live=panel.querySelector('b');
 const base='/familie/birdcam/';
 const controls=birdControls(panel,video,close,retry,live);
 let player,script,attempt=0,timer,target;
 function loadPlayer(){
  if(!script)script=new Promise((resolve,reject)=>{
   const tag=document.createElement('script');
   tag.src=base+'player.js';
   tag.onload=resolve;
   tag.onerror=()=>{script=null;tag.remove();reject()};
   document.head.append(tag)
  });
  return script
 }
 open.loadPlayer=loadPlayer;
 function stop(){
  if(target===video)controls.reset();
  ++attempt;
  clearTimeout(timer);
  if(!target)return;
  target.onplaying=target.onerror=target.onwaiting=target.onended=null;
  if(player){player.destroy();player=null}
  target.muted=true;
  target.pause();
  target.removeAttribute('src');
  target.load();
  target=null;
  open.classList.remove('playing');
  live.hidden=true
 }
 async function start(){
  stop();
  if(document.hidden||(!panel.open&&!open.getClientRects().length))return;
  const thumb=!panel.open,media=thumb?preview:video;
  target=media;
  const id=attempt;
  const fail=()=>{
   if(id!==attempt)return;
   stop();
   if(thumb){caption.textContent='Intet billede';return}
   message.textContent='Kan ikke vise Birdcam lige nu.';
   note.hidden=retry.hidden=false;
   retry.focus()
  };
  const wait=()=>{
   if(id!==attempt)return;
   if(thumb){
    caption.textContent='Henter billede…';
    open.classList.remove('playing')
   }else{
    message.textContent='Henter livebillede…';
    live.hidden=retry.hidden=true;
    note.hidden=false
   }
   clearTimeout(timer);
   timer=setTimeout(fail,25000)
  };
  const play=()=>{if(id===attempt)media.play().catch(fail)};
  wait();
  if(!thumb)close.focus();
  media.muted=true;
  media.onwaiting=wait;
  media.onended=media.onerror=fail;
  media.onplaying=()=>{
   if(id!==attempt)return;
   clearTimeout(timer);
   if(thumb){caption.textContent='Live';open.classList.add('playing');return}
   note.hidden=true;
   live.hidden=false;
   controls.start()
  };
  try{
   const url=base+'index.m3u8';
   if(media.canPlayType('application/vnd.apple.mpegurl')&&!window.MediaSource){
    media.src=url;play();return
   }
   await loadPlayer();
   if(id!==attempt)return;
   if(!window.Hls?.isSupported()){
    if(!media.canPlayType('application/vnd.apple.mpegurl'))return fail();
    media.src=url;play();return
   }
   player=new Hls({enableWorker:false,backBufferLength:6,maxBufferLength:8,liveSyncDurationCount:2,
    manifestLoadPolicy:{default:{maxTimeToFirstByteMs:18000,maxLoadTimeMs:22000,timeoutRetry:null,errorRetry:null}}});
   player.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)fail()});
   player.on(Hls.Events.MANIFEST_PARSED,(_,data)=>{
    if(id!==attempt)return;
    controls.audioAvailable(!!data.audioTracks?.length||data.levels.some(l=>l.audioCodec));
    play()
   });
   player.loadSource(url);
   player.attachMedia(media)
  }catch{fail()}
 }
 open.onclick=()=>{
  controls.open();
  panel.showModal();
  panel.classList.add('overlay');
  start()
 };
 close.onclick=()=>panel.close();
 retry.onclick=start;
 panel.onclose=()=>{
  delete panel.dataset.autoFollow;
  panel.classList.remove('overlay');
  start();
  open.focus({preventScroll:true})
 };
 document.addEventListener('familyOverview',start);
 document.addEventListener('visibilitychange',start);
 window.addEventListener('pagehide',stop);
 window.addEventListener('pageshow',e=>{if(e.persisted)start()})
// The TV adapter sends key names directly, without DOM key events.
function birdControls(panel,video,close,retry,live){
 const dock=document.createElement('div');
 dock.id='birdDock';
 dock.innerHTML=`
 <div id="birdCages"></div>
 <div id="birdBrowse" hidden>
  <button aria-label="Forrige bur">←</button><button>Betjening</button><button aria-label="Næste bur">→</button>
  <button hidden>Følg</button>
 </div>
 <div id="birdMarks"></div>
 <div id="birdFinder"><span id="birdCount"></span><button id="birdFollow" hidden>Følg</button></div>
 <div id="birdFeedback" role="status" hidden></div>
 <button id="birdMotor" aria-pressed="false">Drej kamera</button>
 <div id="birdPad" aria-label="Flyt udsnit">
  <button data-dir="Up" aria-label="Op">↑</button>
  <button data-dir="Left" aria-label="Venstre">←</button>
  <button data-dir="Right" aria-label="Højre">→</button>
  <button data-dir="Down" aria-label="Ned">↓</button>
 </div>
 <div id="birdActions">
  <div id="birdScale"><button aria-label="Zoom ud">−</button><button aria-label="Nulstil zoom">1×</button><button aria-label="Zoom ind">+</button></div>
  <button id="birdSound" aria-label="Lyd" aria-pressed="false" title="Slå lyd til">
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 9h4l5-4v14l-5-4H3z"/><path class="off" d="m16 10 5 5m0-5-5 5"/>
    <path class="on" d="M16 9q3 3 0 6m3-9q6 6 0 12"/>
   </svg><span>Lyd fra</span>
  </button>
  <button id="birdViews">Positioner</button><button id="birdSave">Gem position</button>
  <button id="birdHide" aria-label="Skjul betjening">⌄</button>
 </div>
 <button id="birdReveal">Betjening</button>
 <div id="birdHint">Pile flytter udsnittet · OK for betjening</div>
 <div id="birdSheet" hidden></div>`;
 panel.append(dock);
 const el=id=>dock.querySelector('#bird'+id);
 const pad=el('Pad'),actions=el('Actions'),sheet=el('Sheet'),feedback=el('Feedback');
 const [minus,level,plus]=el('Scale').querySelectorAll('button');
 const views=el('Views'),save=el('Save'),hide=el('Hide'),reveal=el('Reveal');
 const sound=el('Sound');
 let hasAudio=true;
 function soundState(){
  sound.setAttribute('aria-pressed',String(!video.muted));
  sound.querySelector('span').textContent=video.muted?'Lyd fra':'Lyd til';
  sound.title=video.muted?'Slå lyd til':'Slå lyd fra'
 }
 video.addEventListener('volumechange',soundState);
 sound.onclick=async()=>{
  if(!active())return;
  if(!hasAudio||video.audioTracks?.length===0){tell('Ingen lyd fra kameraet.');return}
  const id=epoch;
  video.muted=!video.muted;
  soundState();
  if(video.muted)return;
  try{await video.play()}catch{
   if(id!==epoch)return;
   video.muted=true;
   soundState();
   tell('Kunne ikke slå lyden til.');
   video.play().catch(()=>{})
  }
 };
 let zoom=1,screen='watch',busy=false,request,notice,fade,readyAt=0,state,epoch=0;
 const remote=()=>!!window.familieTv;
 const active=()=>panel.open&&!live.hidden&&!document.hidden;
 const buttons=root=>[...root.querySelectorAll('button,input')].filter(e=>!e.hidden&&!e.disabled);
 const focus=b=>{b?.focus({preventScroll:true});if(sheet.contains(b))b.scrollIntoView({block:'nearest'})};
 function tell(text){
  feedback.textContent=text;
  feedback.hidden=false;
  clearTimeout(notice);
  notice=setTimeout(()=>feedback.hidden=true,3200)
 }
 const motor=el('Motor');
 let physical=false,x=.5,y=.5;
 const marks=el('Marks'),count=el('Count'),follow=el('Follow');
 let tracks=[],selected=null,tracking=false,detector,sample,deadline;
 const cages=[];
 const browse=el('Browse'),[prevCage,overview,nextCage,pursue]=browse.querySelectorAll('button');
 let grid=false,cage=null,missedGrid=0,pending=null;
 // Lock onto two consistent frames. Hold the geometry while birds move and
 // discard old occupancy and selections when the camera changes direction.
 function sameLayout(a,b){
  if(!a||a.length!==b.length)return false;
  let dx=0,dy=0;
  const close=a.every((c,i)=>{
   const d=b[i];
   dx+=c.x-d.x;dy+=c.y-d.y;
   return Math.abs(c.x-d.x)<.018&&Math.abs(c.y-d.y)<.034&&
    Math.abs(c.w-d.w)<.035&&Math.abs(c.h-d.h)<.065
  });
  // A small common displacement is a camera move even if no individual
  // boundary crossed the per-cage jitter threshold.
  return close&&Math.abs(dx)<=.007*a.length&&Math.abs(dy)<=.012*a.length
 }
 function setLayout(boxes){
  pending=null;missedGrid=0;
  grid=boxes.length>0;
  if(cage||selected)scale(1);
  cages.length=0;
  tracks=[];marks.replaceChildren();
  const layer=el('Cages');
  layer.replaceChildren();
  for(const rect of boxes){
   const mark=document.createElement('button');
   const box={...rect,mark,until:0};
   mark.setAttribute('aria-label','Bur '+(cages.length+1));
   mark.onclick=()=>chooseCage(box);
   layer.append(mark);
   cages.push(box)
  }
 }
 function updateLayout(boxes){
  if(sameLayout(cages,boxes)){pending=null;missedGrid=0;return}
  if(boxes.length&&sameLayout(pending,boxes)){setLayout(boxes);return}
  pending=boxes;
  if(grid&&++missedGrid>=4)setLayout([])
 }
 const belongs=(t,c)=>Math.abs(t.x-c.x)<=c.w/2&&Math.abs(t.y-c.y)<=c.h/2;
 function members(c){return tracks.filter(t=>!t.misses&&belongs(t,c))}
 function refreshCages(){
  const now=performance.now();
  for(const c of cages){
   if(grid&&members(c).length)c.until=now+8000;
   c.mark.classList.toggle('occupied',c.until>now)
  }
  const browsing=grid&&(zoom===1||!!cage)&&screen==='watch';
  dock.classList.toggle('browsing',browsing);
  panel.classList.toggle('inCage',!!cage);
  browse.hidden=!browsing||remote();
  const title=cage?'Oversigt':'Betjening',action=selected?'Vis bur':'Følg';
  if(overview.textContent!==title)overview.textContent=title;
  pursue.hidden=!cage;
  pursue.disabled=!!cage&&!selected&&!members(cage).length;
  if(pursue.textContent!==action)pursue.textContent=action
 }
 function chooseCage(c){
  clearSelection();
  zoom=1;
  cage=c;
  feedback.hidden=el('Hint').hidden=true;
  x=c.x;y=c.y;
  refreshCages();paint()
 }
 function cycleCage(dir,all=false){
  const now=performance.now();
  let list=cages.filter(c=>c===cage||c.until>now);
  if(all||!list.some(c=>c.until>now))list=cages;
  const i=list.indexOf(cage);
  chooseCage(list[(i<0?(dir>0?0:list.length-1):i+dir+list.length)%list.length])
 }
 function followInCage(){
  if(selected)return chooseCage(cage);
  const bird=members(cage)[0];
  if(!bird)return;
  selectBird(bird);follow.click();refreshCages()
 }
 prevCage.onclick=()=>cycleCage(-1);
 nextCage.onclick=()=>cycleCage(1);
 overview.onclick=()=>cage?scale(1):tools();
 pursue.onclick=followInCage;
 function clearSelection(){
  selected=null;
  tracking=false;
  follow.hidden=true;
  follow.setAttribute('aria-pressed','false');
  follow.textContent='Følg'
 }
 function selectBird(bird){
  selected=bird;
  x=bird.x;y=bird.y;
  follow.hidden=false;
  scale(zoom===1?Math.max(1.5,Math.min(4,Math.floor(1.4/Math.max(bird.w,bird.h))/2)):zoom);
  if(remote()&&!cage&&!panel.dataset.autoFollow)tell('← → Vælg fugl · ↑ ↓ Zoom · OK Følg · Tilbage Oversigt')
 }
 follow.onclick=()=>{
  if(!selected)return;
  tracking=!tracking;
  follow.setAttribute('aria-pressed',String(tracking));
  follow.textContent=tracking?'Stop':'Følg';
  if(tracking){x=selected.x;y=selected.y;paint()}
 };
 // Match in image coordinates, independent of pan, zoom and detector order.
 function updateBirds(birds){
  const unmatched=new Set(tracks);
  const pairs=[];
  for(const bird of birds)for(const track of tracks){
   const distance=Math.hypot(track.x-bird.x,track.y-bird.y);
   if(distance<Math.max(.055,Math.min(.2,Math.max(track.w,track.h)*.85)))pairs.push({track,bird,distance})
  }
  const fresh=new Set(birds);
  for(const {track,bird} of pairs.sort((a,b)=>a.distance-b.distance)){
   if(!unmatched.has(track)||!fresh.has(bird))continue;
   unmatched.delete(track);fresh.delete(bird);
   Object.assign(track,bird,{misses:0})
  }
  for(const track of unmatched)track.misses++;
  tracks=tracks.filter(t=>t.misses<3);
  for(const bird of fresh){
   const mark=document.createElement('button');
   const track={...bird,misses:0,mark};
   mark.onclick=()=>selectBird(track);
   tracks.push(track)
  }
  tracks.sort((a,b)=>a.x-b.x);
  if(selected&&(!tracks.includes(selected)||(cage&&!belongs(selected,cage)))){
   if(cage)chooseCage(cage);
   else{clearSelection();scale(1);tell('Fuglen er ude af syne.')}
  }else if(tracking&&selected&&!selected.misses){
   x+=(selected.x-x)*.7;y+=(selected.y-y)*.7
  }
  // Only the personal TV view starts tracking without a manual selection.
  if(panel.dataset.autoFollow&&!selected&&!physical&&screen==='watch'){
   const first=tracks.find(t=>!t.misses);
   if(first){selectBird(first);follow.click()}
  }
  const visible=tracks.filter(t=>!t.misses).length;
  const label=visible===1?'1 fugl':visible?visible+' fugle':'Søger efter fugle…';
  if(count.textContent!==label)count.textContent=label;
  for(const mark of [...marks.children])if(!tracks.some(t=>t.mark===mark))mark.remove();
  for(const t of tracks)if(!t.mark.isConnected)marks.append(t.mark);
  refreshCages();
  paint()
 }
 function stopDetection(){
  clearTimeout(sample);clearTimeout(deadline);
  detector?.terminate();detector=null;
  setLayout([]);
  count.textContent='';clearSelection();
  refreshCages()
 }
 function detect(){
  if(detector||physical||!active()||!video.videoWidth)return;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=300;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const wide=document.createElement('canvas');
  wide.width=960;wide.height=540;
  const detailCtx=wide.getContext('2d',{willReadFrequently:true});
  let worker,last=-1;
  function fail(){
   if(detector!==worker)return;
   stopDetection();count.textContent='Fuglesøgning utilgængelig'
  }
  function next(){
   if(worker!==detector)return;
   if(!active()||video.readyState<2||video.currentTime===last){sample=setTimeout(next,250);return}
   try{
    last=video.currentTime;
    detailCtx.drawImage(video,0,0,960,540);
    const detail=detailCtx.getImageData(0,0,960,540);
    ctx.drawImage(wide,0,0,300,300);
    const image=ctx.getImageData(0,0,300,300);
    worker.postMessage({image,detail},[image.data.buffer,detail.data.buffer]);
    deadline=setTimeout(fail,15000)
   }catch{fail()}
  }
  count.textContent='Søger efter fugle…';
  try{
   worker=detector=new Worker('/familie/birdcam/detector/worker.js');
   deadline=setTimeout(fail,45000);
   worker.onerror=e=>{e.preventDefault();fail()};
   worker.onmessage=({data})=>{
    if(worker!==detector)return;
    clearTimeout(deadline);
    if(data.error)return fail();
    if(data.birds){updateLayout(data.cages||[]);updateBirds(data.birds)}
    sample=setTimeout(next,data.ready?0:tracking?100:350)
   }
  }catch{stopDetection();count.textContent='Fuglesøgning utilgængelig'}
 }
 // Coordinates are fractions of the uncropped image, excluding letterboxing.
 function frame(){
  const w=panel.clientWidth,h=panel.clientHeight;
  const ratio=video.videoWidth/video.videoHeight||w/h;
  return {w,h,width:Math.min(w,h*ratio),height:Math.min(h,w/ratio)}
 }
 function paint(){
  if(!panel.open)return;
  const {w,h,width,height}=frame();
  video.style.clipPath='';
  if(cage&&!selected){
   // Fit the whole cage above the touch controls. Keep the cage centered
   // even at the edge of the source image or on a portrait screen.
   const bar=remote()?0:76;
   const cw=cage.w*width,ch=cage.h*height;
   const fit=Math.min(w/cw,(h-bar)/ch);
   const dx=(.5-cage.x)*width*fit,dy=(.5-cage.y)*height*fit-bar/2;
   video.style.transform='translate('+dx+'px,'+dy+'px) scale('+fit+')';
   const left=w/2+(cage.x-.5)*width-cw/2,top=h/2+(cage.y-.5)*height-ch/2;
   video.style.clipPath='inset('+[top,w-left-cw,h-top-ch,left].map(n=>Math.max(0,n)+'px').join(' ')+')';
   return
  }
  if(grid&&zoom===1)for(const c of cages){
   Object.assign(c.mark.style,{left:w/2+(c.x-c.w/2-.5)*width+'px',top:h/2+(c.y-c.h/2-.5)*height+'px',
    width:c.w*width+'px',height:c.h*height+'px'})
  }
  const clamp=(v,limit)=>Math.max(-limit,Math.min(limit,v));
  const dx=clamp((.5-x)*width*zoom,Math.max(0,(width*zoom-w)/2));
  const dy=clamp((.5-y)*height*zoom,Math.max(0,(height*zoom-h)/2));
  video.style.transform='translate('+dx+'px,'+dy+'px) scale('+zoom+')';
  tracks.forEach((t,i)=>{
   const b=t.mark;
   b.hidden=!!t.misses;
   b.setAttribute('aria-label','Fugl '+(i+1));
   b.setAttribute('aria-pressed',String(t===selected));
   Object.assign(b.style,{
    left:w/2+dx+(t.x-.5)*width*zoom+'px',top:h/2+dy+(t.y-.5)*height*zoom+'px',
    width:t.w*width*zoom+'px',height:t.h*height*zoom+'px'
   })
  })
 }
 video.addEventListener('resize',paint);
 window.addEventListener('resize',paint);
 function scale(n){
  zoom=Math.min(4,Math.max(1,n));
  if(zoom===1){x=y=.5;cage=null;clearSelection()}
  refreshCages();
  level.textContent=String(zoom).replace('.',',')+'×';
  paint();
  minus.setAttribute('aria-disabled',String(zoom===1));
  plus.setAttribute('aria-disabled',String(zoom===4))
 }
 minus.onclick=()=>scale(zoom-.5);
 plus.onclick=()=>scale(zoom+.5);
 level.onclick=()=>scale(1);
 function motorMode(on){
  physical=on;
  if(on)stopDetection();
  motor.setAttribute('aria-pressed',String(on));
  motor.textContent=on?'Digital visning':'Drej kamera';
  pad.setAttribute('aria-label',on?'Drej kamera':'Flyt udsnit');
  el('Hint').textContent=on?'Pile drejer kameraet for alle · Tilbage for digital visning':'Pile flytter udsnittet · OK for betjening';
  scale(1)
 }
 motor.onclick=()=>{
  motorMode(!physical);
  detect();
  watch();
  tell(physical?'Pile drejer kameraet for alle.':'Digital visning · Kun på denne skærm')
 };
 function pan(dir){
  if(grid&&(cage||zoom===1)&&(dir==='Left'||dir==='Right'))return cycleCage(dir==='Right'?1:-1);
  if(cage&&!selected)return cycleCage(dir==='Up'?-1:1,true);
  const visible=tracks.filter(t=>!t.misses);
  if(visible.length&&(dir==='Left'||dir==='Right')){
   const idx=visible.indexOf(selected);
   const next=dir==='Right'?idx+1:idx<0?visible.length-1:idx-1;
   return selectBird(visible[(next+visible.length)%visible.length])
  }
  if(selected)return scale(zoom+(dir==='Up' ? .5 : dir==='Down' ? -.5 : 0));
  const {w,h,width,height}=frame();
  const horizontal=dir==='Right'||dir==='Left';
  const sign=dir==='Right'||dir==='Down'?1:-1;
  const size=horizontal?w/width:h/height;
  const n=zoom<=size?Math.min(4,Math.max(2,Math.ceil(size*2+1)/2)):zoom;
  const span=Math.min(1,size/n);
  const move=value=>Math.max(span/2,Math.min(1-span/2,value+sign*span*.4));
  if(horizontal)x=move(x);else y=move(y);
  scale(n)
 }
 function show(next,target){
  screen=next;
  clearTimeout(fade);
  dock.dataset.mode=next;
  dock.classList.toggle('birdTv',remote());
  refreshCages();
  sheet.hidden=next!=='sheet';
  if(sheet.hidden)sheet.replaceChildren();
  if(next==='watch'&&remote()){
   el('Hint').hidden=false;
   fade=setTimeout(()=>el('Hint').hidden=true,6500)
  }
  if(target)focus(target)
 }
 function watch(){show('watch');if(remote())document.activeElement?.blur()}
 function tools(target=plus){show('tools',target)}
 hide.onclick=()=>remote()||grid&&screen==='tools'?watch():show('quiet',reveal);
 reveal.onclick=()=>watch();
 video.onclick=()=>{if(!active()||!sheet.hidden)return;if(cage)return scale(1);screen==='quiet'?watch():show('quiet')};
 function reset(){
  ++epoch;
  stopDetection();
  motorMode(false);
  video.muted=true;
  hasAudio=true;
  soundState();
  request?.abort();
  busy=false;
  dock.removeAttribute('aria-busy');
  feedback.hidden=true;
  clearTimeout(notice);
  watch();
  dock.hidden=true;
  clearTimeout(fade)
 }
 function start(){
  if(!panel.open)return;
  paint();
  detect();
  if(dock.hidden){watch();dock.hidden=false}
 }
 function failed(status){
  tell(status===429?'Kameraet er optaget. Vent et øjeblik.':status===409?
   'Positionerne er ændret. Åbn dem igen.':'Ingen kontakt til kamerastyringen. Prøv igen.')
 }
 async function send(data,done){
  if(!active()||busy)return;
  if(!['list','delete'].includes(data.action)&&Date.now()<readyAt){
   if(['save','recall'].includes(data.action))failed(429);
   return
  }
  busy=true;
  const id=epoch,controller=request=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),7000);
  dock.setAttribute('aria-busy','true');
  try{
   const res=await fetch('/familie/birdcam/control',{method:'POST',headers:{'X-Familie':'1','Content-Type':'application/json'},
    body:JSON.stringify(data),signal:controller.signal});
   if(!res.ok)throw res.status;
   const result=await res.json();
   if(id!==epoch||!panel.open)return;
   if(result.moved||result.zoom)readyAt=Date.now()+(result.zoom?2500:650);
   done(result)
  }catch(code){
   if(id===epoch){
    if(code===409)tools(views);
    failed(code)
   }
  }finally{
   clearTimeout(timeout);
   if(id===epoch){busy=false;dock.removeAttribute('aria-busy')}
  }
 }
 function step(dir){
  if(!active()||(physical&&(busy||Date.now()<readyAt)))return;
  const btn=pad.querySelector('[data-dir="'+dir+'"]');
  if(!btn)return;
  btn.classList.add('birdStep');
  setTimeout(()=>btn.classList.remove('birdStep'),350);
  if(!physical)return pan(dir);
  send({action:dir},r=>tell(r.limit?'Kameraet kan ikke dreje længere.':btn.textContent+'  Billedet er et par sekunder forsinket.'))
 }
 for(const b of buttons(pad))b.onclick=()=>step(b.dataset.dir);
 function button(label,fn,cls=''){
  const b=document.createElement('button');
  b.textContent=label;b.onclick=fn;b.className=cls;sheet.append(b);return b
 }
 function heading(title,detail){
  show('sheet');
  sheet.innerHTML='<h2></h2><p></p>';
  sheet.firstChild.textContent=title;
  sheet.lastChild.textContent=detail
 }
 function openList(saving){
  send({action:'list'},r=>{state=r;list(saving)})
 }
 views.onclick=()=>openList(false);
 save.onclick=()=>openList(true);
 let back;
 function list(saving){
  const count=Object.keys(state.views).length;
  heading(saving?'Gem position':'Positioner',saving?'Gem retning og '+level.textContent+' zoom. Udsnittet centreres ved visning.':
   count?'Alle ser kamerabevægelsen. Zoom gælder kun her.':'Ingen gemte positioner endnu.');
  back=()=>tools(saving?save:views);
  let first,empty;
  for(let i=1;i<=8;i++){
   const v=state.views[i];
   if(!v&&!saving)continue;
   const btn=button(i+'   '+(v?v.name+'  ·  '+String(v.zoom).replace('.',',')+'×':'Ledig plads'),()=>saving?edit(i):choose(i),v?'':'birdEmpty');
   if(!first)first=btn;
   if(!v&&!empty)empty=btn
  }
  if(!count&&!saving)first=button('Gem position',()=>list(true));
  button('Tilbage',back,'birdSecondary');
  focus(empty||first)
 }
 function choose(slot){
  const v=state.views[slot];
  heading(v.name,'Kameraet flytter sig for alle, der ser med.');
  back=()=>list(false);
  const go=button('Vis position',()=>send({action:'recall',slot,revision:state.revision},r=>{
   motorMode(false);scale(r.zoom);detect();watch();tell('Viser '+v.name+' · '+level.textContent)
  }));
  button('Erstat med nuværende',()=>edit(slot));
  button('Slet position',()=>{
   heading('Slet '+v.name+'?','Fjerner den gemte position for alle på dashboardet.');
   back=()=>choose(slot);
   const cancel=button('Annuller',back);
   button('Slet',()=>send({action:'delete',slot,revision:state.revision},r=>{state=r;list(false);tell('Position slettet')}),'birdDanger');
   focus(cancel)
  });
  button('Tilbage',back,'birdSecondary');focus(go)
 }
 function edit(slot){
  const v=state.views[slot];
  heading(v?'Erstat '+v.name+'?':'Gem position '+slot,
   'Gemmer retningen og '+level.textContent+' zoom for hele familien. Navn er valgfrit.');
  back=()=>list(true);
  const input=document.createElement('input');
  input.maxLength=24;input.placeholder='Position '+slot;input.value=v?.name||'';
  input.setAttribute('aria-label','Navn på position');sheet.append(input);
  const submit=button(v?'Erstat position':'Gem',()=>send({action:'save',slot,name:input.value.trim(),zoom,revision:state.revision},r=>{
   state=r;watch();tell(r.views[slot].name+' er gemt')
  }));
  const cancel=button('Annuller',back,'birdSecondary');
  focus(v?cancel:submit)
 }
 function key(k){
  if(panel.dataset.autoFollow){
   delete panel.dataset.autoFollow;
   if(k==='Back'){panel.close();return true}
  }
  if(!retry.hidden){
   if(k==='Back')panel.close();
   else if(k==='OK')(document.activeElement===close?close:retry).click();
   else focus(k==='Up'||k==='Right'?close:retry);
   return true
  }
  if(k==='Back'){
   if(screen==='sheet')back();
   else if(screen==='tools')watch();
   else if(cage)scale(1);
   else if(physical||zoom>1){motorMode(false);detect();watch()}
   else panel.close();
   return true
  }
  if(!active())return true;
  if(screen==='watch'||screen==='quiet'){
   if(k==='OK')cage?followInCage():selected?follow.click():tools();
   else step(k);
   return true
  }
  const opts=buttons(screen==='sheet'?sheet:actions);
  if(screen==='tools')opts.push(motor);
  const current=document.activeElement,index=opts.indexOf(current);
  if(k==='OK'){
   if(index<0)focus(opts[0]);
   // Let the TV WebView dispatch a real button press for audible playback.
   else if(current.tagName==='INPUT'||(current===sound&&remote()))return 'native';
   else current.click()
  }else if(['Left','Up','Down','Right'].includes(k)){
   const delta=k==='Right'||k==='Down'?1:-1;
   focus(opts[(index+delta+opts.length)%opts.length])
  }
  return true
 }
 panel.birdKey=key;
 panel.oncancel=e=>{e.preventDefault();key('Back')};
 panel.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'&&e.key!=='Escape')return;
  if(e.key==='Escape'){e.preventDefault();key('Back');return}
  if(e.key.startsWith('Arrow')){e.preventDefault();key(e.key.slice(5))}
 });
 reset();
 return {reset,start,audioAvailable:yes=>{hasAudio=yes},open:()=>{motorMode(false);readyAt=0}}
}
})();
