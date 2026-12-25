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
 <div id="birdQuick">
 <button id="birdClean" aria-label="Skjul alt" title="Skjul alt · Tryk på billedet for at vise igen">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
   <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>
  </svg><span>Skjul alt</span>
 </button>
 <button id="birdHistory" aria-label="Sanghistorik" title="Sanghistorik">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
   <path d="M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2"/>
  </svg><span>Sanghistorik</span>
 </button>
 <button id="birdSetup" aria-controls="birdPlan">Bure</button>
 </div>
 <div id="birdCages"></div>
 <div id="birdCageNumber" hidden></div>
 <div id="birdSinger" hidden aria-hidden="true">♪</div>
 <div id="birdCue" role="status"></div>
 <button id="birdSong" hidden></button>
 <div id="birdPlan" hidden>
  <div id="birdPens"></div>
  <div id="birdEditBar">
   <div id="birdInstruction"></div>
   <label id="birdNumberLabel">Bur nr. <input id="birdNumber" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" enterkeyhint="done" aria-label="Burnummer"></label>
   <button id="birdMale">Han</button><button id="birdJoin">Saml med højre</button>
   <button id="birdDivide">Indsæt skillevæg</button>
   <button id="birdCancel">Annuller</button><button id="birdApply">Gem</button>
  </div>
 </div>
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
  <button id="birdPrimary" hidden></button>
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
 const sound=el('Sound'),history=el('History'),quick=el('Quick');
 const clean=el('Clean'),primary=el('Primary');
 const unobstructed=()=>panel.classList.contains('videoOnly');
 // Only viewer input and screen changes restart this clock. Detector
 // updates and automatic tracking must leave the picture unobstructed.
 let overlayTimer;
 function resetOverlayTimer(){
  clearTimeout(overlayTimer);
  overlayTimer=null;
  if(!remote()||screen!=='watch'||unobstructed()||!active())return;
  overlayTimer=setTimeout(()=>{
   overlayTimer=null;
   if(remote()&&screen==='watch')videoOnly(true)
  },5000)
 }
 function videoOnly(on){
  if(on&&!active())return;
  if(on&&screen!=='watch')watch();
  panel.classList.toggle('videoOnly',on);
  resetOverlayTimer();
  if(on){
   waitingForPlan=false;
   feedback.hidden=true;
   document.activeElement?.blur()
  }
 }
 clean.onclick=()=>videoOnly(true);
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
 let zoom=1,screen='watch',busy=false,request,notice,readyAt=0,state,epoch=0;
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
 let tracks=[],selected=null,tracking=false,closeUp=false,detector,sample,deadline;
 const cages=[];
 const browse=el('Browse'),[prevCage,overview,nextCage,pursue]=browse.querySelectorAll('button');
 let grid=false,cage=null,missedGrid=0,pending=null,openings=[];
 const setup=el('Setup'),plan=el('Plan'),pens=el('Pens'),bar=el('EditBar');
 // Keep the entry point independent of the dock, which disappears while
 // loading, in the cage overview and during automatic TV tracking.
 quick.prepend(sound);
 panel.append(quick);
 let waitingForPlan=false;
 const male=el('Male'),join=el('Join'),divide=el('Divide'),apply=el('Apply');
 const number=el('Number'),cageNumber=el('CageNumber');
 const song=el('Song'),ring=el('Singer'),cue=el('Cue');
 let saved=null,draft,chosen=0,loading=false,saving=false,refresh,lastBirds=0,singer;
 // Each full-screen session starts wide. A manual selection takes precedence
 // until the viewer closes and reopens Birdcam, independent of TV profile.
 let automatic=false,singerSince=0,singerCage;
 // A male marker records what the family knows about the cage. It is
 // never evidence for or against any individual bird singing.
 const homeOf=t=>cages.find(c=>belongs(t,c));
 const numberOf=c=>c.number||c.automatic;
 // Start the brief cue once per stable estimate, even if the full controls
 // are still visible. A short gap in detection must not restart its clock.
 let lastCue;
 function singerCue(bird,home,now){
  if(bird){
   if(lastCue?.bird!==bird||lastCue.home!==home||now-lastCue.seen>=3000){
    lastCue={bird,home,until:now+3000};
    cue.textContent=home?'♪ Bur '+numberOf(home):'♪ Bur ukendt'
   }
   lastCue.seen=now
  }
  dock.classList.toggle('singerCue',!!bird&&now<lastCue.until)
 }
 const monitor=canaryMonitor(video,()=>{
  if(!active()||pending||screen==='plan'||performance.now()-lastBirds>1600)return null;
  return tracks.filter(t=>!t.misses)
 },(title,bird)=>{
  const home=bird&&homeOf(bird),now=performance.now();
  if(singer!==bird||singerCage!==home){
   singer=bird;singerCage=home;singerSince=now;paint()
  }
  if(home)title='♪ Bur '+numberOf(home)+' · '+title;
  else if(bird)title='♪ Mulig sanger · Bur ukendt';
  if(home&&now-singerSince>=1200)recordSong(home);
  // Only a stable winner redirects the local view. Never move the camera.
  const stable=bird&&now-singerSince>=640;
  if(stable&&bird!==selected&&autoView())autoTrack(bird);
  singerCue(stable?bird:null,home,now);
  if(remote()&&bird){
   const where=home?' · Bur '+numberOf(home):' · Bur ukendt';
   const following=selected===bird&&tracking;
   title=(following?'♪ Følger mulig sanger':'♪ Mulig sanger')+where+
    (ringInView()&&!(following&&closeUp)?' · OK for nærbillede':' · Tilbage til oversigt')
  }
  if(song.textContent!==title)song.textContent=title;
  song.hidden=!title
 });
 panel.addEventListener('pointerdown',e=>{
  if(!unobstructed()&&!clean.contains(e.target)&&!sound.contains(e.target)&&(e.target!==song||!monitor.suspended))automatic=false;
  monitor.resume()
 });
 panel.addEventListener('keydown',monitor.resume);
 song.onclick=()=>{
  monitor.resume();
  if(singerCage){automatic=false;chooseCage(singerCage)}
  else if(singer){automatic=false;autoTrack(singer)}
 };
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
 // A real divider may appear or disappear after an edit. Accept this only
 // where the saved split or join predicts the newly detected boundaries.
 function matchPlan(layout,boxes){
  if(!layout)return null;
  if(sameLayout(layout,boxes))return layout;
  const aligned=[];
  for(let i=0;i<layout.length;i++){
   const a=layout[i],seen=boxes[aligned.length];
   if(!seen)return null;
   let group;
   if(a.kind==='split'&&seen.w<a.w*.75)group=[a];
   else if(a.kind==='double'&&seen.w>a.w+layout[i+1].w*.6)group=[a,layout[++i]];
   if(group){
    for(const p of canaryPens(group))aligned.push({x:p.x,y:p.y,w:p.w,h:p.h,kind:'single',male:Number(p.male),
     number:p.number,rightNumber:group[1]?.number})
   }else aligned.push(a)
  }
  return sameLayout(aligned,boxes)?aligned:null
 }
 function setLayout(boxes){
  lastCue=null;
  pending=null;missedGrid=0;
  openings=boxes.map(b=>({...b}));
  if(screen==='plan'&&!sameLayout(draft,boxes)){
   watch();tell('Billedet er ændret. Vælg bure igen.')
  }
  const matched=matchPlan(saved?.layout,boxes);
  const layout=boxes.map((b,i)=>({...b,kind:matched?matched[i].kind:'single',male:matched?matched[i].male:0,
   number:matched?.[i].number,rightNumber:matched?.[i].rightNumber}));
  monitor.clear();
  grid=boxes.length>0;
  if(cage||selected)scale(1);
  cages.length=0;
  tracks=[];marks.replaceChildren();
  const layer=el('Cages');
  layer.replaceChildren();
  const anchors=matched?canaryPens(matched):null;
  for(const rect of canaryPens(layout)){
   const mark=document.createElement('button');
   const box={...rect,mark,until:0};
   const anchor=anchors?.[cages.length]||rect;
   box.region=[anchor.x,anchor.y,anchor.w,anchor.h].map(v=>Math.round(1000*v));
   box.mapped=!!matched;
   mark.setAttribute('aria-label','Bur '+(box.number||box.automatic)+(box.male?' med han':''));
   mark.dataset.number=numberOf(box);
   mark.classList.toggle('hasMale',box.male);
   mark.onclick=()=>chooseCage(box);
   layer.append(mark);
   cages.push(box)
  }
 }
 function updateLayout(boxes){
  if(sameLayout(openings,boxes)){pending=null;missedGrid=0;return}
  if(boxes.length&&sameLayout(pending,boxes)){setLayout(boxes);return}
  pending=boxes.map(b=>({...b}));
  monitor.clear();
  if(grid&&++missedGrid>=4)setLayout([])
 }
 const belongs=(t,c)=>Math.abs(t.x-c.x)<=c.w/2&&Math.abs(t.y-c.y)<=c.h/2;
 function members(c){return tracks.filter(t=>!t.misses&&belongs(t,c))}
 function refreshCages(){
  setup.classList.toggle('upShortcut',canOpenWithUp());
  sound.classList.toggle('downShortcut',canOpenWithUp());
  cageNumber.hidden=!cage||screen!=='watch';
  if(!cageNumber.hidden)cageNumber.textContent='Bur '+cage.mark.dataset.number;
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
  const bird=singer&&belongs(singer,cage)?singer:members(cage)[0];
  if(!bird)return;
  selectBird(bird);follow.click();refreshCages()
 }
 prevCage.onclick=()=>cycleCage(-1);
 nextCage.onclick=()=>cycleCage(1);
 overview.onclick=()=>cage?scale(1):tools();
 pursue.onclick=followInCage;
 function clearSelection(){
  selected=null;
  closeUp=false;
  tracking=false;
  follow.hidden=true;
  follow.setAttribute('aria-pressed','false');
  follow.textContent='Følg'
 }
 function selectBird(bird,closer=false){
  closeUp=closer;
  selected=bird;
  x=bird.x;y=bird.y;
  follow.hidden=false;
  const fit=Math.floor((closer?1.7:1.4)/Math.max(bird.w,bird.h))/2;
  scale(closer||zoom===1?Math.max(1.5,fit):zoom);
  if(remote()&&!cage&&!automatic&&!closer)tell('← → Vælg fugl · ↑ ↓ Zoom · OK Betjening · Tilbage Oversigt')
 }
 follow.onclick=()=>{
  if(!selected)return;
  tracking=!tracking;
  follow.setAttribute('aria-pressed',String(tracking));
  follow.textContent=tracking?'Stop':'Følg';
  if(tracking){x=selected.x;y=selected.y;paint()}
 };
 function autoView(){
  return automatic&&active()&&!physical&&!cage&&screen==='watch'
 }
 function canOpenWithUp(){
  return remote()&&!physical&&screen==='watch'&&((!cage&&zoom===1)||autoView()||closeUp)
 }
 function autoTrack(bird,closer=false){
  clearSelection();
  zoom=1;
  selectBird(bird,closer);
  follow.click()
 }
 // Match in image coordinates, independent of pan, zoom and detector order.
 function updateBirds(birds){
  lastBirds=performance.now();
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
  if(singer&&(singer.misses||homeOf(singer)!==singerCage))monitor.clear();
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
  const visible=tracks.filter(t=>!t.misses).length;
  const label=visible===1?'1 fugl':visible?visible+' fugle':'Søger efter fugle…';
  if(count.textContent!==label)count.textContent=label;
  for(const mark of [...marks.children])if(!tracks.some(t=>t.mark===mark))mark.remove();
  for(const t of tracks)if(!t.mark.isConnected)marks.append(t.mark);
  refreshCages();
  paint();
  if(waitingForPlan)openWhenReady()
 }
 function stopDetection(){
  clearTimeout(sample);clearTimeout(deadline);
  detector?.terminate();detector=null;
  monitor.stop();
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
   stopDetection();count.textContent='Fuglesøgning utilgængelig';
   if(waitingForPlan)openWhenReady()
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
   if(hasAudio)monitor.start();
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
  ring.hidden=true;
  if(screen==='plan')return paintPlan();
  function highlight(fit,dx,dy){
   if(!singer||singer.misses||screen!=='watch'||(cage&&!belongs(singer,cage)))return;
   ring.hidden=false;
   Object.assign(ring.style,{
    left:w/2+dx+(singer.x-.5)*width*fit+'px',top:h/2+dy+(singer.y-.5)*height*fit+'px',
    width:singer.w*width*fit+10+'px',height:singer.h*height*fit+10+'px'
   })
  }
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
   highlight(fit,dx,dy);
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
  highlight(zoom,dx,dy);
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
  const limit=closeUp?6:4;
  zoom=Math.min(limit,Math.max(1,n));
  if(zoom===1){x=y=.5;cage=null;clearSelection()}
  refreshCages();
  level.textContent=String(zoom).replace('.',',')+'×';
  paint();
  minus.setAttribute('aria-disabled',String(zoom===1));
  plus.setAttribute('aria-disabled',String(zoom===limit))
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
  waitingForPlan=false;
  quick.hidden=next==='plan'||next==='sheet';
  quick.classList.toggle('tv',remote());
  history.classList.toggle('shortcut',remote()&&next==='tools');
  clean.classList.toggle('shortcut',remote()&&next==='tools');
  if(next!=='tools')primary.hidden=true;
  plan.hidden=next!=='plan';
  panel.classList.toggle('planning',!plan.hidden);
  resetOverlayTimer();
  dock.dataset.mode=next;
  dock.classList.toggle('birdTv',remote());
  refreshCages();
  sheet.hidden=next!=='sheet';
  sheet.classList.remove('songLog');
  if(sheet.hidden)sheet.replaceChildren();
  if(next==='watch'&&remote())el('Hint').hidden=false;
  if(target)focus(target);
  paint()
 }
 function watch(){show('watch');if(remote())document.activeElement?.blur()}
 function tools(target=plus){show('tools',target)}
 hide.onclick=()=>remote()||grid&&screen==='tools'?watch():show('quiet',reveal);
 reveal.onclick=()=>watch();
 video.onclick=()=>{if(unobstructed())return videoOnly(false);if(!active()||!sheet.hidden||!plan.hidden)return;if(cage)return scale(1);screen==='quiet'?watch():show('quiet')};
 function reset(){
  videoOnly(false);
  ++epoch;
  clearInterval(refresh);refresh=null;
  plan.removeAttribute('aria-busy');
  number.readOnly=false;
  saved=null;loading=saving=false;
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
  setup.disabled=sound.disabled=history.disabled=true;
  dock.hidden=true;
  clearTimeout(overlayTimer);
  overlayTimer=null
 }
 function start(){
  if(!panel.open)return;
  setup.disabled=sound.disabled=history.disabled=false;
  paint();
  detect();
  if(!refresh){loadPlan();refresh=setInterval(loadPlan,30000)}
  if(dock.hidden){watch();dock.hidden=false}
  else if(!overlayTimer)resetOverlayTimer();
  if(waitingForPlan)openWhenReady()
 }
 async function planRequest(data,path='cages'){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),6000);
  try{
   const res=await fetch(base+path,{signal:controller.signal,...(data?{
    method:'POST',headers:{'X-Familie':'1','Content-Type':'application/json'},body:JSON.stringify(data)
   }:{})});
   if(!res.ok)throw res.status;
   const result=await res.json();
   if(path==='history')return result;
   if(!Number.isSafeInteger(result.revision)||!Array.isArray(result.layout))throw Error();
   return result
  }finally{clearTimeout(timeout)}
 }
 async function loadPlan(){
  if(loading||saving||screen==='plan')return;
  const id=epoch;
  loading=true;
  try{
   const result=await planRequest();
   if(id!==epoch||screen==='plan'||result.revision===saved?.revision)return;
   const redraw=grid&&(matchPlan(result.layout,openings)||matchPlan(saved?.layout,openings));
   saved=result;
   if(redraw){setLayout(openings);refreshCages();paint()}
  }catch{ /* Viewing and navigation remain available without shared settings. */ }
  finally{
   if(id===epoch){
    loading=false;
    if(waitingForPlan)openWhenReady()
   }
  }
 }
 let logWarning=false;
 function recordSong(home){
  if(!saved||!active()||pending||screen==='plan'||(saved.layout.length&&!home.mapped))return;
  const now=performance.now();
  if(home.nextReport>now)return;
  home.nextReport=now+60000;
  const event={revision:saved.revision,number:home.number||home.automatic,box:home.region};
  planRequest(event,'history').then(()=>{logWarning=false}).catch(code=>{
   logWarning=true;
   home.nextReport=performance.now()+15000;
   if(code===409&&active())loadPlan()
  })
 }
 function logHeading(title,info){
  heading(title,info);
  sheet.classList.add('songLog');
  sheet.scrollTop=0
 }
 function logRow(label,detail,action){
  const row=button('',action,'songRow');
  const top=document.createElement('span'),sub=document.createElement('small');
  top.textContent=label;sub.textContent=detail;
  row.append(top,sub);
  return row
 }
 const localTime=new Intl.DateTimeFormat('da-DK',{timeZone:'Europe/Copenhagen',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
 function historyCage(group){
  return cages.find(c=>c.region.every((v,i)=>Math.abs(v-group.box[i])<[12,20,20,32][i]))
 }
 function showHistory(groups){
  const paused=!saved||saved.layout.length&&!cages.some(c=>c.mapped);
  const note=logWarning?'Seneste registrering kunne ikke gemmes. ':paused?'Venter på den gemte burplan. ':'';
  logHeading('Sanghistorik',note+'Seneste 30 dage · Kun mens Birdcam er åbent. Flere dage med mulig sang er et spor. Det viser ikke, hvilken fugl der er en han.');
  back=watch;
  let first;
  if(!groups.length){
   const empty=document.createElement('p');
   empty.textContent='Ingen registreringer endnu. Alle bure tæller, også uden en markeret han.';
   sheet.append(empty)
  }
  for(const g of groups){
   const c=historyCage(g),n=c?.number||c?.automatic||g.number;
   const label='Bur '+n+(c?.male?' ♂':'')+' · '+g.days.size+(g.days.size===1?' dag':' dage');
   const detail=g.count+(g.count===1?' gang':' gange')+' · Senest '+localTime.format(g.last);
   const row=logRow(label,detail,()=>showDays(g,groups));
   if(!first)first=row
  }
  const refreshLog=button('Opdatér',openHistory);
  button('Tilbage',back,'birdSecondary');
  focus(first||refreshLog)
 }
 function showDays(group,groups){
  const c=historyCage(group),n=c?.number||c?.automatic||group.number;
  logHeading('Bur '+n+' · Mulig sang','Tider for første registrering. Gentagelser inden for to minutter tæller som én sangperiode.');
  back=()=>showHistory(groups);
  let first;
  if(c)first=button('Vis bur '+n,()=>{
   const current=historyCage(group);
   if(!current||pending)return tell('Buret er ikke synligt lige nu.');
   automatic=false;watch();chooseCage(current)
  });
  for(const [date,events] of group.days){
   const row=logRow(date+' · '+events.length+(events.length===1?' gang':' gange'),
    events.slice(0,4).map(e=>e.time).join(' · ')+(events.length>4?' …':''),()=>{
     logHeading('Bur '+n+' · '+date,'Tidspunkt og burnummer ved registrering');
     back=()=>showDays(group,groups);
     let start;
     for(const e of events){
      const b=button(e.time+' · Bur '+e.number,back,'birdSecondary');
      if(!start)start=b
     }
     button('Tilbage',back);focus(start)
    });
   if(!first)first=row
  }
  button('Tilbage',back,'birdSecondary');focus(first)
 }
 async function openHistory(){
  logHeading('Sanghistorik','Henter registreringer…');
  back=watch;
  const cancel=button('Tilbage',back,'birdSecondary');
  focus(cancel);
  try{
   const {rows}=await planRequest(null,'history');
   if(sheet.contains(cancel))showHistory(canaryHistory(rows))
  }catch{
   if(!sheet.contains(cancel))return;
   sheet.querySelector('p').textContent='Kunne ikke hente sanghistorikken.';
   focus(button('Prøv igen',openHistory))
  }
 }
 history.onclick=openHistory;
 function paintPlan(){
  const {w,h,width,height}=frame();
  const bottom=bar.offsetHeight+12,fit=Math.min(1,(h-bottom)/height);
  video.style.transform='translateY('+(-bottom/2)+'px) scale('+fit+')';
  for(const b of pens.children){
   const p=b.pen;
   Object.assign(b.style,{left:w/2+(p.x-p.w/2-.5)*width*fit+'px',top:(h-bottom)/2+(p.y-p.h/2-.5)*height*fit+'px',
    width:p.w*width*fit+'px',height:p.h*height*fit+'px'})
  }
 }
 function labelPen(b,p){
  b.pen=p;
  const value=p.number||p.automatic;
  b.textContent=value+(p.male?' ♂':'');
  b.setAttribute('aria-label','Bur '+value+(p.male?' med han':''))
 }
 function selectPen(i,editing=false){
  chosen=i;
  const p=pens.children[i].pen,box=draft[p.index];
  if(!editing)number.value=p.number||p.automatic;
  number.placeholder=p.automatic||'Auto';
  for(const b of pens.children)b.classList.toggle('chosen',b===pens.children[i]);
  male.setAttribute('aria-pressed',String(p.male));
  male.textContent=p.male?'Fjern han':'Markér han';
  join.hidden=!canaryNeighbors(box,draft[p.index+1]);
  divide.textContent=box.kind==='split'?'Fjern skillevæg':box.kind==='double'?'Del igen':'Indsæt skillevæg';
  el('Instruction').textContent='Bur '+(p.number||p.automatic)+(p.male?' · Han':' · Ingen han markeret')+
   (box.kind==='double'?' · Dobbeltbur':box.kind==='split'?' · Delt bur':'')+' · Gælder for alle';
  paintPlan()
 }
 number.onfocus=()=>number.select();
 number.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();number.blur()}};
 number.oninput=()=>{
  const p=pens.children[chosen].pen,box=draft[p.index];
  const key=p.bit===2?'rightNumber':'number';
  number.value=number.value.replace(/[^0-9]/g,'').slice(0,6);
  if(number.value)box[key]=number.value;
  else delete box[key];
  canaryPens(draft).forEach((pen,i)=>labelPen(pens.children[i],pen));
  selectPen(chosen,true)
 };
 function showPens(index,bit=1){
  number.hidden=el('NumberLabel').hidden=remote();
  pens.replaceChildren();
  const list=canaryPens(draft);
  list.forEach((p,i)=>{
   const b=document.createElement('button');
   labelPen(b,p);
   b.classList.toggle('hasMale',p.male);
   b.onclick=()=>{if(!saving){selectPen(i);focus(b)}};
   pens.append(b)
  });
  selectPen(list.findIndex(p=>p.index===index&&p.bit===bit));
  focus(pens.children[chosen])
 }
 setup.onclick=()=>{
  // Keep the request during a short HLS buffering pause. The editor
  // waits for a stable, playing picture before accepting any changes.
  if(!panel.open||document.hidden||dock.hidden)return;
  automatic=false;
  if(physical){motorMode(false);detect()}
  scale(1);
  heading('Bure','Søger efter bure… Du kan redigere dem, når de er synlige i oversigten.');
  back=watch;
  focus(button('Tilbage',back,'birdSecondary'));
  waitingForPlan=true;
  if(!saved&&!loading)loadPlan();
  else openWhenReady()
 };
 function openWhenReady(){
  if(!waitingForPlan||loading||!active())return;
  if(!saved||!detector){
   waitingForPlan=false;
   sheet.querySelector('p').textContent=!saved?'Kan ikke hente burplanen. Prøv igen.':'Fuglesøgning er utilgængelig. Åbn Birdcam igen.';
   return
  }
  if(!grid||pending)return;
  const matches=matchPlan(saved.layout,openings);
  draft=matches?matches.map(c=>({...c})):openings.map(({x,y,w,h})=>({x,y,w,h,kind:'single',male:0}));
  apply.textContent=!matches&&saved.layout.length?'Erstat gemt burplan':'Gem';
  monitor.clear();
  pens.replaceChildren();show('plan');showPens(0)
 }
 male.onclick=()=>{
  if(saving)return;
  const p=pens.children[chosen].pen;
  draft[p.index].male^=p.bit;
  showPens(p.index,p.bit)
 };
 join.onclick=()=>{
  const i=pens.children[chosen].pen.index,a=draft[i],b=draft[i+1];
  if(saving||!canaryNeighbors(a,b))return;
  a.kind='double';a.male|=b.male;
  b.kind='right';b.male=0;
  showPens(i)
 };
 divide.onclick=()=>{
  if(saving)return;
  const i=pens.children[chosen].pen.index,box=draft[i];
  if(box.kind==='split'){
   box.kind='single';box.male=Number(!!box.male)
  }else{
   if(box.kind==='double'){draft[i+1].kind='single';box.kind='single'}
   else box.kind='split';
   // A male can use either side of an open cage. Never assume which
   // side he ends up in when the divider goes back.
   box.male=0;
   tell('Markér hannen igen på den rigtige side.')
  }
  showPens(i)
 };
 el('Cancel').onclick=()=>{if(!saving)watch()};
 apply.onclick=async()=>{
  if(saving)return;
  if(pending||!sameLayout(draft,openings))return tell('Vent på et stabilt billede af burene.');
  const id=epoch;
  saving=true;number.readOnly=true;plan.setAttribute('aria-busy','true');
  try{
   const result=await planRequest({revision:saved.revision,layout:draft});
   if(id!==epoch)return;
   saved=result;watch();setLayout(openings);refreshCages();paint();
   tell('Burplan gemt for alle')
  }catch(code){
   if(id!==epoch)return;
   if(code===409){saved=null;watch();tell('Burplanen er ændret. Åbn Bure igen.')}
   else tell('Kunne ikke gemme burplanen. Prøv igen.')
  }finally{if(id===epoch){saving=false;number.readOnly=false;plan.removeAttribute('aria-busy')}}
 };
 function planKey(k){
  if(saving)return true;
  const current=document.activeElement,opts=buttons(bar);
  if(k==='Back')watch();
  else if(k==='OK'){
   if(pens.contains(current))male.click();
   else if(opts.includes(current))current.click()
  }else if(k==='Up'||k==='Down')focus(pens.contains(current)?male:pens.children[chosen]);
  else if(k==='Left'||k==='Right'){
   const delta=k==='Right'?1:-1;
   if(pens.contains(current))pens.children[(chosen+delta+pens.children.length)%pens.children.length].click();
   else focus(opts[(opts.indexOf(current)+delta+opts.length)%opts.length])
  }
  return true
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
 // Close-ups are local. The shared camera accepts presets up to 4×.
 const presetZoom=()=>Math.min(4,zoom);
 const presetLabel=()=>String(presetZoom()).replace('.',',')+'×';
 let back;
 function list(saving){
  const count=Object.keys(state.views).length;
  heading(saving?'Gem position':'Positioner',saving?'Gem retning og '+presetLabel()+' zoom. Udsnittet centreres ved visning.':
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
   'Gemmer retningen og '+presetLabel()+' zoom for hele familien. Navn er valgfrit.');
  back=()=>list(true);
  const input=document.createElement('input');
  input.maxLength=24;input.placeholder='Position '+slot;input.value=v?.name||'';
  input.setAttribute('aria-label','Navn på position');sheet.append(input);
  const submit=button(v?'Erstat position':'Gem',()=>send({action:'save',slot,name:input.value.trim(),zoom:presetZoom(),revision:state.revision},r=>{
   state=r;watch();tell(r.views[slot].name+' er gemt')
  }));
  const cancel=button('Annuller',back,'birdSecondary');
  focus(v?cancel:submit)
 }
 // Keep the action under OK stable while the viewer reads it. Never
 // substitute the first bird in a cage for a singer that disappeared.
 function canShowSinger(){
  return singer&&(!cage||cage===singerCage)&&(!selected||automatic)
 }
 function tvTools(){
  const bird=singer,home=singerCage,current=selected,pen=cage;
  let action,label;
  if(canShowSinger()){
   label='Vis mulig sanger'+(home?' · Bur '+numberOf(home):'');
   action=()=>{
    if(singer!==bird||bird.misses||singerCage!==home||pending)return tell('Kan ikke længere se, hvilken fugl der synger.');
    if(pen)return followInCage();
    automatic=true;
    autoTrack(bird)
   }
  }else if(pen||current&&!automatic){
   label=pen&&current?'Vis bur '+numberOf(pen):tracking?'Stop med at følge':'Følg fugl';
   action=()=>{
    automatic=false;
    if(pen!==cage||current!==selected||(!current&&!members(pen).length))return tell('Fuglen er ude af syne.');
    if(pen)followInCage();else follow.click()
   }
  }else if(!physical&&(grid||current||tracks.length)){
   label='Følg næste mulige sanger';
   action=()=>{automatic=true;scale(1);tell('Venter på en mulig sanger…')}
  }
  primary.hidden=!action;
  primary.textContent=label||'';
  primary.onclick=action?()=>{watch();action()}:null;
  tools(action?primary:plus)
 }
 function ringInView(){
  if(!singer||singer.misses||pending||ring.hidden||screen!=='watch'||!active())return false;
  if(unobstructed()&&(!dock.classList.contains('singerCue')||lastCue?.bird!==singer||performance.now()>=lastCue.until))return false;
  const r=ring.getBoundingClientRect();
  return r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight
 }
 function key(k){
  // The visible ring takes priority over both wake and toolbar shortcuts.
  // Once focused, another OK can still reach the toolbar.
  if(k==='OK'&&remote()&&ringInView()&&!(closeUp&&selected===singer&&tracking)){
   const bird=singer;
   videoOnly(false);
   automatic=false;
   autoTrack(bird,true);
   return true
  }
  if(unobstructed()){videoOnly(false);return true}
  resetOverlayTimer();
  if(k==='Up'&&active()&&canOpenWithUp()){setup.click();return true}
  if(k==='Down'&&active()&&canOpenWithUp()){
   focus(sound);return 'native'
  }
  if(screen==='tools'&&remote()){
   if(k==='Up'){history.click();return true}
   if(k==='Down'){videoOnly(true);return true}
   if(k==='Back'){watch();return true}
  }
  // Android WebView can require a native user gesture for Web Audio.
  // Activating analysis leaves both mute and automatic following intact.
  if(k==='OK'&&remote()&&screen==='watch'&&!song.hidden&&monitor.suspended){
   focus(song);return 'native'
  }
  if(k==='OK'&&remote()&&screen==='watch'&&active()){tvTools();return true}
  if(k==='OK'&&screen==='tools'&&document.activeElement===primary){primary.click();return true}
  automatic=false;
  if(!retry.hidden){
   if(k==='Back')panel.close();
   else if(k==='OK')(document.activeElement===close?close:retry).click();
   else focus(k==='Up'||k==='Right'?close:retry);
   return true
  }
  if(screen==='plan')return planKey(k);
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
  if(screen==='tools'){
   // Preserve the familiar position between Save and Hide on the remote.
   opts.splice(opts.indexOf(views),0,sound);
   opts.splice(opts.indexOf(hide),0,setup,history);
   opts.push(motor)
  }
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
  if(unobstructed()){e.preventDefault();videoOnly(false);return}
  resetOverlayTimer();
  if(e.target.tagName==='INPUT'&&e.key!=='Escape')return;
  if(e.key==='Escape'){e.preventDefault();key('Back');return}
  if(e.key.startsWith('Arrow')){e.preventDefault();key(e.key.slice(5))}
 });
 reset();
 return {reset,start,audioAvailable:yes=>{hasAudio=yes},open:()=>{automatic=true;motorMode(false);readyAt=0}}
}
})();
