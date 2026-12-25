(()=>{
 const el=id=>document.getElementById(id),panel=el('lights'),open=el('lightsOpen');
 const rooms=[...panel.querySelectorAll('[data-room]')],actions=[...panel.querySelectorAll('[data-light]')];
 const colours=el('lightColours');
 const scenes=[...panel.querySelectorAll('.lightScenes button')],message=el('lightMessage');
 const defaultRoom=rooms.findIndex(b=>b.dataset.room==='both');
 let selected=defaultRoom,state,writing=false,readId=0,timer;
 function render(){
  rooms.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
  const list=!state?[]:selected===2?state.rooms:[state.rooms[selected]];
  const online=list.reduce((n,r)=>n+r.online,0);
  const lit=list.reduce((n,r)=>n+r.lit,0);
  const level=lit?Math.round(list.reduce((n,r)=>n+r.level*r.lit,0)/lit):0;
  el('lightLevel').textContent=!state||!online?'—':lit?level+' %':'Slukket';
  el('lightBar').style.width=level+'%';
  el('lightCount').textContent=list.map((r,i)=>(selected===2?rooms[i].textContent+' · ':'')+
    r.online+' af '+r.total+' i kontakt'+(r.online?' · '+r.lit+' tændt':'')).join('\n');
  el('lightSwitch').textContent=state&&!state.connected?'Ingen kontakt til Hue-kontakten':'';
  el('lightNow').textContent=state?scenes[state.slot].querySelector('strong').textContent:'';
  scenes.forEach((b,i)=>b.classList.toggle('scheduled',i===state?.slot));
  for(const b of actions)b.disabled=!online||(!lit&&['up','down'].includes(b.dataset.light));
  const colourKey=selected===2?'bothColour':'colour';
  colours.hidden=selected===1||!state||!Object.hasOwn(state,colourKey);
  for(const b of colours.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.light===state?.[colourKey]));
  panel.setAttribute('aria-busy',String(writing));
 }
 async function request(body){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),11000);
  try{
   const res=await fetch('/familie/lys',{method:body?'POST':'GET',signal:controller.signal,
    headers:{'X-Familie':'1','Content-Type':'application/json'},body:JSON.stringify(body)});
   if(!res.ok)throw Error();
   const data=await res.json();
   if(!data.ok)throw Error();
   return data
  }finally{clearTimeout(timeout)}
 }
 async function refresh(note=''){
  const overview=panel.hidden&&open.getClientRects().length;
  if((panel.hidden&&!overview)||writing||document.hidden)return;
  const id=++readId;
  clearTimeout(timer);
  try{
   const data=await request();
   if(id!==readId)return;
   state=data;
   message.textContent=note
  }catch{
   if(id!==readId)return;
   state=null;
   message.textContent='Kan ikke hente lysstatus. Prøver igen…'
  }
  if(overview)document.dispatchEvent(new CustomEvent('familyLights',{detail:state}));
  else render();
  timer=setTimeout(()=>refresh(),12000)
 }
 async function send(action){
  if(writing)return;
  writing=true;
  ++readId;
  clearTimeout(timer);
  const target=selected;
  render();
  message.textContent='Sender…';
  let note='';
  try{
   const {accepted,partial}=await request({room:rooms[target].dataset.room,action});
   const failed=accepted.flatMap((ok,i)=>ok?[]:[rooms[target===2?i:target].textContent]);
   if(partial)note='Kun nogle af lamperne fik farven. Prøv igen.';
   else if(failed.length)note='Intet svar for '+failed.join(' og ');
   message.textContent=note||'Henter lysstatus…';
   await new Promise(resolve=>setTimeout(resolve,450))
  }catch{note='Ændringen kunne ikke bekræftes.'}
  writing=false;
  render();
  refresh(note)
 }
 rooms.forEach((b,i)=>b.onclick=()=>{if(!writing){selected=i;render()}});
 for(const b of actions)b.onclick=()=>send(b.dataset.light);
 open.onclick=()=>open.openRoom('both');
 open.openRoom=room=>{
  const index=rooms.findIndex(b=>b.dataset.room===room);
  if(index<0)return;
  selected=index;
  state=null;
  panel.hidden=false;
  el('lightBox').scrollTop=0;
  document.body.style.overflow='hidden';
  if(!writing)message.textContent='Henter lysstatus…';
  render();
  el('lightsClose').focus({preventScroll:true});
  refresh()
 };
 el('lightsClose').onclick=()=>{
  ++readId;
  clearTimeout(timer);
  panel.hidden=true;
  document.body.style.overflow='';
  open.focus({preventScroll:true})
 };
 panel.onclick=e=>{if(e.target===panel)el('lightsClose').click()};
 document.addEventListener('keydown',e=>{
  if(panel.hidden)return;
  if(e.key==='Escape')el('lightsClose').click();
  if(e.key==='Tab'){
   const buttons=[...panel.querySelectorAll('button:enabled')],first=buttons[0],last=buttons.at(-1);
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
   if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  }
 });
 document.addEventListener('familyOverview',()=>{
  ++readId;
  clearTimeout(timer);
  if(open.getClientRects().length)refresh()
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
})();
