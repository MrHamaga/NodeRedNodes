// Mounted from sonos.js so commands always use its private, current topology.
function createSpeakerControls(container,row,{read,send,openPanel,title,track,playbackLabel,confirmLevel}){
 const root=document.createElement('div');
 root.className='speakerControls';
 root.innerHTML=`
  <section>
   <strong class="speakerRoom"></strong>
   <div class="speakerLevel">
    <input type="range" min="0" max="100" step="1" data-speaker="volume">
    <output></output>
    <button type="button" data-speaker="mute"></button>
   </div>
  </section>
  <section>
   <strong class="speakerGroup"></strong>
   <p class="speakerTrack"></p>
   <div class="speakerButtons">
    <button type="button" data-speaker="play">Afspil</button>
    <button type="button" data-speaker="pause">Pause</button>
    <button type="button" data-speaker="next">Næste</button>
    <button type="button" data-speaker="stop">Stop</button>
   </div>
  </section>
  <div class="speakerConfirm" data-device-confirm hidden>
   <p role="alert"></p>
   <button type="button" data-speaker="no">Annuller</button>
   <button type="button" data-speaker="yes">Ja</button>
  </div>
  <p class="speakerStatus" role="status"></p>
  <button type="button" data-speaker="open" aria-haspopup="dialog" aria-controls="sonosPanel">Åbn Sonos · Musik og favoritter ›</button>`;
 container.append(root);
 const find=s=>root.querySelector(s),control=k=>find('[data-speaker='+k+']');
 const slider=control('volume'),level=find('output'),mute=control('mute'),open=control('open');
 const status=find('.speakerStatus'),confirm=find('.speakerConfirm');
 const transport=['play','pause','next','stop'];
 let sending=false,disposed=false,question,draft,timer;
 const volume=v=>Number.isInteger(v)&&v>=0&&v<=100;
 const allowed=(group,action)=>group?.[action]===true&&
  (action==='play'?group.state==='paused':action==='stop'?['paused','playing'].includes(group.state):group.state==='playing');
 const roomName=()=>row.originalName&&row.originalName!==row.name?row.name+' ('+row.originalName+')':row.name;
 function reset(){
  clearTimeout(timer);
  draft=question=null;
  confirm.hidden=true
 }
 function valid(cmd){
  const {group,room}=read();
  if(!group||group.key!==cmd.key)return false;
  if(cmd.action==='volume')return volume(room.volume)&&room.volume===cmd.previous&&volume(cmd.value);
  if(cmd.action==='mute')return typeof room.mute==='boolean'&&room.mute===cmd.previous;
  return allowed(group,cmd.action)&&(cmd.action!=='next'||cmd.position===group.position)
 }
 function focus(button){
  if(!root.isConnected||!root.getClientRects().length)return;
  if(button.hidden)button=control(button===control('pause')?'play':'pause');
  (button.disabled?open:button).focus({preventScroll:true})
 }
 function render(){
  if(disposed)return;
  const {room,group}=read();
  const editing=question||draft;
  const changed=editing&&!valid(editing);
  const target=changed&&control(editing.action);
  if(changed){
   reset();
   status.textContent='Sonos er ændret. Kontrollér indstillingerne igen.'
  }
  const locked=sending||!!question;
  root.setAttribute('aria-busy',String(sending));
  find('.speakerRoom').textContent='Lydstyrke · '+roomName();
  slider.setAttribute('aria-label','Lydstyrke · '+roomName());
  slider.disabled=locked||!volume(room?.volume);
  const value=draft?.value??room?.volume;
  slider.value=volume(value)?value:0;
  level.textContent=volume(value)?String(value):'–';
  mute.textContent=room?.mute?'Slå lyd til':'Lydløs';
  mute.setAttribute('aria-pressed',String(!!room?.mute));
  mute.setAttribute('aria-label',mute.textContent+' · '+roomName());
  mute.disabled=locked||typeof room?.mute!=='boolean';
  const scope=group&&title(group);
  find('.speakerGroup').textContent=!group?'Afspilning':(group.rooms.length>1?'Hele gruppen · ':'Afspilning · ')+scope;
  const playing=group&&['paused','playing'].includes(group.state);
  find('.speakerTrack').textContent=group?[playbackLabel(group.state),playing&&track(group)].filter(Boolean).join(' · '):'Ingen kontakt til Sonos';
  for(const action of transport){
   const b=control(action);
   b.disabled=locked||!allowed(group,action);
   b.hidden=action==='pause'?group?.state!=='playing':action==='play'&&group?.state==='playing';
   b.setAttribute('aria-label',b.textContent+(group?' · '+scope:''))
  }
  open.disabled=locked;
  if(changed&&document.activeElement===document.body)focus(target)
 }
 async function apply(cmd){
  if(disposed||sending||document.hidden||!root.getClientRects().length)return;
  reset();
  if(!valid(cmd)){status.textContent='Sonos er ændret. Kontrollér indstillingerne igen.';render();return}
  sending=true;
  status.textContent='Arbejder…';
  render();
  try{status.textContent=await send(cmd)}
  catch(e){status.textContent=e.message}
  finally{
   sending=false;
   render();
   if(!disposed&&document.activeElement===document.body)focus(control(cmd.action))
  }
 }
 function ask(cmd,text){
  reset();
  question=cmd;
  status.textContent='';
  find('.speakerConfirm p').textContent=text;
  confirm.hidden=false;
  render();
  control('no').focus()
 }
 control('no').onclick=()=>{
  const target=control(question.action);
  reset();render();focus(target)
 };
 control('yes').onclick=()=>{if(question)apply(question)};
 function edit(){
  const {group,room}=read();
  if(!room||slider.disabled)return;
  clearTimeout(timer);
  draft={action:'volume',key:group.key,previous:room.volume,value:Number(slider.value)};
  level.textContent=slider.value
 }
 slider.oninput=edit;
 slider.onpointercancel=()=>{reset();render()};
 slider.onchange=event=>{
  if(!draft)edit();
  if(!draft)return;
  const tv=!event.isTrusted&&window.familieTv?.selected===slider;
  function settle(){
   const cmd=draft;
   if(!cmd)return;
   if(cmd.previous===cmd.value){reset();render();return}
   if(confirmLevel(cmd.previous,cmd.value,tv))ask(cmd,'Sæt '+roomName()+' til '+cmd.value+'?');
   else apply(cmd)
  }
  if(tv)timer=setTimeout(settle,500);
  else settle()
 };
 mute.onclick=()=>{
  const {group,room}=read();
  if(room)apply({action:'mute',key:group.key,previous:room.mute,value:!room.mute})
 };
 for(const action of transport)control(action).onclick=()=>{
  const {group}=read();
  if(!allowed(group,action))return;
  const cmd={action,key:group.key};
  if(action==='next')cmd.position=group.position;
  if(action==='stop')ask(cmd,'Stop afspilning i '+title(group)+'?');
  else apply(cmd)
 };
 open.onclick=()=>{reset();render();openPanel(open)};
 document.addEventListener('familySpeakers',render);
 render();
 return {
  update(next){
   if(next.name!==row.name||next.originalName!==row.originalName){
    reset();status.textContent='Navnet er ændret. Kontrollér rummet igen.'
   }
   row=next;render()
  },
  destroy(){disposed=true;reset();document.removeEventListener('familySpeakers',render);root.remove()}
 }
}
