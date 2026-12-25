// Devices supply data only. Shortcuts and commands are chosen by the dashboard.
function deviceDirectory(root,actions,favoriteBar,openFavorite,returnHome){
 const titles={all:'Alle',hub:'Hubs',camera:'Kameraer',sensor:'Sensorer',heat:'Varme',light:'Lys',switch:'Kontakter',sound:'Sonos',screen:'Skærme'};
 const filters={...titles,favorites:'Favoritter',rooms:'Rum',battery:'Batterier'};
 const labels=new Map(__TADOROOMS__);
 const speakers=['__ROOM0__','__ROOM1__','__ROOM2__','__ROOM3__','__ROOM4__','__ROOM5__','__ROOM6__'];
 const secure=location.protocol==='https:';
 const state=online=>online===true?'Tilsluttet':online===false?'Ingen kontakt':'Ukendt status';
 const temp=v=>Number.isFinite(v)?dec(v)+'°':'–';
 const favoriteKey='familie.deviceFavorites.v1';
 let favorites=new Set();
 try{
  const saved=JSON.parse(localStorage.getItem(favoriteKey));
  if(Array.isArray(saved))favorites=new Set(saved.filter(id=>typeof id==='string'))
 }catch{}
 let selected='all',roomFilter,snapshot,groups,hue=[],bridge,active=false,timer,request,expiry;
 let byId=new Map(),detailId,controls,onHome=false,homeButton;
 function sensorStatus(d){
  if(!d?.online)return 'Ingen kontakt';
  return temp(d.temperature)+' · '+(Number.isFinite(d.humidity)?dec(d.humidity)+' %':'–')
 }
 function motionStatus(d){
  return !d?.online?'Ingen kontakt':d.occupied===true?'Bevægelse registreret':d.occupied===false?'Ingen bevægelse':'Ukendt'
 }
 function collect(){
  const rows=[];
  function add(id,group,name,type,status,raw={},room='',action,kind=id){
   const battery=raw?.battery;
   rows.push({id,group,name,type,status,kind,raw:raw||{},room:room||'',action,
    battery:Number.isFinite(battery)&&battery>=0&&battery<=100?battery:null})
  }
  const {data,room,room2,motionRoom}=snapshot||{};
  const live=data?.connected?data:null;
  const radiators=data?.tado?.radiators;
  add('aqaraBridge','hub','Aqara M100','Aqara Home',state(data?.connected));
  add('hueBridge','hub','Hue Bridge','Philips Hue',state(bridge),hue.find(d=>d.kind==='bridge'));
  add('tadoBridge','hub','tado° Bridge','Varme',radiators?.length?'Modtager data':'Ingen data');
  add('server','hub','Raspberry Pi','Node-RED','Dashboardserver');
  add('garden','camera','Havekamera','Aqara G100',secure?'På forespørgsel':'Kræver HTTPS',{},'Have',secure?'garden':null);
  add('bird','camera','Fuglekamera','Fuglerum',secure?'På forespørgsel':'Kræver HTTPS',{},'Fuglerum',secure?'bird':null);
  for(const [key,name] of [['climate',room],['climate2',room2]]){
   if(!name&&key==='climate2')continue;
   const d=live?.[key];
   add(key,'sensor',name||'Indeklima','Aqara T1 · Temperatur og fugt',sensorStatus(d),d,name,'climate')
  }
  add('motion','sensor',motionRoom||'Bevægelse','Aqara P1 · Bevægelse',motionStatus(live?.motion),live?.motion,motionRoom);
  add('smoke','sensor','Røgalarm','Aqara · Kun forbindelse og batteri',state(!!live?.smoke?.online),live?.smoke);
  add('button','switch','Miniknap','Aqara T1',state(!!live?.button?.online),live?.button);
  for(const d of live?.extra||[]){
   const type={climate:'Temperatur og fugt',motion:'Bevægelse',switch:'Kontakt',smoke:'Kun forbindelse og batteri'};
   const status=d.kind==='climate'?sensorStatus(d):d.kind==='motion'?motionStatus(d):state(d.online);
   add('m100:'+d.key,d.kind==='switch'?'switch':'sensor',d.name,'Aqara · '+(type[d.kind]||'Enhed'),status,d,d.room,null,'extra')
  }
  const heat=new Map((radiators||[]).map(r=>[r.label,r]));
  for(const id of new Set([...labels.keys(),...heat.keys()])){
   const r=heat.get(id);
   const reading=r&&[Number.isFinite(r.temperature)&&temp(r.temperature),Number.isFinite(r.target)&&'Mål '+temp(r.target),
    r.off?'Slukket':r.heating===true?'Varmer':r.heating===false?'Hviler':''].filter(Boolean).join(' · ');
   add('heat:'+id,'heat',labels.get(id)||'Radiator …'+id,'tado°',reading||'Ingen data',r,labels.get(id),'climate','heat')
  }
  const kinds={light:['light','Lampe','light'],motion:['sensor','Bevægelse','hueMotion'],
   switch:['switch','Lysdæmper','switch'],plug:['switch','Stikkontakt','plug']};
  for(const d of hue){
   if(d.kind==='bridge')continue;
   const [group,type,kind]=Object.hasOwn(kinds,d.kind)?kinds[d.kind]:['switch','Enhed','unknown'];
   const status=bridge!==true?'Ukendt status':d.online===false?'Ingen kontakt':typeof d.on==='boolean'?(d.on?'Tændt':'Slukket'):state(d.online);
   const raw=bridge===true?d:{...d,online:false,writable:false,unavailable:true,on:undefined,battery:undefined,lux:undefined,temperature:undefined};
   const id='hue:'+(d.key||[d.kind,d.name,d.room].join(':'));
   add(id,group,d.name,'Hue · '+type,status,raw,d.room,
    group==='light'&&['dining','living'].includes(d.control)?d.control:null,kind)
  }
  const rooms=new Map((groups||[]).flatMap(g=>g.rooms.map(r=>[r.name,{...r,state:g.state}])));
  for(const name of new Set([...speakers,...rooms.keys()])){
   const r=rooms.get(name);
   const playback={playing:'Spiller',paused:'Pause',stopped:'Stoppet',no_media:'Klar',transitioning:'Starter'};
   add('sonos:'+name,'sound',name,'Sonos',!r?(groups?'Ikke fundet':'Ingen data'):[playback[r.state]||'Ukendt',
    r.mute?'Lydløs':Number.isInteger(r.volume)&&'Lyd '+r.volume].filter(Boolean).join(' · '),r,name,null,'sonos')
  }
  add('tv','screen','Stue','Sony BRAVIA','TV',{},'Stue');
  add('nest','screen','Nest Hub','Google','Familieskærm');
  for(const row of discovery?.manual?.()||[]){
   if(Object.hasOwn(titles,row.group)&&row.group!=='all')rows.push({...row,action:null})
  }
  discovery?.observe(rows,bridge===true);
  for(const row of rows)discovery?.decorate(row);
  return rows
 }
 function element(parent,tag,text,cls){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text)node.textContent=text;
  parent.append(node);
  return node
 }
 function button(parent,title,cls='deviceAction'){
  const b=element(parent,'button',title,cls);
  b.type='button';
  return b
 }
 function open(key,b){
  if(Object.hasOwn(actions,key)&&(!['garden','bird'].includes(key)||secure))actions[key].open(b)
 }
 function actionButton(parent,key){
  const b=button(parent,actions[key].title+' ›');
  b.dataset.deviceAction=key;
  b.onclick=()=>open(key,b);
  return b
 }
 const nav=element(root,'div',null,'deviceNav');
 nav.setAttribute('role','group');
 nav.setAttribute('aria-label','Vis enheder');
 const list=element(root,'div');
 list.id='deviceList';
 list.tabIndex=0;
 list.setAttribute('role','region');
 list.setAttribute('aria-label','Enhedsliste');
 const notice=element(list,'p',null,'deviceNotice');
 notice.setAttribute('role','status');
 const discover=element(list,'div');
 discover.id='deviceDiscovery';
 const roomBar=element(list,'div',null,'deviceRooms');
 const sections=element(list,'div',null,'deviceSections');
 const views=new Map();
 for(const [key,title] of Object.entries(filters)){
  const filter=button(nav,title,'');
  filter.dataset.category=key;
  filter.setAttribute('aria-controls',list.id);
  const count=element(filter,'span');
  views.set(key,{filter,count});
  filter.onclick=()=>{selected=key;render();list.scrollTop=0}
 }
 const detail=element(root,'section');
 detail.id='deviceDetail';
 detail.setAttribute('aria-labelledby','deviceName');
 detail.hidden=roomBar.hidden=true;
 const summary=element(detail,'div',null,'deviceSummary');
 const identity=element(summary,'div');
 const name=element(identity,'h2');
 name.id='deviceName';
 const type=element(identity,'small');
 const favorite=button(summary);
 favorite.id='deviceFavorite';
 const status=element(summary,'div',null,'deviceState');
 status.id='deviceStatus';
 const saveNotice=element(detail,'p',null,'deviceNotice');
 saveNotice.setAttribute('role','status');
 const panel=element(detail,'div');
 panel.id='deviceControls';
 const shortcuts=element(detail,'div',null,'deviceShortcuts');
 const back=document.getElementById('houseBack'),title=document.getElementById('houseTitle');
 const discovery=typeof createDeviceDiscovery==='function'?createDeviceDiscovery(discover,render,refresh,showDevice,()=>snapshot):null;
 const ctx={refresh,snapshot:()=>snapshot,open,discovery,showDevice};
 function markFavorite(){
  const saved=favorites.has(detailId);
  favorite.setAttribute('aria-pressed',String(saved));
  favorite.textContent=saved?'★ Fjern favorit':'☆ Gør til favorit'
 }
 favorite.onclick=()=>{
  if(favorites.has(detailId))favorites.delete(detailId);
  else favorites.add(detailId);
  try{
   localStorage.setItem(favoriteKey,JSON.stringify([...favorites]));
   saveNotice.textContent=''
  }catch{saveNotice.textContent='Favoritter gemmes kun, så længe siden er åben.'}
  markFavorite()
 };
 function describe(row){
  return row.type+(!row.room||row.room===row.name||row.room===row.type?'':' · '+row.room)
 }
 // Keep the actual button under the TV cursor while status and room names change.
 function renderFavorites(){
  const existing=new Map([...favoriteBar.children].map(b=>[b.dataset.favoriteDevice,b]));
  for(const id of favorites){
   const row=byId.get(id);
   let b=existing.get(id);
   if(!b){
    b=button(favoriteBar,'','houseFavorite');
    b.dataset.favoriteDevice=id;
    b.setAttribute('aria-controls',detail.id);
    element(b,'strong');
    element(b,'small');
    b.onclick=()=>openFavorite(b)
   }
   existing.delete(id);
   b.disabled=!row;
   const label=row?.name||'Favorit';
   const state=row?row.status:bridge===undefined&&id.startsWith('hue:')?'Henter…':'Ikke fundet';
   if(b.firstChild.textContent!==label)b.firstChild.textContent=label;
   if(b.lastChild.textContent!==state)b.lastChild.textContent=state;
   b.title=row?label+' · '+describe(row)+' · '+state:state
  }
  for(const b of existing.values())b.remove();
  favoriteBar.hidden=!favorites.size
 }
 function reading(node,row){
  const {status,battery}=row;
  node.textContent=status;
  node.classList.toggle('deviceWarning',status==='Ingen kontakt'||status==='Ikke fundet');
  if(Number.isFinite(battery))element(node,'small',(battery<=20?'Lavt batteri · ':'Batteri ')+battery+' %',battery<=20?'deviceWarning':'')
 }
 function destroyControls(){
  controls?.destroy?.();
  controls=null;
  panel.replaceChildren();
  shortcuts.replaceChildren()
 }
 function paintDetail(row){
  name.textContent=row.name;
  type.textContent=describe(row);
  reading(status,row);
  markFavorite();
  if(shortcuts.firstChild?.dataset.deviceAction!==(row.action||undefined)){
   shortcuts.replaceChildren();
   if(row.action)actionButton(shortcuts,row.action)
  }
 }
 function showDevice(id){
  const row=byId.get(id);
  if(!row)return false;
  destroyControls();
  detailId=id;
  nav.hidden=list.hidden=true;
  detail.hidden=false;
  title.textContent='Enhed';
  back.textContent=homeButton?'‹ Hjem':'‹ Enheder';
  saveNotice.textContent='';
  paintDetail(row);
  detail.scrollTop=0;
  favorite.focus({preventScroll:true});
  if(typeof mountDeviceControls==='function')controls=mountDeviceControls(panel,row,ctx);
  return true
 }
 function closeDetail(restore=true){
  if(!detailId)return false;
  const id=detailId,shortcut=homeButton;
  homeButton=null;
  detailId=null;
  destroyControls();
  nav.hidden=list.hidden=false;
  detail.hidden=true;
  title.textContent='Enheder';
  back.textContent='‹ Hjem';
  if(restore){
   if(shortcut){returnHome(shortcut);return true}
   render();
   const target=[...sections.querySelectorAll('[data-detail]')].find(b=>b.dataset.detail===id);
   if(target){
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'nearest'})
   }else views.get(selected).filter.focus()
  }
  return true
 }
 function draw(body,rows){
  const fragment=document.createDocumentFragment();
  for(const row of rows){
   const line=element(fragment,'div',null,'deviceRow');
   const b=button(line,'','deviceInspect');
   b.dataset.detail=row.id;
   b.setAttribute('aria-controls',detail.id);
   b.onclick=()=>showDevice(row.id);
   const identity=element(b,'span');
   element(identity,'strong',row.name);
   if(row.isNew)element(identity,'span','Ny','deviceBadge');
   if(favorites.has(row.id))element(identity,'span','★','deviceStar').setAttribute('aria-label','Favorit');
   element(identity,'small',describe(row));
   reading(element(b,'span',null,'deviceState'),row);
   element(b,'span','›','deviceChevron').setAttribute('aria-hidden','true');
   if(row.action&&row.group!=='sensor'&&row.group!=='heat')
    actionButton(line,row.action).setAttribute('aria-label',actions[row.action].title+' · '+row.name)
  }
  body.replaceChildren(fragment)
 }
 function restoreFocus(old){
  if(old.isConnected&&old.getClientRects().length){old.focus({preventScroll:true});return}
  // A refresh while a linked panel was open can have replaced its launch button.
  const id=old.closest('.deviceRow')?.querySelector('[data-detail]')?.dataset.detail;
  const section=old.closest('[data-devices]')?.dataset.devices;
  const row=[...sections.querySelectorAll('[data-detail]')].find(b=>b.dataset.detail===id);
  const target=id?row?.closest('.deviceRow'):[...sections.children].find(e=>e.dataset.devices===section);
  const shortcut=target&&[...target.querySelectorAll('[data-device-action]')].find(b=>b.dataset.deviceAction===old.dataset.deviceAction);
  const next=detailId?favorite:shortcut||row||list;
  next.focus({preventScroll:true});
  next.scrollIntoView({block:'nearest'})
 }
 let previous,previousRooms;
 function render(){
  if(!active)return;
  const rows=collect();
  byId=new Map(rows.map(row=>[row.id,row]));
  if(onHome){renderFavorites();return}
  if(detailId){
   const row=byId.get(detailId);
   if(!row){closeDetail();return}
   paintDetail(row);
   controls?.update?.(row);
   return
  }
  const message=bridge===undefined?'Henter Hue-enheder…':bridge===false?'Ingen kontakt til Hue. Listen kan være ufuldstændig.':'';
  notice.hidden=!message;
  if(notice.textContent!==message)notice.textContent=message;
  const rooms=[...new Set(rows.map(r=>r.room||''))].sort((a,b)=>a&&b?a.localeCompare(b,'da'):a?-1:1);
  if(!rooms.includes(roomFilter))roomFilter=rooms[0];
  const grouped={all:rows,rooms:rows.filter(r=>(r.room||'')===roomFilter),favorites:rows.filter(r=>favorites.has(r.id)),
   battery:rows.filter(r=>Number.isFinite(r.battery)).sort((a,b)=>a.battery-b.battery||a.name.localeCompare(b.name,'da'))};
  for(const key of Object.keys(titles))if(key!=='all')grouped[key]=rows.filter(r=>r.group===key);
  for(const [key,{filter,count}] of views){
   filter.setAttribute('aria-pressed',String(key===selected));
   const value=String(key==='rooms'?rooms.length:grouped[key].length);
   if(count.textContent!==value)count.textContent=value
  }
  roomBar.hidden=selected!=='rooms';
  if(!roomBar.hidden){
   const next=JSON.stringify(rooms);
   if(previousRooms!==next){
    previousRooms=next;
    const focused=roomBar.contains(document.activeElement);
    roomBar.replaceChildren();
    for(const room of rooms){
     const b=button(roomBar,room||'Uden rum');
     b.dataset.deviceRoom=room;
     b.onclick=()=>{roomFilter=room;render()};
     if(focused&&room===roomFilter)b.focus()
    }
   }
   for(const b of roomBar.children)b.setAttribute('aria-pressed',String(b.dataset.deviceRoom===roomFilter))
  }
  // Rebuild only for visible changes. Keep focus by device ID through reordering.
  const next=JSON.stringify([selected,roomFilter,grouped[selected].map(r=>[r.id,r.name,describe(r),r.status,r.battery,r.action,r.isNew,favorites.has(r.id)])]);
  if(previous===next)return;
  previous=next;
  const old=document.activeElement,focused=sections.contains(old);
  const top=list.scrollTop;
  sections.replaceChildren();
  const keys=selected==='all'?Object.keys(titles).slice(1):[selected];
  for(const key of keys){
   const section=element(sections,'section');
   section.dataset.devices=key;
   const head=element(section,'div',null,'deviceHeading');
   element(head,'h2',key==='rooms'?roomFilter||'Uden rum':filters[key]);
   if(key==='heat'||key==='sensor')actionButton(head,'climate');
   if(key==='sound')actionButton(head,'sonos');
   const body=element(section,'div',null,'deviceRows');
   draw(body,grouped[key]);
   if(!grouped[key].length&&key==='favorites')
    element(body,'p','Åbn en enhed og vælg ”Gør til favorit” for at gemme den på denne skærm.','deviceHint');
   if(!grouped[key].length&&key==='battery')
    element(body,'p','Ingen batteriniveauer er tilgængelige.','deviceHint')
  }
  list.scrollTop=top;
  if(focused)restoreFocus(old)
 }
 async function refresh(){
  clearTimeout(timer);
  request?.abort();
  if(!active||document.hidden||onHome&&![...favorites].some(id=>id==='hueBridge'||id.startsWith('hue:')))return;
  const controller=request=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),11000);
  try{
   const response=await fetch('/familie/lys?devices=1',{headers:{'X-Familie':'1'},cache:'no-store',signal:controller.signal});
   const data=response.ok&&await response.json();
   if(request!==controller)return;
   if(!data.ok||!Array.isArray(data.devices))throw Error();
   hue=data.devices.map(d=>({...d,timers:data.timers?.[d.key]||{}}));
   bridge=true
  }catch{if(request===controller)bridge=false}
  finally{clearTimeout(timeout)}
  if(request!==controller||!active)return;
  render();
  timer=setTimeout(refresh,15000)
 }
 document.addEventListener('familySpeakers',event=>{groups=event.detail;render()});
 document.addEventListener('visibilitychange',refresh);
 return {
  update(value){
   snapshot=value;
   clearTimeout(expiry);
   if(value.data?.tado?.validFor>0)expiry=setTimeout(()=>{
    snapshot={...value,data:{...value.data,tado:null}};
    render()
   },value.data.tado.validFor);
   render()
  },
  overview(){
   onHome=true;
   active=favorites.size>0;
   if(!active){renderFavorites();return}
   bridge=undefined;
   render();
   refresh()
  },
  start(reset,shortcut){
   onHome=false;
   if(reset){closeDetail(false);selected='all';roomFilter=undefined;list.scrollTop=nav.scrollTop=0}
   active=true;
   if(reset)bridge=undefined;
   if(shortcut){
    homeButton=shortcut;
    showDevice(shortcut.dataset.favoriteDevice)
   }
   render();refresh();
   document.dispatchEvent(new Event('familyDevices'))
  },
  back:closeDetail,restoreFocus,
  stop(reset=false){if(reset)closeDetail(false);active=false;clearTimeout(timer);request?.abort();request=null}
 }
}
