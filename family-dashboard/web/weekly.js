const weekPlanner=(()=>{
 const panel=by('weekly'),body=by('weekBody'),actions=by('weekActions'),sheet=panel.closest('.sheet');
 const promptButton=document.createElement('button');
 promptButton.id='weeklyPrompt';promptButton.hidden=true;
 by('home').querySelector('.hero').append(promptButton);
 const compact=k=>new Date(k).getUTCDate()+'/'+(new Date(k).getUTCMonth()+1);
 const btn=(act,text,n='',cls='')=>'<button data-week="'+act+'" data-n="'+n+'" class="'+cls+'">'+text+'</button>';
 const note=text=>by('weekAlert').textContent=text;
 const who=i=>esc(chefs[people[i]]);
 const label=a=>esc(a.name)+(a.start?' · '+a.start+(a.end?'–'+a.end:''):'');
 const missing=row=>people.map((k,i)=>row.home[i]==='0'?chefs[k]:'').filter(Boolean);
 let from,tab,week,answers,profile,editing=null,serialNo=0,dirty=false,confirmClose=false,loading=false;
 function prompt(){
  const target=monday+7*D;
  const visible=online&&ready&&index(today)>=4&&nextAttendance&&nextAttendance.from===iso(target);
  promptButton.hidden=!visible;
  if(!visible)return;
  const n=nextAttendance.missing.filter(Boolean).length;
  const overdue=index(today)===6&&reminderHour>=12;
  const heading=nextAttendance.proposed?'Ugeforslag klar':!nextAttendance.open?'Se indkøbslisten':n?'Spiser du hjemme?':'Alle har svaret';
  const sub=n?n+' mangler svar'+(overdue?' · Svar nu':' · Søn. kl. 12'):nextAttendance.proposed?'Gennemgå og godkend':'Plan og indkøb';
  promptButton.innerHTML='<b>Uge '+weekNo(target)+' · '+heading+'</b><span>'+sub+'</span>'
 }
 promptButton.onclick=()=>open(monday+7*D,nextAttendance.proposed?'menus':!nextAttendance.open?'shop':nextAttendance.missing.some(Boolean)?'answers':'menus');
 by('weeklyOpen').onclick=()=>open(start(),'answers');
 by('tasteOpen').onclick=()=>open(start(),'taste');
 by('routineOpen').onclick=()=>open(start(),'routine');
 function open(base,page){
  if(draft||saving||weekOpen())return;
  from=base;profile=person>=0?person:0;tab=page;week=null;editing=null;dirty=false;confirmClose=false;
  by('overlay').hidden=false;by('mealEdit').hidden=true;panel.hidden=false;document.body.style.overflow='hidden';
  body.replaceChildren();actions.replaceChildren();sheet.scrollTop=0;refresh()
 }
 function close(){
  if(saving)return;
  if(dirty&&!confirmClose){
   confirmClose=true;note('Ikke gemt. Luk igen for at kassere ændringerne.');
   sheet.scrollTop=0;return
  }
  serialNo++;panel.hidden=true;by('mealEdit').hidden=false;by('overlay').hidden=true;
  document.body.style.overflow='';clock();readPlan();autoHome()
 }
 function title(){
  by('editorDay').textContent=tab==='taste'?'Madpræferencer':tab==='settings'?'Planlægning':tab==='routine'?'Faste aftaler':'Uge '+weekNo(from)+' · '+compact(from)+' – '+compact(from+6*D);
  by('weekPager').hidden=['routine','taste','settings'].includes(tab);
  for(const b of by('weekNav').children)b.setAttribute('aria-pressed',String(b.dataset.week===tab))
 }
 async function refresh(reason='',quiet=false){
  if(!weekOpen()||dirty||saving||editing!==null)return;
  const ticket=++serialNo;
  if(!quiet){loading=true;note('Henter ugeplan…');title()}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{
   const res=await fetch('/familie/madplan?weekly=1&from='+iso(from),{headers:{'X-Familie':'1'},cache:'no-store',signal:controller.signal});
   const data=await res.json();
   if(ticket!==serialNo||dirty||saving||editing!==null)return;
   if(!res.ok||!Array.isArray(data.rows)||data.rows.length!==7||data.from!==iso(from))throw Error();
   const changed=JSON.stringify(week)!==JSON.stringify(data);
   week=data;
   if(changed||!quiet){draw();note(reason)}
  }catch{
   if(ticket===serialNo){
    note('Ugeplanen kunne ikke hentes. Prøv igen.');
    if(!week)actions.innerHTML=btn('retry','Prøv igen')
   }
  }finally{clearTimeout(timer);if(ticket===serialNo)loading=false}
 }
 function write(op,params,success){
  if(!week||saving||loading)return;
  saving=true;serial++;serialNo++;note('Gemmer…');
  request({action:'week',from:week.from,op,revs:week.rows.map(r=>r.rev),...params},(status,res)=>{
   saving=false;
   if(status!==200){
    const text=res.error||'Kunne ikke gemme. Tjek forbindelsen.';
    if(status===409){dirty=false;editing=null;refresh(text)}
    else note(text);
    sheet.scrollTop=0;return
   }
   dirty=false;confirmClose=false;editing=null;
   refresh(success);readPlan()
  })
 }
 function draw(){
  title();actions.replaceChildren();note('');confirmClose=false;
  ({answers:attendance,menus:menus,shop:shop,routine:routines,taste:preferences,settings:settings})[tab]()
 }
 function attendance(){
  answers=week.rows.map(r=>r.home);
  body.innerHTML='<p class="weekLead">Svar senest søndag kl. 12. Tryk på et felt for at skifte svar. <b>Resten hjemme</b> springer faste aftaler over. Svar særskilt for de dage.</p>'+
   '<div class="replyGrid"><strong id="replyTotal"></strong>'+
   people.map((k,i)=>'<div class="replyHead"><b class="cut">'+who(i)+'</b>'+btn('fill','Resten hjemme',i)+'</div>').join('')+
   week.rows.map((r,d)=>'<div class="weekDate"><b>'+short[d]+'</b><span>'+compact(r.date)+'</span></div>'+
    people.map((k,i)=>btn('answer',d*4+i,d*4+i,'replyCell')).join('')).join('')+'</div>';
  actions.innerHTML=btn('saveAnswers','Gem svar','','weekPrimary');
  updateAnswers()
 }
 function fillable(d,i){
  return week.rows[d].cook!=='ude'&&answers[d][i]==='0'&&!week.routines[i].items.some(a=>a.day===d)
 }
 function updateAnswers(){
  let count=0,total=0;
  for(const b of body.querySelectorAll('.replyCell')){
   const n=+b.dataset.n,d=Math.floor(n/4),i=n%4,away=week.rows[d].cook==='ude';
   const v=answers[d][i],appointments=week.routines[i].items.filter(a=>a.day===d);
   b.disabled=away;b.dataset.reply=away?'2':v;
   const state=away?'Spise ude':states[+v];
   b.innerHTML='<b>'+state+'</b>'+appointments.map(a=>'<small>'+label(a)+'</small>').join('');
   b.setAttribute('aria-label',[weekdays[d],chefs[people[i]],state,...appointments.map(a=>a.name)].join(' · '));
   if(!away){total++;if(v!=='0')count++}
  }
  by('replyTotal').textContent=count+' / '+total;
  dirty=answers.some((s,i)=>s!==week.rows[i].home);confirmClose=false;
  actions.firstElementChild.disabled=!dirty;
  for(const b of body.querySelectorAll('[data-week=fill]'))b.disabled=!answers.some((s,i)=>fillable(i,+b.dataset.n))
 }
 function answer(n,fill){
  const i=fill?n:n%4;
  answers=answers.map((s,d)=>{
   if(week.rows[d].cook==='ude'||(fill?!fillable(d,i):4*d+i!==n))return s;
   return s.slice(0,i)+(fill?'1':String((Number(s[i])+1)%3))+s.slice(i+1)
  });
  updateAnswers();note(dirty?'Tryk Gem svar, når du er klar.':'')
 }
 function saveAnswers(){
  const edits=[];
  answers.forEach((s,day)=>[...s].forEach((value,i)=>{
   const before=week.rows[day].home[i];
   if(before!==value)edits.push({day,person:i,value,before})
  }));
  write('answers',{edits},'Svar gemt')
 }
 function planningNotes(r,i){
  return week.routines.flatMap((rule,j)=>rule.items.filter(a=>a.day===i).map(a=>who(j)+' · '+label(a))).join(' / ')
 }
 function menus(){
  const proposed=week.rows.filter(r=>r.proposal).length;
  const gaps=week.rows.some(r=>r.eligible&&!r.proposal);
  const blocked=week.rows.some(r=>r.proposal&&(r.blocked.length||r.orphan));
  const mode={balance:'Variation',saving:'Billig mad',green:'Vegetar og fisk'}[week.strategy.mode];
  body.innerHTML='<div class="strategyBar"><div><b>'+mode+' · '+week.strategy.minutes+' min. på travle dage</b><small>Ugeforslag søndag kl. 14. Lås de retter, du vil beholde.</small></div>'+btn('settings','Indstillinger')+'</div>'+
   (blocked?'<p class="weekWarning">Tjek de markerede forslag før godkendelse.</p>':'')+
   week.rows.map((r,i)=>{
    const name=r.cook==='takeaway'?'Takeaway':r.cook==='ude'?'Spise ude':r.skip?'Ingen hjemme':r.poll?'Afstemning i gang':
     r.menu||r.proposal&&(r.leftover?'Rester · ':'')+r.recipe.name||'Ingen ret';
    const cook=r.cook||r.proposal&&r.chef;
    const conflict=r.busy[people.indexOf(cook)];
    const pending=missing(r);
    const status=r.skip?'':(cook?esc(chefs[cook])+(conflict?' · Aftale!':''):'Ingen kok')+' · '+r.portions+' pers.'+(r.recipe&&!r.leftover?' · '+r.recipe.minutes+' min':'');
    const notes=[r.eligible&&!r.proposal&&week.preferences.some((p,j)=>r.home[j]!=='2'&&p.avoid)?'Tjek madpræferencer, hvis der mangler forslag':'',r.blocked.length?'Undgå · '+r.blocked.map(who).join(', '):'',r.orphan?'Mangler rester fra dagen før':'',planningNotes(r,i),!r.skip&&pending.length?'Uvist · '+esc(pending.join(', ')):''].filter(Boolean).join(' — ');
    return '<div class="weekDish'+(r.proposal?' suggested':'')+'"><div class="weekDate"><b>'+short[i]+'</b><span>'+compact(r.date)+'</span></div>'+
     '<div><strong>'+esc(name)+'</strong><span>'+status+'</span>'+
     (r.reasons.length?'<span class="reasons">'+esc(r.reasons.join(' · '))+'</span>':'')+(notes?'<small>'+notes+'</small>':'')+'</div>'+
     (r.proposal?'<div class="dishActions">'+(r.locked?'':btn('swap','Skift ret',i))+btn('lock',r.locked?'Lås op':'Lås',i,r.locked?'weekPrimary':'')+'</div>':'<small>'+(r.menu||r.skip?'Aftalt':'')+'</small>')+'</div>'
   }).join('');
  actions.innerHTML=(gaps?btn('generate','Lav ugeforslag'):'')+(proposed?btn('replan','Nye forslag'):'')+(blocked?'':proposed?btn('approve','Godkend '+proposed+' forslag','','weekPrimary'):btn('shop','Indkøb','','weekPrimary'))
 }
 function shop(){
  const warnings=[],assumed=[];
  for(const [i,r] of week.rows.entries()){
   if(r.skip)continue;
   if(!r.recipe||!r.recipe.has)warnings.push(short[i]+' · '+esc(r.poll?'Afstemning':r.menu||r.recipe&&r.recipe.name||'Ingen ret'));
   if(missing(r).length)assumed.push(short[i]+' · '+esc(missing(r).join(', ')))
  }
  const done=week.items.filter(x=>x.done).length;
  body.innerHTML='<div class="shopHead"><b>'+done+' af '+week.items.length+' i kurven</b><span>'+
   (week.rows.some(r=>r.proposal)?'Foreløbig · Forslag er medregnet':'Ugens indkøb')+'</span></div>'+
   (warnings.length?'<p class="weekWarning"><b>Mangler ingredienser</b> '+warnings.join(' / ')+'</p>':'')+
   (assumed.length?'<p class="weekWarning"><b>Ubesvaret · regnet med</b> '+assumed.join(' / ')+'</p>':'')+
   '<div id="groceries">'+week.items.map((item,i)=>'<button data-week="check" data-n="'+i+'" aria-pressed="'+item.done+'">'+
    '<b>'+(item.done?'✓':'')+'</b><span>'+esc(item.name)+'<small>'+item.days.map(d=>short[d]).join(' · ')+'</small></span><strong>'+esc(item.qty)+'</strong></button>').join('')+'</div>'+
   '<p class="weekLead">Mængder følger antal spisende. Hele varer rundes op efter sammenlægning. Tjek varer uden mængde.</p>';
  actions.innerHTML=btn('menus','Se ugeforslag')+(week.items.length?btn('copy','Kopiér liste','','weekPrimary'):'')
 }
 async function copyList(){
  const lines=week.items.map(x=>(x.done?'☑ ':'☐ ')+[x.qty,x.name].filter(Boolean).join(' '));
  const warnings=[...body.querySelectorAll('.weekWarning')].map(e=>e.textContent);
  const value=['Indkøb · '+by('editorDay').textContent,body.querySelector('.shopHead span').textContent,...warnings,'',...lines].join('\n');
  // The trusted LAN page can be HTTP. Keep a selectable copy for that case.
  try{
   await navigator.clipboard.writeText(value);
   if(weekOpen()&&tab==='shop')note('Listen er kopieret')
  }catch{
   if(!weekOpen()||tab!=='shop')return;
   const field=by('weekCopy')||document.createElement('textarea');
   field.id='weekCopy';field.readOnly=true;field.value=value;field.setAttribute('aria-label','Indkøbsliste');
   body.prepend(field);field.focus();field.select();
   let copied=false;
   try{copied=document.execCommand('copy')}catch{}
   if(copied)field.remove();
   note(copied?'Listen er kopieret':'Kopiér den markerede liste til din telefon.');sheet.scrollTop=0
  }
 }
 function watchForm(){
  by('planForm').oninput=()=>{dirty=true;confirmClose=false};
  actions.innerHTML=btn('discard','Annuller')+btn(tab==='taste'?'saveTaste':'saveSettings','Gem','','weekPrimary')
 }
 function preferences(){
  const pref=week.preferences[profile];
  body.innerHTML='<div class="routineNames">'+people.map((k,i)=>btn('member',who(i),i,i===profile?'weekPrimary':'')).join('')+'</div>'+
   '<div id="planForm"><h2>Mad til '+who(profile)+'</h2>'+
   '<p>Skriv retter, køkkener eller råvarer med komma imellem. Brug fx laks, italiensk, linser.</p>'+
   '<label>Spiser gerne<input id="likes" maxlength="240" placeholder="Giv disse retter forrang"></label>'+
   '<label>Helst ikke<input id="dislikes" maxlength="240" placeholder="Vælg helst noget andet"></label>'+
   '<label>Undgå i forslag<input id="avoid" maxlength="240" placeholder="Udelad ved match, også når svar mangler"></label>'+
   '<p>Vi leder efter ordene i navn, ingredienser, kategori og køkken. Tjek selv allergener. Gemte menuer ændres ikke.</p></div>';
  for(const key of ['likes','dislikes','avoid'])by(key).value=pref[key];
  watchForm()
 }
 function settings(){
  const plan=week.strategy;
  body.innerHTML='<div id="planForm"><h2>Familiens ugeplan</h2><p>Gælder kommende forslag for alle. Låste retter og aftalte menuer bliver stående.</p>'+
   '<label>Prioritet<select id="planMode"><option value="balance">Variation i ugens retter</option><option value="saving">Billig mad og fælles råvarer</option><option value="green">Mere vegetar og fisk</option></select></label>'+
   '<label>Mål på travle dage<select id="quickLimit">'+[15,20,25,30,35,40].map(n=>'<option value="'+n+'">'+n+' minutter</option>').join('')+'</select></label>'+
   '<label>Rester<select id="planLeftovers"><option value="yes">Lav ekstra mad til næste dag</option><option value="no">Ingen planlagte rester</option></select></label></div>';
  by('planMode').value=plan.mode;by('quickLimit').value=plan.minutes;by('planLeftovers').value=plan.leftovers?'yes':'no';
  watchForm()
 }
 function routines(){
  const entries=week.routines[profile].items;
  body.innerHTML='<div class="routineNames">'+people.map((k,i)=>btn('member',who(i),i,i===profile?'weekPrimary':'')).join('')+'</div>';
  if(editing===null){
   body.innerHTML+='<p class="weekLead">Gentages hver uge. Aftaler ændrer ikke dine svar om aftensmad.</p>'+
    (entries.map((a,i)=>'<div class="routineRow"><div><b>'+weekdays[a.day]+' · '+label(a)+'</b><small>'+(a.skip?'Foreslås ikke som kok':'Kan foreslås som kok')+'</small></div>'+btn('edit','Redigér',i)+'</div>').join('')||'<p class="weekLead">Ingen faste aftaler endnu.</p>');
   actions.innerHTML=btn('add','+ Tilføj aftale','','weekPrimary');return
  }
  const entry=entries[editing]||{name:'',day:0,start:'',end:'',skip:true};
  body.innerHTML+='<div id="routineForm"><label>Ugedag<select id="activityDay">'+weekdays.map((d,i)=>'<option value="'+i+'">'+d+'</option>').join('')+'</select></label>'+
   '<label>Aktivitet<input id="activityName" maxlength="60" placeholder="Skriv aktivitet"></label>'+
   '<label>Fra · valgfrit<input type="time" id="activityStart"></label><label>Til · valgfrit<input type="time" id="activityEnd"></label>'+
   '<label>Madlavning<select id="activitySkip"><option value="yes">Spring over som kok</option><option value="no">Kan foreslås som kok</option></select></label></div>';
  by('activityDay').value=entry.day;by('activityName').value=entry.name;
  by('activityStart').value=entry.start;by('activityEnd').value=entry.end;
  by('activitySkip').value=entry.skip?'yes':'no';
  by('routineForm').oninput=()=>{dirty=true;confirmClose=false};
  actions.innerHTML=(entries[editing]?btn('remove','Fjern'):'')+btn('cancelEdit','Annuller')+btn('saveRoutine','Gem aftale','','weekPrimary')
 }
 function saveRoutine(remove){
  const current=week.routines[profile],items=current.items.slice();
  if(remove)items.splice(editing,1);
  else{
   const name=by('activityName').value.trim(),day=+by('activityDay').value;
   const start=by('activityStart').value,end=by('activityEnd').value;
   if(!name||end&&(!start||start>=end))return note('Tjek navn og klokkeslæt.');
   items[editing]={name,day,start,end,skip:by('activitySkip').value==='yes'};
   items.sort((a,b)=>a.day-b.day||a.start.localeCompare(b.start))
  }
  write('routine',{person:profile,rev:current.rev,items},remove?'Aftalen er fjernet':'Aftalen er gemt')
 }
 panel.addEventListener('click',e=>{
  const b=e.target.closest('button[data-week]');
  if(!b||loading||saving)return;
  const act=b.dataset.week,n=+b.dataset.n;
  if(act==='retry')return refresh();
  if(!week)return;
  if(['answers','menus','shop','routine','taste','settings','member','earlier','later'].includes(act)){
   if(dirty)return note('Gem eller annullér ændringerne først.');
   editing=null;sheet.scrollTop=0;
   if(act==='earlier'||act==='later'){
    from+=(act==='earlier'?-7:7)*D;week=null;body.replaceChildren();actions.replaceChildren();refresh();return
   }
   if(act==='member')profile=n;else tab=act;
   draw();return
  }
  if(act==='answer'||act==='fill')answer(n,act==='fill');
  if(act==='saveAnswers')saveAnswers();
  if(act==='discard'){dirty=false;if(tab==='settings')tab='menus';draw()}
  if(act==='saveTaste')write('taste',{person:profile,rev:week.preferences[profile].rev,likes:by('likes').value.trim(),
   dislikes:by('dislikes').value.trim(),avoid:by('avoid').value.trim()},'Madpræferencer gemt');
  if(act==='saveSettings')write('strategy',{rev:week.strategy.rev,mode:by('planMode').value,
   minutes:+by('quickLimit').value,leftovers:by('planLeftovers').value==='yes'},'Indstillinger gemt');
  if(act==='lock')write('lock',{day:n},week.rows[n].locked?'Retten er låst op':'Retten er låst');
  if(act==='replan'){b.textContent='Erstat ulåste forslag?';b.dataset.week='confirmPlan'}
  if(act==='confirmPlan')write('replan',{},'Nye forslag klar');
  if(act==='generate')write('generate',{},'Ugeforslag klar');
  if(act==='swap')write('swap',{day:n},'Retten er skiftet');
  if(act==='approve')write('approve',{choices:week.rows.map(r=>r.proposal?{id:r.proposal,rev:r.recipe.rev,chef:r.chef}:null)},'Ugeplan gemt');
  if(act==='check'){const item=week.items[n];write('check',{id:item.id,done:!item.done},'')}
  if(act==='copy')copyList();
  if(act==='edit'||act==='add'){editing=act==='add'?week.routines[profile].items.length:n;draw()}
  if(act==='cancelEdit'){editing=null;dirty=false;draw()}
  if(act==='saveRoutine')saveRoutine(false);
  if(act==='remove'){b.textContent='Bekræft fjernelse';b.dataset.week='confirmRemove'}
  if(act==='confirmRemove')saveRoutine(true)
 });
 setInterval(()=>{if(!document.hidden&&weekOpen()&&!loading)refresh('',true)},10000);
 return {prompt,close}
})();
