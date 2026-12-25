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
 let byStore=true,remainingOnly=false,marketBack='shop',shopBack='shop';
 let from,tab,week,answers,profile,editing=null,serialNo=0,dirty=false,loading=false;
 function prompt(){
  const target=monday+7*D;
  let pending=0;
  for(let t=today;t<target;t+=D)if(getDay(iso(t)).proposalLabel)pending++;
  if(online&&ready&&pending){
   promptButton.hidden=false;
   promptButton.innerHTML='<b>Uge '+weekNo(monday)+' · '+pending+' forslag</b><span>Gennemgå og godkend</span>';
   promptButton.onclick=()=>open(monday,'menus');
   return
  }
  promptButton.onclick=nextWeek;
  const visible=online&&ready&&index(today)>=4&&nextAttendance&&nextAttendance.from===iso(target);
  promptButton.hidden=!visible;
  if(!visible)return;
  const n=nextAttendance.missing.filter(Boolean).length;
  const overdue=index(today)===6&&reminderHour>=12;
  const heading=nextAttendance.proposed?'Ugeforslag klar':!nextAttendance.open?'Se indkøbslisten':n?'Spiser du hjemme?':'Alle har svaret';
  const sub=n?n+' mangler svar'+(overdue?' · Svar nu':' · Søn. kl. 12'):nextAttendance.proposed?'Gennemgå og godkend':'Plan og indkøb';
  promptButton.innerHTML='<b>Uge '+weekNo(target)+' · '+heading+'</b><span>'+sub+'</span>'
 }
 const nextWeek=()=>open(monday+7*D,nextAttendance.proposed?'menus':!nextAttendance.open?'shop':nextAttendance.missing.some(Boolean)?'answers':'menus');
 by('weeklyOpen').onclick=()=>open(start(),'answers');
 by('tasteOpen').onclick=()=>open(start(),'taste');
 by('routineOpen').onclick=()=>open(start(),'routine');
 function open(base,page){
  if(draft||saving||weekOpen())return;
  byStore=true;remainingOnly=false;
  from=base;profile=person>=0?person:0;tab=page;week=null;editing=null;dirty=false;
  by('overlay').hidden=false;by('mealEdit').hidden=true;panel.hidden=false;document.body.style.overflow='hidden';
  body.replaceChildren();actions.replaceChildren();sheet.scrollTop=0;refresh()
 }
 function parentTab(){
  if(tab==='staple'||tab==='line')return shopBack;
  if(tab==='market')return marketBack;
  if(tab==='budget'||tab==='pantry')return 'shop';
  if(tab==='settings')return 'menus';
  if(tab==='routine'&&editing!==null)return 'routine'
 }
 function cancelForm(){
  confirmDiscard(dirty,()=>{
   tab=parentTab()||tab;dirty=false;editing=null;sheet.scrollTop=0;draw()
  })
 }
 function close(){
  if(saving)return;
  if(parentTab())return cancelForm();
  confirmDiscard(dirty,()=>{
   serialNo++;panel.hidden=true;by('mealEdit').hidden=false;by('overlay').hidden=true;
   document.body.style.overflow='';clock();readPlan();autoHome()
  })
 }
 function title(){
  mealNavigation(!!parentTab());
  by('editorDay').textContent=tab==='taste'?'Madpræferencer':tab==='settings'?'Planlægning':tab==='routine'?'Faste aftaler':'Uge '+weekNo(from)+' · '+compact(from)+' – '+compact(from+6*D);
  by('weekPager').hidden=['routine','taste','settings','line','staple','budget','market'].includes(tab);
  for(const b of by('weekNav').children)b.setAttribute('aria-pressed',String(b.dataset.week===(['line','staple','budget','pantry'].includes(tab)?'shop':tab==='market'?marketBack:tab)))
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
 function write(op,params,success,returnTo){
  if(!week||saving||loading)return;
  saving=true;serial++;serialNo++;note('Gemmer…');
  request({action:'week',from:week.from,op,revs:week.rows.map(r=>r.rev),...params},(status,res)=>{
   saving=false;
   if(status!==200){
    const text=res.error||'Kunne ikke gemme. Tjek forbindelsen.';
    if(status===409&&op==='answers'&&res.week?.from===week.from){
     mergeAnswers(res.week,params.edits)
    }else if(status===409){
     note(text);
     confirmDiscard(dirty,()=>{
      dirty=false;editing=null;if(returnTo)tab=returnTo;refresh(text)
     },'En anden enhed har ændret planen. Kassér dine ændringer og hent planen igen?')
    }
    else note(text);
    sheet.scrollTop=0;return
   }
   dirty=false;editing=null;
   if(returnTo){tab=returnTo;sheet.scrollTop=0}
   refresh(success);readPlan()
  })
 }
 function draw(){
  title();actions.replaceChildren();note('');
  ({answers:attendance,menus:menus,shop:shop,pantry,staple:stapleForm,budget,market,line:editLine,routine:routines,taste:preferences,settings:settings})[tab]()
 }
 function attendance(){
  answers=week.rows.map(r=>r.home);
  body.innerHTML='<p class="weekLead">Svar senest søndag kl. 12. Tryk for at skifte svar. Afslut med Gem svar. <b>Resten hjemme</b> springer faste aftaler over. Svar særskilt for de dage.</p>'+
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
  dirty=answers.some((s,i)=>s!==week.rows[i].home);
  actions.firstElementChild.disabled=!dirty;
  for(const b of body.querySelectorAll('[data-week=fill]'))b.disabled=!answers.some((s,i)=>fillable(i,+b.dataset.n))
 }
 function answer(n,fill){
  const i=fill?n:n%4;
  answers=answers.map((s,d)=>{
   if(week.rows[d].cook==='ude'||(fill?!fillable(d,i):4*d+i!==n))return s;
   return s.slice(0,i)+(fill?'1':String((Number(s[i])+1)%3))+s.slice(i+1)
  });
  updateAnswers();
  if(by('weekAlert').textContent)note(dirty?'Afslut med Gem svar.':'Ingen ændringer.')
 }
 function mergeAnswers(latest,edits){
  week=latest;draw();
  let conflicts=0;
  for(const {day,person:i,before,value} of edits){
   const row=week.rows[day],current=row.home[i];
   if(row.cook!=='ude'&&current===before){
    const s=answers[day];
    answers[day]=s.slice(0,i)+value+s.slice(i+1)
   }else if(row.cook==='ude'||current!==value){
    const cell=body.querySelector('.replyCell[data-n="'+(day*4+i)+'"]');
    cell.classList.add('changedElsewhere');
    cell.setAttribute('aria-description','Svar fra en anden enhed');
    conflicts++
   }
  }
  updateAnswers();
  note((conflicts?'Markerede svar er ændret på en anden enhed. ':'')+
   (dirty?'Tjek svarene, og tryk Gem svar igen.':conflicts?'Tryk for at ændre dem.':'Svarene er allerede gemt.'))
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
   marketBar()+(week.rows.some(r=>r.calendarWarning&&r.eligible)?'<p class="weekWarning">Tjek kalenderen. Dage uden aktuelle oplysninger får ingen automatisk kok.</p>':'')+(blocked?'<p class="weekWarning">Tjek de markerede forslag før godkendelse.</p>':'')+
   week.rows.map((r,i)=>{
    const name=r.cook==='takeaway'?'Takeaway':r.cook==='ude'?'Spise ude':r.skip?'Ingen hjemme':r.poll?'Afstemning i gang':
     r.menu||r.proposal&&(r.leftover?'Rester · ':'')+r.recipe.name||'Ingen ret';
    const cook=r.cook||r.proposal&&r.chef;
    const conflict=r.busy[people.indexOf(cook)];
    const pending=missing(r);
    const status=r.skip?'':(cook?esc(chefs[cook])+(conflict?' · Aftale!':''):'Ingen kok')+' · '+r.portions+' pers.'+(r.recipe&&!r.leftover?' · '+r.recipe.minutes+' min':'');
    const notes=[r.calendarWarning&&!r.skip?'Tjek kalenderen':'',r.eligible&&!r.proposal&&week.preferences.some((p,j)=>r.home[j]!=='2'&&p.avoid)?'Tjek madpræferencer, hvis der mangler forslag':'',r.blocked.length?'Undgå · '+r.blocked.map(who).join(', '):'',r.skipBread&&r.skipBread.length?'Uden brød til '+r.skipBread.map(who).join(', '):'',r.orphan?'Mangler rester fra dagen før':'',planningNotes(r,i),!r.skip&&pending.length?'Uvist · '+esc(pending.join(', ')):''].filter(Boolean).join(' — ');
    return '<div class="weekDish'+(r.proposal?' suggested':'')+'"><div class="weekDate"><b>'+short[i]+'</b><span>'+compact(r.date)+'</span></div>'+
     '<div><strong>'+esc(name)+'</strong><span>'+status+'</span>'+
     (r.recipe&&!r.skip?'<span class="reasons">'+nutritionText(r.nutrition)+'</span>':'')+
     (r.skipBread&&r.skipBread.length&&r.nutrition&&r.nutrition.withoutBread?'<span>Uden brød · '+nutritionText(r.nutrition.withoutBread)+'</span>':'')+
     (r.reasons.length?'<span class="reasons">'+esc(r.reasons.join(' · '))+'</span>':'')+(notes?'<small>'+notes+'</small>':'')+'</div>'+
     (r.proposal?'<div class="dishActions">'+(r.locked?'':btn('swap','Skift ret',i))+btn('lock',r.locked?'Lås op':'Lås',i,r.locked?'weekPrimary':'')+'</div>':'<small>'+(r.menu||r.skip?'Aftalt':'')+'</small>')+'</div>'
   }).join('');
  actions.innerHTML=(gaps?btn('generate','Lav ugeforslag'):'')+(proposed?btn('replan','Nye forslag'):'')+(blocked?'':proposed?btn('approve','Godkend '+proposed+' forslag','','weekPrimary'):btn('shop','Indkøb','','weekPrimary'))
 }
 const money=n=>n===null?'–':(n/100).toLocaleString('da-DK',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2})+' kr.';
 const priceInput=n=>n===null?'':String(n/100).replace('.',',');
 const sectionOptions=()=>'<option value="">Automatisk</option>'+week.shopping.sections.map(s=>'<option>'+esc(s)+'</option>').join('');
 const stapleQty=x=>x.quantity+' '+x.unit;
 const activeItems=()=>week.items.filter(x=>!x.stock);
 const visibleItems=()=>activeItems().filter(x=>!remainingOnly||!x.done);
 function readMoney(id){
  const value=by(id).value.trim();
  if(!value)return null;
  if(!/^\d{1,7}([.,]\d{1,2})?$/.test(value))return NaN;
  const amount=Math.round(Number(value.replace(',','.'))*100);
  return amount<=100000000?amount:NaN
 }
 function budgetText(b){
  if(b.limit===null)return 'Intet budget valgt';
  if(b.total>b.limit)return money(b.total-b.limit)+' over budget';
  if(b.missing)return 'Afventer priser';
  return money(b.limit-b.total)+' tilbage'
 }
 const packText=q=>q.size+' '+(q.unit||'stk.')+' · '+money(q.price);
 const quoteText=q=>q.store+(q.offer?' · Tilbud':'')+' · '+q.packs+' × '+packText(q);
 const sourceText=q=>q.seen?'Madpris · set '+compact(q.seen):'Tjek · '+compact(q.start)+'–'+compact(q.end)+(q.max?' · maks. '+q.max:'');
 const quoteDetail=q=>'<p><b>'+esc(q.store+' · '+money(q.total))+'</b><br>'+esc(q.name)+' · '+q.packs+' × '+esc(packText(q))+'<br>'+esc(sourceText(q))+'</p>';
 function marketBar(){
  const m=week.shopping.market,n=m.offers.length;
  const status=m.past?'Indkøbsdatoen er passeret':!m.count?'Ingen aktuelle priser':n?n+' tilbud'+(m.enabled?(m.ideas.length?' · '+m.ideas.length+' madidéer':' til planlægning'):' · fravalgt i forslag'):'Ingen tilbud til datoen';
  return '<div class="strategyBar marketBar"><div><b>'+m.stores.join(' og ')+' · '+compact(m.date)+'</b><small>'+status+'</small></div>'+btn('openMarket','Priser og tilbud')+'</div>'
 }
 function recipeIdeas(m){
  if(!m.enabled||!m.offers.length)return '';
  const intro='<h3>Madidéer fra tilbudsavisen</h3>';
  if(!m.ideas.length)return intro+'<p>Ingen opskrifter matcher tilbud, antal og ledige dage.</p>';
  return intro+m.ideas.map((idea,i)=>{
   const q=idea.offer,changes=idea.picks.filter(p=>!p.keep);
   const replaced=changes.filter(p=>week.rows[p.day].proposal);
   const title=idea.fewer?'Del '+esc(q.key)+(idea.fewer===1?' · køb én pakke mindre':' · køb '+idea.fewer+' pakker mindre'):'Tilbud på '+esc(q.key);
   const food=idea.picks.map(p=>'<div class="ideaMeal"><b>'+short[p.day]+'</b><div>'+esc(p.name)+
    '<small>'+p.minutes+' min · '+week.rows[p.day].portions+' pers. · '+String(Math.round(p.amount*100)/100).replace('.',',')+' '+(q.unit||'stk.')+
    '<br>'+nutritionText(p.nutrition)+(p.reasons.length?' · '+esc(p.reasons.join(' · ')):'')+(p.skipBread.length?' · Uden brød til '+p.skipBread.map(who).join(', '):'')+
    (p.keep?' · allerede i planen':'')+'</small></div></div>').join('');
   const label=(replaced.length?'Skift forslag':'Tilføj forslag')+' · '+changes.map(p=>short[p.day]).join(' + ');
   return '<div class="offerIdea"><b>'+title+'</b>'+food+
    '<p>'+esc(q.store)+' · '+esc(q.name)+'<br>Ugens køb · '+q.packs+' × '+esc(packText(q))+'<br>'+esc(sourceText(q))+'</p>'+
    (idea.packSaving?'<p>Spar ca. '+money(idea.packSaving)+' på '+esc(q.key)+' i forhold til to separate køb.</p>':'')+
    (replaced.length?'<small>Erstatter '+replaced.map(p=>esc(week.rows[p.day].recipe.name)).join(' og ')+'</small>':'')+
    (changes.length?btn('useIdea',label,i,'weekPrimary'):'')+'</div>'
  }).join('')
 }
 function market(){
  const m=week.shopping.market;
  shopForm('<h2>Priser og tilbud</h2>'+
   '<label>Indkøbsdag<input id="tripDate" type="date" min="'+iso(from-7*D)+'" max="'+iso(from+6*D)+'" value="'+m.date+'"></label>'+
   '<label>Butikker<select id="tripStores"><option value="Lidl,Netto">Lidl og Netto</option><option>Lidl</option><option>Netto</option></select></label>'+
   '<label>Ugeforslag<select id="tripDeals"><option value="yes">Prioritér tilbud</option><option value="no">Se bort fra tilbud</option></select></label>'+
   '<p>Valgene gælder denne uge. Gem og vælg Nye forslag for at ændre et udkast. Låste retter bliver stående.</p>'+
   recipeIdeas(m)+'<h3>Tilbud til '+compact(m.date)+' · '+m.stores.join(' og ')+'</h3>'+
   (m.offers.map(q=>'<div class="marketRow"><div><b>'+esc(q.name)+'</b><small>'+esc(q.store+' · '+sourceText(q))+'</small></div><strong>'+esc(packText(q))+'</strong></div>').join('')||
    '<p>'+(m.past?'Vælg en ny indkøbsdag.':'Ingen sikre match endnu. Næste avis kan mangle.')+'</p>')+
   '<h3>Seneste opdatering</h3>'+m.sources.map(s=>'<p>'+esc(s.source==='Madpris'?'Madpris':'Tjek · '+s.source)+' · '+
    (s.at?compact(s.at.slice(0,10))+' kl. '+s.at.slice(11):'Afventer priser')+(s.failed&&s.at?' · sidst gemte priser':'')+'</p>').join('')+
   '<p>Vi sammenligner hele pakker for udvalgte varer. Priserne er skøn. Tjek den lokale butik for lager og vilkår. Kun daterede tilbud tæller i forslagene.</p>','saveMarket');
  by('tripStores').value=m.stores.join(',');
  by('tripDeals').value=m.enabled?'yes':'no'
 }
 function budgetPanel(){
  const b=week.shopping.budget,over=b.limit!==null&&b.total>b.limit;
  const pct=b.limit?Math.min(100,b.total*100/b.limit):over?100:0;
  return '<div class="budgetBox'+(over?' over':'')+'"><div class="budgetStats">'+
   '<div><small>Varer med pris</small><strong>'+money(b.total)+'</strong></div>'+
   '<div><small>I kurven</small><strong>'+money(b.cart)+'</strong>'+(b.cartMissing?'<small>'+b.cartMissing+' uden pris</small>':'')+'</div>'+
   '<div><small>Ugebudget</small><strong>'+money(b.limit)+'</strong></div></div>'+
   (b.limit===null?'':'<div class="budgetTrack"><i style="width:'+pct+'%"></i></div>')+
   '<div class="budgetNote"><b>'+budgetText(b)+'</b><span>'+[b.missing?b.missing+' uden pris':'',b.estimated?b.estimated+' med skøn':''].filter(Boolean).join(' · ')+'</span></div></div>'
 }
 // Use the same groups and comparison scope for the screen and clipboard.
 function tripView(){
  const rows=visibleItems(),comparison=remainingOnly?week.shopping.remaining:week.shopping.comparison;
  const split=!!comparison&&rows.some(x=>x.store);
  const stores=split&&byStore?['Lidl','Netto','']:[null];
  const groups=[];
  for(const store of stores){
   const lines=store===null?rows:rows.filter(x=>(x.store||'')===store);
   if(!lines.length)continue;
   const total=lines.reduce((acc,x)=>acc+(x.price||0),0),missing=lines.filter(x=>x.price===null).length;
   const subtotal=missing===lines.length?'Uden pris':money(total)+(missing?' + '+missing+' uden pris':'');
   const title=store===null?'':store||'Vælg selv butik';
   const sections=week.shopping.sections.map(name=>({name,items:lines.filter(x=>x.section===name)})).filter(s=>s.items.length);
   groups.push({title,subtotal,sections})
  }
  return {groups,comparison,split,count:rows.length}
 }
 function comparisonRows(view){
  const c=view.comparison;
  if(!c||!view.count)return [];
  if(!c.count)return [['Ingen varer med pris i begge butikker endnu.']];
  const scope=c.count+' af '+view.count+' varer med begge priser'+(remainingOnly?' · kun manglende varer':'');
  return [[c.saving?'Spar ca. '+money(c.saving)+' i forhold til billigste butik':'Samme pris som i billigste butik'],
   [scope],['Fordelt',money(c.mixed)],
   ...['Lidl','Netto'].map(store=>['Kun '+store,money(c[store]),c[store]===c.mixed?'Samme pris':money(c[store]-c.mixed)+' mere'])]
 }
 function comparisonPanel(view){
  const [[headline]=[],[scope]=[],...costs]=comparisonRows(view);
  if(!headline)return '';
  return '<div class="storeCompare"><div><b>'+headline+'</b>'+
   (view.split?btn('groupStores',byStore?'Vis efter afdeling':'Del efter butik'):'')+'</div>'+
   (scope?'<small>'+scope+'</small><div class="storeCosts">'+costs.map(([label,amount,saving])=>{
    return '<div>'+label+'<strong>'+amount+'</strong>'+(saving?'<small>'+saving+'</small>':'')+'</div>'
   }).join('')+'</div>':'')+'</div>'
 }
 function shop(){
  const warnings=[],assumed=[];
  for(const [i,r] of week.rows.entries()){
   if(r.skip)continue;
   if(!r.recipe||!r.recipe.has)warnings.push(short[i]+' · '+esc(r.poll?'Afstemning':r.menu||r.recipe&&r.recipe.name||'Ingen ret'));
   if(missing(r).length)assumed.push(short[i]+' · '+esc(missing(r).join(', ')))
  }
  const view=tripView(),items=activeItems(),done=items.filter(x=>x.done).length;
  function line(x){
   const i=week.items.indexOf(x),labels=x.days.map(d=>short[d]);
   if(x.staple)labels.push('Basis');
   if(x.quote&&x.entered===null)labels.push(esc(quoteText(x.quote)));
   else if(x.store)labels.push(x.store);
   if(x.store&&view.comparison)labels.push(x.other===null?'Kun én pris':x.other===x.price?'Samme pris':'Spar '+money(x.other-x.price));
   const cost=x.stock?'Har hjemme':x.price===null?'+ Pris':(x.entered===null?'Ca. ':'')+money(x.price);
   return '<div class="grocery">'+
    '<button data-week="'+(x.stock?'editLine':'check')+'" data-n="'+i+'" aria-pressed="'+(x.done||x.stock)+'">'+
    '<b>'+(x.stock?'–':x.done?'✓':'')+'</b><span>'+esc(x.name)+'<small>'+labels.join(' · ')+'</small></span><strong>'+esc(x.qty)+'</strong></button>'+
    btn('editLine',cost,i,'linePrice')+'</div>'
  }
  const groups=view.groups.map(group=>
   (group.title?'<h2 class="storeTitle">'+group.title+' <span>'+group.subtotal+'</span></h2>':'')+
   group.sections.map(({name:section,items:rows})=>{
   const total=rows.reduce((n,x)=>n+(x.price||0),0),missing=rows.filter(x=>x.price===null).length;
   const count=remainingOnly?rows.length+(rows.length===1?' vare':' varer'):rows.filter(x=>x.done).length+' / '+rows.length;
   return '<h3>'+esc(section)+'<small>'+count+
    (missing===rows.length?'':' · '+money(total)+(missing?' + ?':''))+'</small></h3>'+rows.map(line).join('')
  }).join('')).join('');
  const stock=week.items.filter(x=>x.stock);
  body.innerHTML='<div class="shopHead"><b>'+done+' af '+items.length+' i kurven</b><span>'+
   (week.rows.some(r=>r.proposal)?'Foreløbig · Forslag er medregnet':'Ugens indkøb')+'</span></div>'+
   (remainingOnly?'<div class="tripSummary"><b>Mangler '+(items.length-done)+'</b><span>I kurven · '+money(week.shopping.budget.cart)+
     (week.shopping.budget.cartMissing?' + '+week.shopping.budget.cartMissing+' uden pris':'')+'</span></div>'+comparisonPanel(view):
   budgetPanel()+comparisonPanel(view)+marketBar()+'<div class="shopTools">'+btn('pantry','Basisvarer · '+week.shopping.staples.length)+btn('budget','Budget')+btn('addStaple','+ Vare','','weekPrimary')+'</div>'+
   (warnings.length?'<p class="weekWarning"><b>Mangler ingredienser</b> '+warnings.join(' / ')+'</p>':'')+
   (assumed.length?'<p class="weekWarning"><b>Ubesvaret · regnet med</b> '+assumed.join(' / ')+'</p>':'')+
   '<p class="weekLead">Tryk på varen for at lægge den i kurven. Tryk på prisen for at rette beløb, afdeling eller lagerstatus.</p>')+
   '<div id="groceries">'+(groups||'<p class="weekLead">'+(remainingOnly?'Ingen varer tilbage på listen.':'Ingen varer mangler. Tilføj en basisvare eller vælg ugens retter.')+'</p>')+
   (!remainingOnly&&stock.length?'<h3>Har hjemme <small>Tæller ikke med</small></h3>'+stock.map(line).join(''):'')+'</div>'+
   (remainingOnly?'':'<p class="weekLead">Hele varer rundes op efter sammenlægning. Tjek varer uden mængde. Skøn bygger på butikspriser eller dine egne priser. Besparelsen gælder kun varer med to priser og er før transport.</p>');
  actions.innerHTML=btn('remaining',remainingOnly?'Vis alle':'Kun mangler')+(visibleItems().length?btn('copy',remainingOnly?'Kopiér':'Kopiér liste','','weekPrimary'):'')
 }
 function shopForm(html,save,remove=false){
  body.innerHTML='<div id="planForm">'+html+'</div>';
  by('planForm').oninput=()=>{dirty=true};
  actions.innerHTML=(remove?btn('deleteStaple','Fjern'):'')+btn('shopCancel','Annuller')+btn(save,'Gem','','weekPrimary')
 }
 function budget(){
  const b=week.shopping.budget;
  shopForm('<h2>Ugebudget</h2><p>Gælder hele indkøbslisten, også basisvarer. Uger med eget beløb beholder det.</p>'+
   '<label>Gælder for<select id="budgetScope"><option value="default">Standard for alle uger</option><option value="week">Kun uge '+weekNo(from)+'</option></select></label>'+
   '<label>Beløb i kr.<input id="budgetAmount" inputmode="decimal" placeholder="Intet beløb"></label>'+
   '<p id="budgetHelp"></p><p>Standard · '+money(b.standard)+'<br>Denne uges eget beløb · '+money(b.override)+'</p>','saveBudget');
  const scope=by('budgetScope');
  scope.value=b.override===null?'default':'week';
  scope.onchange=()=>{
   const personal=scope.value==='week';
   by('budgetAmount').value=priceInput(personal?b.override:b.standard);
   by('budgetHelp').textContent=personal?'Ryd feltet for at bruge standardbeløbet.':'Ryd feltet for at fjerne standardbeløbet.'
  };
  scope.onchange()
 }
 function pantry(){
  const staples=week.shopping.staples;
  body.innerHTML='<div class="strategyBar"><b>Fælles basisvarer</b>'+btn('addStaple','+ Vare','','weekPrimary')+'</div>'+
   '<p class="weekLead">Gem de ting, I ofte køber. Vælg Mangler for at få varen med i den viste uge. Lagerstatus og køb gælder én uge ad gangen.</p>'+
   (staples.map((x,i)=>{
    const line=week.items.find(r=>r.staple===x.id);
    const status=!line?'Ikke på listen':line.stock?'Har hjemme':line.done?'Købt':'Mangler';
    return '<div class="pantryRow"><div><b>'+esc(x.name)+'</b><small>'+stapleQty(x)+(x.repeat?' · Hver uge':'')+
     (x.price===null?'':' · '+money(x.price))+'</small><small>'+status+'</small></div>'+
     (line?btn('editLine','Status',week.items.indexOf(line)):btn('need','Mangler',i))+btn('editStaple','Ret',i)+'</div>'
   }).join('')||'<p>Ingen basisvarer endnu. Start fx med mælk, kaffe eller toiletpapir.</p>');
  actions.innerHTML=btn('shop','Til indkøb')
 }
 function stapleForm(){
  const x=week.shopping.staples[editing]||{name:'',quantity:1,unit:'stk',section:'',price:null,repeat:false};
  shopForm('<h2>'+(x.id?'Ret basisvare':'Tilføj basisvare')+'</h2>'+
   '<p>Basisvarer lægges oven i opskrifternes mængder. Nye varer kommer med i uge '+weekNo(from)+' og gemmes under Basisvarer.</p>'+
   '<label>Vare<input id="stapleName" maxlength="70" placeholder="Fx mælk"></label>'+
   '<div class="stapleQty"><label>Antal<input id="stapleCount" inputmode="numeric" maxlength="5"></label>'+
   '<label>Enhed<select id="stapleUnit">'+week.shopping.units.map(u=>'<option>'+u+'</option>').join('')+'</select></label></div>'+
   '<label>Afdeling<select id="stapleSection">'+sectionOptions()+'</select></label>'+
   '<label>Pris for hele mængden i kr. · valgfrit<input id="staplePrice" inputmode="decimal"></label>'+
   '<label>Gentag<select id="stapleRepeat"><option value="no">Kun når vi mangler</option><option value="yes">Hver uge</option></select></label>',
   'saveStaple',!!x.id);
  for(const [key,value] of Object.entries({Name:x.name,Count:x.quantity,Unit:x.unit,Section:x.section,Price:priceInput(x.price),Repeat:x.repeat?'yes':'no'}))
   by('staple'+key).value=value
 }
 function editLine(){
  const x=week.items[editing];
  shopForm('<h2>'+esc(x.name)+' · '+esc(x.qty)+'</h2>'+
   [x.quote,x.alternative].filter(Boolean).map(quoteDetail).join('')+
   '<label>Status for hele mængden<select id="lineStock"><option value="need">Mangler</option><option value="done">Købt</option><option value="stock">Har hjemme</option></select></label>'+
   '<label>Samlet pris i kr.<input id="lineAmount" inputmode="decimal" placeholder="'+(x.estimate===null?'Ukendt':'Ca. '+money(x.estimate))+'"></label>'+
   '<label>Afdeling<select id="lineSection">'+sectionOptions()+'</select></label>'+
   '<p>Prisen gælder hele linjen i denne uge. Køb kan bruges som skøn for samme mængde i senere uger. Har hjemme tæller ikke med.</p>','saveLine');
  by('lineStock').value=x.stock?'stock':x.done?'done':'need';
  by('lineAmount').value=priceInput(x.entered);
  by('lineSection').value=x.customSection
 }
 function shoppingAction(act,n,b){
  if(act==='groupStores'){byStore=!byStore;draw();return}
  if(act==='remaining'){remainingOnly=!remainingOnly;sheet.scrollTop=0;draw();return}
  const s=week.shopping,openForm=(page,index)=>{
   editing=index;tab=page;sheet.scrollTop=0;draw()
  };
  if(act==='openMarket'){marketBack=tab;openForm('market',null)}
  if(act==='useIdea'){
   if(dirty)return note('Gem indkøbsdagen og butikkerne først.');
   write('offerIdea',{idea:JSON.stringify(s.market.ideas[n])},'Tilføjet til ugeforslaget','menus')
  }
  if(act==='saveMarket'){
   const trip=by('tripDate');
   if(!trip.value||!trip.checkValidity())return note('Vælg en dag i ugen eller ugen før.');
   write('market',{rev:s.rev,trip:trip.value,stores:by('tripStores').value.split(','),deals:by('tripDeals').value==='yes'},'Indkøbsdag og tilbud gemt',marketBack)
  }
  if(['addStaple','editStaple','editLine'].includes(act))shopBack=tab;
  if(act==='addStaple'||act==='editStaple')openForm('staple',act==='addStaple'?-1:n);
  if(act==='editLine')openForm('line',n);
  if(act==='shopCancel')cancelForm()
  if(act==='need')write('need',{id:s.staples[n].id,pantryRev:s.pantryRev},'Vare tilføjet');
  if(act==='deleteStaple'){b.dataset.week='removeStaple';b.textContent='Fjern fra alle uger?'}
  if(act==='removeStaple')write('deleteStaple',{id:s.staples[editing].id,rev:s.pantryRev},'Basisvare fjernet','pantry');
  if(act==='saveBudget'){
   const limit=readMoney('budgetAmount'),standard=by('budgetScope').value==='default';
   if(Number.isNaN(limit))return note('Tjek beløbet. Brug fx 1200 eller 45,50.');
   write(standard?'defaultBudget':'budget',{limit,rev:standard?s.pantryRev:s.rev},'Budget gemt','shop')
  }
  if(act==='saveLine'){
   const price=readMoney('lineAmount'),state=by('lineStock').value;
   if(Number.isNaN(price))return note('Skriv en pris i kr. med højst to decimaler.');
   write('line',{id:week.items[editing].id,rev:s.rev,pantryRev:s.pantryRev,price,stock:state==='stock',done:state==='done',
    section:by('lineSection').value},'Vare gemt','shop')
  }
  if(act==='saveStaple'){
   const x=s.staples[editing],name=by('stapleName').value.trim(),price=readMoney('staplePrice'),quantity=Number(by('stapleCount').value);
   if(!name||Number.isNaN(price)||!Number.isInteger(quantity)||quantity<=0||quantity>10000)return note('Tjek navn, antal og pris.');
   write('staple',{rev:s.pantryRev,id:x?x.id:0,name,quantity,unit:by('stapleUnit').value,
    section:by('stapleSection').value,price,repeat:by('stapleRepeat').value==='yes'},'Basisvare gemt','shop')
  }
 }
 async function copyList(){
  const b=week.shopping.budget,view=tripView(),lines=[];
  for(const group of view.groups){
   if(group.title)lines.push(group.title+' · '+group.subtotal);
   for(const {name,items} of group.sections)lines.push(name,...items.map(x=>(x.done?'☑ ':'☐ ')+[x.qty,x.name].filter(Boolean).join(' ')+
    (x.price===null?'':' · '+(x.entered===null?'ca. ':'')+money(x.price))+(x.quote&&x.entered===null?' · '+quoteText(x.quote):x.store?' · '+x.store:'')),'')
  }
  const warnings=[...body.querySelectorAll('.weekWarning')].map(e=>e.textContent);
  const value=['Indkøb · '+by('editorDay').textContent,body.querySelector('.shopHead span').textContent,
   'Indkøb '+compact(week.shopping.market.date)+' · '+week.shopping.market.stores.join(' og '),
   'Hele listen · varer med pris · '+money(b.total)+' · '+b.missing+' uden pris'+(b.estimated?' · '+b.estimated+' med skøn':''),
   ...(b.limit===null?[]:['Budget · '+money(b.limit)+' · '+budgetText(b)]),...comparisonRows(view).map(row=>row.join(' · ')),...warnings,'',...lines].join('\n');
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
  by('planForm').oninput=()=>{dirty=true};
  actions.innerHTML=btn('discard','Annuller')+btn(tab==='taste'?'saveTaste':'saveSettings','Gem','','weekPrimary')
 }
 function preferences(){
  const pref=week.preferences[profile];
  body.innerHTML='<div class="routineNames">'+people.map((k,i)=>btn('member',who(i),i,i===profile?'weekPrimary':'')).join('')+'</div>'+
   '<div id="planForm"><h2>Mad til '+who(profile)+'</h2>'+
   '<label>Foretrukne retter<select id="tasteFocus"><option value="none">Ingen særlig prioritet</option><option value="protein">Proteinrige retter</option><option value="light">Færre kalorier</option></select></label>'+
   '<p>Vi sammenligner beregnet protein og kcal pr. portion. Mangler der tal, får retten ingen fordel for protein eller kalorier.</p>'+
   '<label>Hvede<select id="tasteWheat"><option value="any">Ingen særlig prioritet</option><option value="less">Mindre hvede · brioche er ok</option></select></label>'+
   '<p>Med mindre hvede vælger vi helst majstortillas og foreslår at springe brød som tilbehør over. Retter med hvede er stadig mulige.</p>'+
   '<p>Skriv retter, køkkener eller råvarer med komma imellem. Brug fx laks, italiensk, linser.</p>'+
   '<label>Spiser gerne<input id="likes" maxlength="240" placeholder="Giv disse retter forrang"></label>'+
   '<label>Helst ikke<input id="dislikes" maxlength="240" placeholder="Vælg helst noget andet"></label>'+
   '<label>Undgå i forslag<input id="avoid" maxlength="240" placeholder="Udelad ved match, også når svar mangler"></label>'+
   '<p>Vi leder efter ordene i navn, ingredienser, kategori og køkken. Tjek selv allergener. Gemte menuer ændres ikke.</p></div>';
  by('tasteFocus').value=pref.focus;by('tasteWheat').value=pref.wheat?'less':'any';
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
  by('routineForm').oninput=()=>{dirty=true};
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
  if(['answers','menus','shop','pantry','budget','routine','taste','settings','member','earlier','later'].includes(act)){
   if(dirty)return note('Gem eller annullér ændringerne først.');
   editing=null;sheet.scrollTop=0;
   if(act==='earlier'||act==='later'){
    from+=(act==='earlier'?-7:7)*D;week=null;body.replaceChildren();actions.replaceChildren();refresh();return
   }
   if(act==='member')profile=n;else tab=act;
   if(act==='shop')remainingOnly=false;
   draw();return
  }
  if(act==='answer'||act==='fill')answer(n,act==='fill');
  if(act==='saveAnswers')saveAnswers();
  if(act==='discard')cancelForm()
  if(act==='saveTaste')write('taste',{person:profile,rev:week.preferences[profile].rev,likes:by('likes').value.trim(),
   focus:by('tasteFocus').value,wheat:by('tasteWheat').value==='less',
   dislikes:by('dislikes').value.trim(),avoid:by('avoid').value.trim()},'Madpræferencer gemt');
  if(act==='saveSettings')write('strategy',{rev:week.strategy.rev,mode:by('planMode').value,
   minutes:+by('quickLimit').value,leftovers:by('planLeftovers').value==='yes'},'Indstillinger gemt');
  if(act==='lock')write('lock',{day:n},week.rows[n].locked?'Retten er låst op':'Retten er låst');
  if(act==='replan'){b.textContent='Erstat ulåste forslag?';b.dataset.week='confirmPlan'}
  if(act==='confirmPlan')write('replan',{},'Nye forslag klar');
  if(act==='generate')write('generate',{},'Ugeforslag klar');
  if(act==='swap')write('swap',{day:n},'Retten er skiftet');
  if(act==='approve')write('approve',{choices:week.rows.map(r=>r.proposal?{id:r.proposal,rev:r.recipe.rev,chef:r.chef}:null)},'Ugeplan gemt');
  shoppingAction(act,n,b);
  if(act==='check'){const item=week.items[n];write('check',{id:item.id,done:!item.done},'')}
  if(act==='copy')copyList();
  if(act==='edit'||act==='add'){editing=act==='add'?week.routines[profile].items.length:n;draw()}
  if(act==='cancelEdit')cancelForm()
  if(act==='saveRoutine')saveRoutine(false);
  if(act==='remove'){b.textContent='Bekræft fjernelse';b.dataset.week='confirmRemove'}
  if(act==='confirmRemove')saveRoutine(true)
 });
 setInterval(()=>{if(!document.hidden&&weekOpen()&&!loading)refresh('',true)},10000);
 return {prompt,close}
})();
