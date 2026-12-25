(()=>{
 const el=id=>document.getElementById(id);
 const open=el('smartOpen'),home=document.createElement('div');
 home.id='smartHome';
 home.className='overlay';
 home.hidden=true;
 const icons={
  garden:'<path d="M3 21h18M6 21C6 13 10 8 17 6M8 15C3 8 13 3 21 3c0 11-5 16-13 12Z"/>',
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
  '<div id="houseCards" class="withGarden">'+
  card(secure?'birdOpen':'birdLocked','bird','Fuglekamera','birdPanel',!secure)+
  card(secure?'gardenOpen':'gardenLocked','garden','Havekamera','gardenPanel',!secure)+'</div>'+
  '<div id="houseInfo" hidden></div></section>';
 document.body.append(home);
 const cards=el('houseCards'),info=el('houseInfo'),back=el('houseBack'),close=el('houseClose');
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
  panel.addEventListener('close',()=>overview(garden),{once:true});
  panel.startGarden()
 };
 function overview(focus){
  home.hidden=cards.hidden=false;
  info.hidden=back.hidden=true;
  el('houseTitle').textContent='Hjem';
  focus.focus({preventScroll:true});
  document.dispatchEvent(new Event('familyOverview'))
 }
 function hide(){
  home.hidden=true;
  document.dispatchEvent(new Event('familyOverview'))
 }
 function finish(){
  hide();
  open.focus({preventScroll:true})
 }
 open.onclick=()=>{overview(secure?camera:close);el('houseSheet').scrollTop=0};
 close.onclick=finish;
 home.onclick=e=>{if(e.target===home)finish()};
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||home.hidden||el('birdPanel')?.open)return;
  if(e.key==='Escape'){e.preventDefault();close.click()}
  if(e.key==='Tab'){
   const enabled=[...home.querySelectorAll('button')].filter(b=>b.getClientRects().length);
   const next=enabled.indexOf(document.activeElement)+(e.shiftKey?-1:1);
   e.preventDefault();
   enabled[(next+enabled.length)%enabled.length].focus()
  }
 })
})();
