// The TV adapter calls gardenKey directly. Only start video on explicit open.
(()=>{
 if(location.protocol!=='https:')return;
 const panel=document.createElement('dialog');
 panel.id='gardenPanel';
 panel.setAttribute('aria-label','Havekamera');
 panel.innerHTML='<video muted playsinline disablepictureinpicture></video>'+
  '<div class="gardenTop"><strong>Havekamera</strong><span>LIVE</span><button aria-label="Luk Havekamera">×</button></div>'+
  '<div class="gardenNote" role="status"><p></p><button hidden>Prøv igen</button></div>';
 document.body.append(panel);
 const video=panel.querySelector('video'),note=panel.querySelector('.gardenNote');
 const [close,retry]=panel.querySelectorAll('button');
 let player,attempt=0,timeout,fade;
 // Coordinates refer to the full sensor image, independent of the screen and zoom.
 const dock=document.createElement('div');
 dock.id='gardenDock';
 dock.innerHTML=`
  <div id="gardenPad" role="group" aria-label="Flyt udsnit">
   <button data-dir="Up" aria-label="Op">↑</button>
   <button data-dir="Left" aria-label="Venstre">←</button>
   <button data-dir="Right" aria-label="Højre">→</button>
   <button data-dir="Down" aria-label="Ned">↓</button>
  </div>
  <div id="gardenActions">
   <div id="gardenScale">
    <button aria-label="Zoom ud">−</button><button aria-label="Nulstil zoom">1×</button><button aria-label="Zoom ind">+</button>
   </div>
   <button id="gardenSound" aria-label="Lyd" aria-pressed="false">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
     <path d="M3 9h4l5-4v14l-5-4H3z"/><path class="off" d="m16 10 5 5m0-5-5 5"/>
     <path class="on" d="M16 9q3 3 0 6m3-9q6 6 0 12"/>
    </svg><span>Lyd fra</span>
   </button>
   <button id="gardenFollow" aria-pressed="false">Følg rotter</button>
   <button id="gardenViews" aria-controls="gardenSheet">Positioner</button>
   <button id="gardenSave" aria-controls="gardenSheet">Gem position</button>
  </div>
  <div id="gardenHint">Pile flytter udsnittet · OK for betjening</div>
  <div id="gardenSheet" hidden></div>
  <div id="gardenFeedback" role="status" hidden></div>`;
 panel.append(dock);
 const el=id=>dock.querySelector('#garden'+id);
 const [minus,level,plus]=el('Scale').querySelectorAll('button');
 const actions=el('Actions'),sound=el('Sound'),follow=el('Follow'),sheet=el('Sheet'),feedback=el('Feedback');
 const active=()=>panel.open&&!document.hidden&&panel.classList.contains('running');
 const tv=()=>!!window.familieTv;
 let x=.5,y=.5,zoom=1,automatic=false,stopDetector,session=0,lost,notice;
 function tell(message){
  feedback.textContent=message;
  feedback.hidden=false;
  clearTimeout(notice);
  notice=setTimeout(()=>feedback.hidden=true,3200)
 }
 function paint(){
  if(!panel.open)return;
  const w=panel.clientWidth,h=panel.clientHeight,ratio=video.videoWidth/video.videoHeight||w/h;
  const dx=(.5-x)*Math.min(w,h*ratio)*zoom,dy=(.5-y)*Math.min(h,w/ratio)*zoom;
  video.style.transform='translate('+dx+'px,'+dy+'px) scale('+zoom+')'
 }
 const label=z=>String(z).replace('.',',')+'×';
 function frame(z,cx=.5,cy=.5){
  zoom=Math.min(4,Math.max(1,z));
  const edge=.5/zoom,limit=n=>Math.min(1-edge,Math.max(edge,n));
  x=limit(cx);y=limit(cy);
  level.textContent=label(zoom);
  minus.setAttribute('aria-disabled',String(zoom===1));
  plus.setAttribute('aria-disabled',String(zoom===4));
  paint()
 }
 video.addEventListener('resize',paint);
 window.addEventListener('resize',paint);

 function stopFollowing(){
  ++session;
  clearTimeout(lost);lost=null;
  stopDetector?.();stopDetector=null;
  panel.classList.remove('tracking')
 }
 function detect(){
  if(!automatic||!active()||stopDetector)return;
  const id=++session;
  function result(target){
   if(id!==session||!active())return;
   if(target?.error){
    manual();tell('Automatisk sporing er ikke tilgængelig.');return
   }
   if(!target){
    // Avoid snapping back on a single missed frame.
    if(!lost&&zoom>1)lost=setTimeout(()=>{
     lost=null;
     if(id===session&&active()){frame(1);panel.classList.remove('tracking')}
    },1800);
    return
   }
   clearTimeout(lost);lost=null;
   if(!panel.classList.contains('tracking'))tell('Mulig rotte');
   panel.classList.add('tracking');
   const fit=Math.floor(1.2/Math.max(target.w,target.h))/2;
   frame(Math.max(1.5,fit),target.x,target.y)
  }
  try{
   const release=window.gardenDetect(video,result);
   // Unsupported browsers can report an error before returning the handle.
   if(id===session)stopDetector=release;
   else release?.()
  }catch{result({error:true})}
 }
 function manual(){
  automatic=false;
  stopFollowing();
  feedback.hidden=true;
  follow.setAttribute('aria-pressed','false');
  follow.title='Følg mulige rotter automatisk'
 }
 function resume(){
  automatic=true;
  feedback.hidden=true;
  follow.setAttribute('aria-pressed','true');
  follow.title='Stop automatisk sporing';
  frame(1);detect()
 }
 follow.onclick=()=>automatic?manual():resume();
 function pan(dir){
  manual();
  const next=zoom===1?2:zoom,step=.24/next;
  frame(next,x+(dir==='Right'?step:dir==='Left'?-step:0),y+(dir==='Down'?step:dir==='Up'?-step:0))
 }
 for(const button of el('Pad').children)button.onclick=()=>pan(button.dataset.dir);
 minus.onclick=()=>{manual();frame(zoom-.5,x,y)};
 plus.onclick=()=>{manual();frame(zoom+.5,x,y)};
 level.onclick=()=>{manual();frame(1)};
 function showSound(){
  sound.setAttribute('aria-pressed',String(!video.muted));
  sound.querySelector('span').textContent=video.muted?'Lyd fra':'Lyd til';
  sound.title=video.muted?'Slå lyd til':'Slå lyd fra'
 }
 video.addEventListener('volumechange',showSound);
 sound.onclick=async()=>{
  if(!active())return;
  if(video.audioTracks?.length===0){tell('Ingen lyd fra kameraet.');return}
  const id=attempt;
  video.muted=!video.muted;
  showSound();
  if(video.muted)return;
  try{await video.play()}catch{
   if(id!==attempt)return;
   video.muted=true;showSound();
   tell('Kunne ikke slå lyden til.');
   video.play().catch(()=>{})
  }
 };

 // Store only numeric framing, on this display. TV users don't need a keyboard.
 const storage='familie.gardenViews';
 function watch(){
  sheet.hidden=true;
  dock.classList.remove('tools','choosing');
  reveal()
 }
 function choose(saving){
  let positions;
  try{positions=JSON.parse(localStorage.getItem(storage))}
  catch{tell('Kan ikke læse positioner på denne skærm.');return}
  if(!Array.isArray(positions))positions=[];
  const valid=p=>p&&[p.x,p.y,p.zoom].every(Number.isFinite)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&p.zoom>=1&&p.zoom<=4;
  const current={x,y,zoom};
  sheet.innerHTML='<h2>'+(saving?'Gem position':'Positioner')+'</h2><p>Kun på denne skærm</p>';
  const add=(name,action)=>{
   const button=document.createElement('button');
   button.textContent=name;button.onclick=action;sheet.append(button);
   return button
  };
  for(let i=0;i<4;i++){
   const p=positions[i],name='Position '+(i+1),exists=valid(p);
   const button=add((saving&&exists?'Erstat ':'')+name+' · '+(exists?label(p.zoom):'Ledig'),()=>{
    watch();
    if(saving){
     positions[i]=current;
     try{localStorage.setItem(storage,JSON.stringify(positions));tell(name+' gemt')}
     catch{tell('Kan ikke gemme på denne skærm.')}
    }else{
     manual();frame(p.zoom,p.x,p.y);tell(name+' · '+label(zoom))
    }
   });
   button.disabled=!saving&&!exists
  }
  add('Tilbage',watch);
  sheet.hidden=false;dock.classList.add('choosing');
  reveal();
  sheet.querySelector('button:enabled').focus()
 }
 el('Views').onclick=()=>choose(false);
 el('Save').onclick=()=>choose(true);
 function stop(){
  ++attempt;
  stopFollowing();
  sheet.hidden=feedback.hidden=true;
  dock.classList.remove('tools','choosing');
  video.muted=true;showSound();
  clearTimeout(timeout);clearTimeout(fade);
  video.onplaying=video.onerror=video.onwaiting=video.onended=null;
  video.onstalled=video.onpause=video.ontimeupdate=null;
  player?.destroy();player=null;
  video.pause();video.removeAttribute('src');video.load();
  panel.classList.remove('running','clear')
 }
 function reveal(){
  clearTimeout(fade);
  panel.classList.remove('clear');
  if(active()&&sheet.hidden&&!dock.classList.contains('tools'))fade=setTimeout(()=>panel.classList.add('clear'),4000)
 }
 async function start(){
  stop();
  if(!panel.open||document.hidden)return;
  const id=attempt;
  const fail=()=>{
   if(id!==attempt)return;
   stop();
   note.querySelector('p').textContent='Kan ikke vise Havekamera lige nu.';
   note.hidden=retry.hidden=false;
   retry.focus()
  };
  const wait=()=>{
   if(id!==attempt)return;
   stopFollowing();
   clearTimeout(fade);
   panel.classList.remove('running','clear');
   note.querySelector('p').textContent='Henter livebillede…';
   retry.hidden=true;note.hidden=false;
   clearTimeout(timeout);timeout=setTimeout(fail,25000)
  };
  wait();
  close.focus();video.muted=true;
  video.onwaiting=video.onstalled=video.onpause=wait;
  video.onended=video.onerror=fail;
  video.onplaying=()=>{
   if(id!==attempt)return;
   if(!panel.open||document.hidden)return;
   clearTimeout(timeout);note.hidden=true;
   panel.classList.add('running');reveal();detect()
  };
  // A stalled network request may recover without another playing event.
  video.ontimeupdate=()=>{
   if(id===attempt&&!active()&&!video.paused&&video.readyState>=3)video.onplaying()
  };
  const play=()=>{if(id===attempt)video.play().catch(fail)};
  try{
   const url='/familie/birdcam/garden/index.m3u8';
   if(video.canPlayType('application/vnd.apple.mpegurl')&&!window.MediaSource){
    video.src=url;play();return
   }
   await document.getElementById('birdOpen').loadPlayer();
   if(id!==attempt)return;
   if(!window.Hls?.isSupported()){video.src=url;play();return}
   player=new Hls({enableWorker:false,backBufferLength:6,maxBufferLength:10,
    liveSyncDurationCount:2,manifestLoadPolicy:{default:{maxTimeToFirstByteMs:18000,
     maxLoadTimeMs:22000,timeoutRetry:null,errorRetry:null}}});
   player.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)fail()});
   player.on(Hls.Events.MANIFEST_PARSED,play);
   player.loadSource(url);player.attachMedia(video)
  }catch{fail()}
 }
 panel.startGarden=()=>{
  panel.showModal();
  dock.classList.toggle('tv',tv());
  resume();start()
 };
 close.onclick=()=>panel.close();
 retry.onclick=start;
 video.onclick=()=>sheet.hidden?reveal():watch();
 panel.addEventListener('pointermove',reveal);
 panel.addEventListener('pointerdown',reveal);
 panel.addEventListener('focusin',reveal);
 panel.onclose=stop;
 const directions=['Up','Down','Left','Right'];
 panel.gardenKey=key=>{
  reveal();
  if(key==='Back'){
   if(!sheet.hidden||dock.classList.contains('tools'))watch();
   else panel.close();
   return true
  }
  if(!active()){
   if(key==='OK'&&!retry.hidden)start();
   return true
  }
  if(!sheet.hidden||dock.classList.contains('tools')){
   const options=[...(sheet.hidden?actions:sheet).querySelectorAll('button:enabled')];
   const current=options.indexOf(document.activeElement);
   if(key==='OK'){
    // Android WebView needs the real D-pad click for audible playback.
    if(tv()&&options[current]===sound)return 'native';
    options[current]?.click()
   }else if(directions.includes(key)){
    const delta=key==='Left'||key==='Up'?-1:1;
    options[(current+delta+options.length)%options.length].focus()
   }
  }else if(key==='OK'){
   dock.classList.add('tools');plus.focus();reveal()
  }else if(directions.includes(key))pan(key);
  return true
 };
 panel.oncancel=e=>{e.preventDefault();panel.gardenKey('Back')};
 panel.addEventListener('keydown',e=>{
  reveal();
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.key==='Escape'){e.preventDefault();panel.gardenKey('Back')}
  else if(e.key.startsWith('Arrow')){e.preventDefault();panel.gardenKey(e.key.slice(5))}
  else if(active()&&sheet.hidden&&['+','=','-','0'].includes(e.key)){
   e.preventDefault();
   (e.key==='-'?minus:e.key==='0'?level:plus).click()
  }
 });
 document.addEventListener('visibilitychange',()=>{if(panel.open)start()});
 window.addEventListener('pagehide',stop);
 window.addEventListener('pageshow',e=>{if(e.persisted&&panel.open)start()})
})();
