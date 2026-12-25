// Hjem shares the dashboard's sensor and Hue readers. Opening a card never
// changes a device setting. The existing detail views own their controls.
(()=>{
 const el=id=>document.getElementById(id);
 const open=el('smartOpen'),home=document.createElement('div');
 home.id='smartHome';
 home.className='overlay';
 home.hidden=true;
 const icons={
  garden:'<path d="M3 21h18M6 21C6 13 10 8 17 6M8 15C3 8 13 3 21 3c0 11-5 16-13 12Z"/>',
  climate:'<path d="M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0ZM12 8v10m6-12h3m-3 4h2"/><circle cx="12" cy="18" r="1"/>',
  light:'<path d="M9 17c0-4-4-4-4-9a7 7 0 1 1 14 0c0 5-4 5-4 9ZM9 20h6m-4 3h2"/>',
  motion:'<circle cx="13" cy="4" r="2"/><path d="m6 12 2-4 4-1 4 5 3 1M12 8l-2 6 5 3 1 5m-6-8-2 5-5 2"/>',
  devices:'<rect x="2" y="6" width="18" height="12" rx="3"/><path d="M23 10v4M6 10v4m4-4v4m4-4v4"/>',
  bird:'<path d="M2 19c4-4 5-7 8-12a5.4 5.4 0 0 1 10 1l2 2-3 1c-1 6-5 9-11 8H2Zm5 0 7-8m-4 8v3m4-4v4"/><circle cx="16" cy="8" r="1"/>'
 };
 function card(id,kind,title,where,locked=false){
  const tag=locked?'div':'button';
  return '<'+tag+' id="'+id+'" class="houseCard '+kind+'"'+(locked?'':' type="button" aria-controls="'+where+'"')+'>'+
   '<span class="houseLabel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[kind]+'</svg>'+
   title+(locked?'':'<span aria-hidden="true">›</span>')+'</span>'+
   '<strong>Henter…</strong><small></small></'+tag+'>'
 }
 const secure=location.protocol==='https:';
 home.innerHTML='<section id="houseSheet" role="dialog" aria-modal="true" aria-labelledby="houseTitle">'+
  '<div class="houseTop"><button id="houseBack" hidden>‹ Hjem</button><h1 id="houseTitle">Hjem</h1>'+
  '<button class="close" id="houseClose" aria-label="Luk Hjem">×</button></div>'+
  '<div id="houseOverview"><div id="houseQuick" role="group" aria-label="Genveje">'+
  '<button id="houseDining" aria-controls="lights">Lys i spisestuen</button>'+
  '<button id="houseLiving" aria-controls="lights">Lys i stuen</button>'+
  '<button id="houseSound" aria-controls="sonosPanel">Sonos</button></div>'+
  '<div id="houseFavorites" role="group" aria-label="Favoritter" hidden></div>'+
  '<div id="houseCards">'+card('climateOpen','climate','Indeklima','wxView')+card('lightsOpen','light','Lys','lights')+
  card('motionOpen','motion','Bevægelse','houseInfo')+card('devicesOpen','devices','Enheder','houseInfo')+
  card(secure?'birdOpen':'birdLocked','bird','Fuglekamera','birdPanel',!secure)+
  card(secure?'gardenOpen':'gardenLocked','garden','Havekamera','gardenPanel',!secure)+'</div></div>'+
  '<div id="houseInfo" hidden><div id="motionInfo"></div><div id="directory" hidden></div></div></section>';
 document.body.append(home);
 const cards=el('houseOverview'),info=el('houseInfo'),back=el('houseBack'),close=el('houseClose');
 const camera=home.querySelector('.bird');
 const garden=home.querySelector('.garden');
 const set=(card,main,sub)=>{
  card.querySelector('strong').textContent=main;
  card.querySelector('small').textContent=sub
 };
 set(camera,secure?'Henter billede…':'Kræver HTTPS',secure?'Åbn i fuld skærm':'Brug TV eller telefon');
 set(garden,secure?'Direkte':'Kræver HTTPS',secure?'Åbn i fuld skærm':'Brug en sikker forbindelse');
 if(secure)garden.onclick=()=>{
  const panel=el('gardenPanel');
  hide();
  panel.addEventListener('close',()=>resume(garden),{once:true});
  panel.startGarden()
 };
 let current=null,detail='',seenSensors=false;
 const names={climate:'Indeklima',motion:'Bevægelse',smoke:'Røgalarm',button:'Miniknap'};
 const devices=Object.keys(names);
 const battery=d=>Number.isFinite(d?.battery)?d.battery+' %':'–';
 const low=d=>d?.online&&Number.isFinite(d.battery)&&d.battery<=20;
 const detected=d=>!d?.online?'Ingen kontakt':d.occupied===true?'Bevægelse registreret':d.occupied===false?'Ingen bevægelse':'Ukendt';
 const reading=(n,u)=>Number.isFinite(n)?dec(n)+u:'–';
 const motionInfo=el('motionInfo'),directory=el('directory');
 const actions={
  climate:{title:'Indeklima',open:b=>visit(b,()=>el('climateOpen').click())},
  sonos:{title:'Åbn Sonos',open:b=>visit(b,()=>{
   el('radioOpen').click();
   if(!el('sonosPanel').hidden)enter(b,el('sonosPanel'))
  })},
  garden:{title:'Vis kamera',open:b=>visit(b,()=>garden.click())},
  bird:{title:'Vis kamera',open:b=>visit(b,()=>{
   hide();
   el('birdPanel').addEventListener('close',()=>resume(b),{once:true});
   camera.click()
  })},
  dining:{title:'Lys i Spisestue',open:b=>roomLights(b,'dining')},
  living:{title:'Lys i Stue',open:b=>roomLights(b,'living')}
 };
 const inventory=deviceDirectory(directory,actions,el('houseFavorites'),button=>showDetail('devices',button),overview);
 el('houseDining').onclick=e=>actions.dining.open(e.currentTarget);
 el('houseLiving').onclick=e=>actions.living.open(e.currentTarget);
 el('houseSound').onclick=e=>actions.sonos.open(e.currentTarget);
 let origin;
 function visit(button,fn){origin=detail==='devices'?button:null;fn()}
 function roomLights(button,room){
  visit(button,()=>{
   enter(button,el('lights'));
   el('lightsOpen').openRoom(room)
  })
 }
 function resume(card){
  if(!origin)return overview(card);
  const target=origin;
  origin=null;
  home.hidden=false;
  inventory.start(false);
  inventory.restoreFocus(target);
  document.dispatchEvent(new Event('familyOverview'))
 }
 function showMotion(){
  const {data,motionRoom}=current||{};
  const d=data?.connected?data.motion:null;
  const row=document.createElement('div'),note=document.createElement('small');
  const name=document.createElement('strong'),state=document.createElement('span'),power=document.createElement('small');
  name.textContent=motionRoom||names.motion;
  state.textContent=detected(d);
  power.textContent=(low(d)?'Lavt batteri · ':'Batteri ')+battery(d);
  row.append(name,state,power);
  note.textContent='Aqara P1 · Kun aktuel bevægelse';
  motionInfo.replaceChildren(row,note)
 }
 function sensors(snapshot){
  current=snapshot;
  inventory.update(snapshot);
  const {data,room,room2,motionRoom}=snapshot;
  if(room2&&!devices.includes('climate2'))devices.splice(1,0,'climate2');
  const warnings=(snapshot.sensors||[]).filter(s=>s.alert).map(s=>s.name+' · '+s.alert);
  const label=k=>k==='climate2'?room2:k==='climate'?room:names[k];
  const live=data?.connected?data:null,c=live?.climate;
  if(typeof data?.connected==='boolean')seenSensors=true;
  const alerts=live?devices.filter(k=>low(live[k])||live[k]?.online===false):[];
  const notice=seenSensors&&!live?'Aqara · ingen kontakt':
   warnings.concat(alerts.map(k=>label(k)+(low(live[k])?' · lavt batteri':' · ingen kontakt'))).join(', ');
  open.classList.toggle('houseAlert',!!notice);
  open.title=notice?'Hjem · '+notice:'Hjem';
  open.setAttribute('aria-label',open.title);
  if(home.hidden)return;
  const radiators=data?.tado?.radiators||[];
  const heating=radiators.filter(r=>r.heating===true).length;
  const heat=radiators.length&&radiators.every(r=>typeof r.heating==='boolean')?' · '+heating+' af '+radiators.length+' varmer':'';
  const card=el('climateOpen');
  card.classList.toggle('outside',!!warnings.length);
  const main=c?.online?reading(c.temperature,'°')+' · '+reading(c.humidity,' %'):'Ingen kontakt';
  set(card,warnings.length?'⚠ Indeklima':main,warnings.length?warnings.join(' · '):room+heat);
  const motion=el('motionOpen');
  motion.classList.toggle('occupied',live?.motion?.occupied===true);
  set(motion,detected(live?.motion),motionRoom||'Aqara P1');
  set(el('devicesOpen'),'Alle enheder',!live?'Aqara · Ingen kontakt':alerts.length?
   'Aqara · '+alerts.length+' kræver opmærksomhed':'Hubs, kameraer, lys og mere');
  if(detail==='motion')showMotion()
 }
 document.addEventListener('familySensors',event=>sensors(event.detail));
 document.addEventListener('familyLights',event=>{
  const rooms=event.detail?.rooms;
  el('lightsOpen').classList.remove('lit');
  if(rooms?.length!==2){set(el('lightsOpen'),'Ingen kontakt','Hue · Prøver igen');return}
  const sum=key=>rooms.reduce((n,r)=>n+r[key],0);
  const lit=sum('lit'),online=sum('online');
  set(el('lightsOpen'),!online?'Ingen kontakt':lit?lit+' tændt':'Slukket',
   ['Spisestue','Stue'].map((name,i)=>name+' · '+(rooms[i].online?rooms[i].lit:'–')).join('   '));
  el('lightsOpen').classList.toggle('lit',lit>0)
 });
 function overview(focus){
  inventory.stop(true);
  origin=null;
  directory.hidden=true;
  el('houseSheet').classList.remove('browsing');
  home.hidden=cards.hidden=false;
  info.hidden=back.hidden=true;
  detail='';
  el('houseTitle').textContent='Hjem';
  if(current)sensors(current);
  inventory.overview();
  if(focus.disabled||!focus.getClientRects().length)focus=el('devicesOpen');
  focus.focus({preventScroll:true});
  focus.scrollIntoView({block:'nearest',inline:'nearest'});
  document.dispatchEvent(new Event('familyOverview'))
 }
 function hide(){
  inventory.stop(!origin);
  home.hidden=true;
  document.dispatchEvent(new Event('familyOverview'))
 }
 function finish(){
  hide();
  open.focus({preventScroll:true})
 }
 function showDetail(which,shortcut){
  detail=which;
  cards.hidden=true;
  info.hidden=back.hidden=false;
  el('houseTitle').textContent=which==='motion'?'Bevægelse':'Enheder';
  directory.hidden=which!=='devices';
  motionInfo.hidden=which!=='motion';
  el('houseSheet').classList.toggle('browsing',which==='devices');
  el('houseSheet').scrollTop=0;
  if(which==='motion'){inventory.stop();showMotion()}
  else inventory.start(true,shortcut);
  if(!shortcut)back.focus({preventScroll:true});
  document.dispatchEvent(new Event('familyOverview'))
 }
 open.onclick=()=>{overview(el('climateOpen'));el('houseSheet').scrollTop=0};
 close.onclick=finish;
 back.onclick=()=>{
  if(detail==='devices'&&inventory.back())return;
  overview(el(detail+'Open'))
 };
 home.onclick=e=>{if(e.target===home)finish()};
 el('motionOpen').onclick=()=>showDetail('motion');
 el('devicesOpen').onclick=()=>showDetail('devices');
 // Only return to Hjem when the detail view was opened from this menu.
 function enter(card,panel,restore){
  hide();
  const observer=new MutationObserver(()=>{
   if(!panel.hidden)return;
   observer.disconnect();
   restore?.();
   resume(card)
  });
  observer.observe(panel,{attributes:true,attributeFilter:['hidden']})
 }
 el('lightsOpen').addEventListener('click',()=>enter(el('lightsOpen'),el('lights')));
 el('climateOpen').onclick=()=>{
  const view=el('wxView'),title=el('wxTitle'),previous=title.textContent;
  enter(el('climateOpen'),view,()=>{
   view.classList.remove('houseClimate');
   title.textContent=previous;
   el('wxClose').setAttribute('aria-label','Luk vejret')
  });
  view.classList.add('houseClimate');
  title.textContent='Temperatur og fugt';
  el('wxClose').setAttribute('aria-label',origin?'Tilbage til Enheder':'Tilbage til Hjem');
  el('weather').click();
  el('wxClose').focus({preventScroll:true})
 };
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||home.hidden||el('birdPanel')?.open)return;
  const confirm=[...home.querySelectorAll('[data-device-confirm]')].find(b=>b.getClientRects().length);
  const scope=confirm?.getClientRects().length?confirm:home;
  if(e.key==='Escape'){
   e.preventDefault();
   if(scope===confirm)confirm.querySelector('button')?.click();
   else (detail?back:close).click()
  }
  if(e.key==='Tab'){
   const enabled=[...scope.querySelectorAll('button,input,select,textarea,summary,[tabindex="0"]')].filter(b=>!b.disabled&&b.getClientRects().length);
   if(!enabled.length)return;
   const next=enabled.indexOf(document.activeElement)+(e.shiftKey?-1:1);
   e.preventDefault();
   enabled[(next+enabled.length)%enabled.length].focus()
  }
 })
})();
