// Installed after the Android remote. Only TV sessions get a profile or request football.
function tvProfiles(remote){
 const tab=by('daytab'),bird=by('birdPanel'),storage='familie.tvProfile';
 const options=['family','football','birds'],names=['Familie',chefs[people[0]],chefs[people[1]]];
 let active=0,choice=0,league=0,fixture=0,tablePage=0,stats,failed=false,request;
 try{active=Math.max(0,options.indexOf(localStorage.getItem(storage)))}catch{}
 const dialog=(id,title)=>{
  const d=document.createElement('dialog');
  d.oncancel=e=>{e.preventDefault();close(d)};
  d.id=id;d.setAttribute('aria-label',title);
  document.body.append(d);
  return d
 };
 function open(d){d.classList.add('overlay');d.showModal()}
 function close(d){d.classList.remove('overlay');d.close()}
 const picker=dialog('tvProfiles','Vælg tv-profil'),ball=dialog('tvFootball','Fodbold');
 const house='<span class="avatar"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"><path d="M3 14 16 3l13 11v14H19v-9h-6v9H3z"/></svg></span>';
 function label(){
  tab.lastChild.textContent=names[active]+' ▾';
  tab.title='Vælg tv-profil';
  tab.setAttribute('aria-label',names[active]+' · Vælg tv-profil');
  tab.setAttribute('aria-haspopup','dialog')
 }
 function highlight(){
  [...picker.querySelectorAll('button')].forEach((b,i)=>{
   b.classList.toggle('tvChoice',choice===i);
   if(choice===i)b.focus({preventScroll:true})
  })
 }
 function choose(){
  choice=active;
  picker.innerHTML='<h2>Hvem ser med?</h2><div>'+names.map((name,i)=>
   '<button aria-pressed="'+(i===active)+'">'+(i?avatar(i-1):house)+'<strong>'+esc(name)+'</strong>'+
   '<span>'+['I dag','Fodbold','Birdcam'][i]+'</span></button>').join('')+
   '</div><p>← → Vælg profil　 ·　 OK Åbn　 ·　 Tilbage Luk</p>';
  picker.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
   close(picker);if(ball.open)close(ball);
   active=i;
   try{localStorage.setItem(storage,options[i])}catch{toast('Profilen gælder kun, indtil siden genindlæses.')}
   label();launch()
  });
  open(picker);highlight()
 }
 const date=s=>new Date(s+'T12:00:00Z').toLocaleDateString('da-DK',{day:'numeric',month:'short',timeZone:'UTC'});
 function draw(){
  if(!ball.open)return;
  if(!stats){
   ball.innerHTML='<div>'+(failed?'Fodbold er ikke tilgængelig · ↑ Prøv igen':'Henter fodbold…')+'</div><p>OK Skift profil　 ·　 Tilbage I dag</p>';
   return
  }
  const upcoming=stats.next.filter(m=>m.day>=iso(today));
  if(fixture>=upcoming.length)fixture=0;
  const game=upcoming[fixture],pool=stats.leagues[league]||stats.leagues[0];
  const games=stats.results.slice(0,4);
  const title=game?'<h2>'+esc(game.home)+'<br>'+esc(game.away)+'</h2>'+
   '<div>'+date(game.day)+' · '+esc(game.time||'Tid ikke fastsat')+' · '+esc(game.role)+'</div>'+
   '<div>'+esc([game.level,game.place].filter(Boolean).join(' · '))+'</div>':'<h2>Ingen kommende kampe</h2>';
  const rows=pool?.teams||[],pages=Math.max(1,Math.ceil(rows.length/7));
  tablePage%=pages;
  ball.innerHTML='<div class="tvScore">'+
   '<div class="tvMast"><strong>'+esc(names[1])+' / Fodbold</strong><span>'+(failed?'Ingen forbindelse · ':'')+'DBU · '+date(stats.day)+' '+stats.day.slice(0,4)+'</span></div>'+
   '<div class="tvGrid"><div class="tvLeft"><section class="tvFixture"><b>'+(fixture?'Påsætning':'Næste påsætning')+
   (upcoming.length>1?' · '+(fixture+1)+' / '+upcoming.length:'')+'</b>'+title+'</section>'+
   '<section class="tvMatches"><b>Mine seneste kampe</b>'+
   (games.map(g=>'<div><span>'+date(g.day)+'</span><span>'+esc(g.home)+' – '+esc(g.away)+'</span><strong>'+esc(g.score||'–')+'</strong><span>'+
    (g.km==null?'–':g.km.toLocaleString('da-DK',{maximumFractionDigits:2})+' km')+'</span></div>').join('')||'<p>Ingen resultater</p>')+
   '</section></div><section class="tvStandings"><b>Stilling · '+(tablePage+1)+' / '+pages+'</b>'+
   '<h2>‹　'+esc(pool?.name||'Ingen puljer')+'　›</h2><div><span></span><span>Hold</span><span>K</span><span>+/−</span><span>Point</span></div>'+
   rows.slice(tablePage*7,tablePage*7+7).map(t=>'<div><span>'+t.rank+'</span><span>'+esc(t.team)+'</span><span>'+t.played+'</span><span>'+t.diff+'</span><strong>'+t.points+'</strong></div>').join('')+
   '</section></div><p>← → Pulje　 ·　 ↓ Stilling　 ·　 ↑ '+(upcoming.length>1?'Påsætning':'Opdatér')+'　 ·　 OK Skift profil　 ·　 Tilbage I dag</p></div>'
 }
 async function refresh(){
  if(!ball.open||document.hidden||request)return;
  const ctrl=request=new AbortController(),timer=setTimeout(()=>ctrl.abort(),8000);
  try{
   const res=await fetch('/familie/fodbold',{headers:{'X-Familie':'1'},cache:'no-store',signal:ctrl.signal});
   if(!res.ok)throw Error();
   const data=await res.json();
   if(!Array.isArray(data.next)||!Array.isArray(data.results)||!Array.isArray(data.leagues))throw Error();
   stats=data;failed=false
  }catch{failed=true}
  finally{clearTimeout(timer);request=null;draw()}
 }
 function openFootball(){
  fixture=league=tablePage=0;open(ball);draw();refresh()
 }
 function launch(){
  if(active===1)openFootball();
  if(active===2){
   if(!bird)return toast('Birdcam kræver sikker forbindelse');
   by('birdOpen').click()
  }
 }
 function atHome(){
  return view==='home'&&!draft&&!saving&&!document.querySelector('.overlay:not([hidden]):not(dialog),dialog[open]')&&by('wakeHub').hidden
 }
 function key(k){
  if(bird?.open)return remote.key(k);
  if(picker.open){
   if(k==='Back')close(picker);
   else if(k==='OK')picker.querySelector('.tvChoice').click();
   else {choice=(choice+(['Right','Down'].includes(k)?1:2))%3;highlight()}
   return true
  }
  if(ball.open){
   const count=stats?.leagues.length||1;
   if(k==='Back')close(ball);
   else if(k==='OK')choose();
   else if(k==='Down')tablePage++;
   else if(k==='Up'){
    if(failed||!stats||stats.next.filter(m=>m.day>=iso(today)).length<=1)refresh();
    else fixture++
   }else{league=(league+(k==='Right'?1:-1)+count)%count;tablePage=0}
   draw();return true
  }
  if(k==='OK'&&remote.selected===tab&&atHome()){
   choose();return true
  }
  return remote.key(k)
 }
 // Return to the personal view on a new session, without covering an editor or shortcut.
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)return;
  if(ball.open)refresh();
  else if(atHome())launch()
 });
 setInterval(refresh,15*60000);
 label();
 if(atHome())launch();
 return {key,openFootball,chooseProfile:choose,get footballProfile(){return active===1},
  get selected(){return picker.open?picker.querySelector('.tvChoice'):ball.open?ball:remote.selected}}
}
