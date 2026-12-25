'use strict';
const by=id=>document.getElementById(id),people=['__KEY0__','__KEY1__','__KEY2__','__KEY3__'],chefs={__KEY0__:'__NAME0__',__KEY1__:'__NAME1__',__KEY2__:'__NAME2__',__KEY3__:'__NAME3__',takeaway:'Takeaway',ude:'Spise ude','':'Ikke valgt'},states=['Uvist','Hjemme','Ude'];
const bg=['#b5dfd0','#f4c2b1','#c4d6f1','#f8da92'],shirts=['#20655f','#973f4a','#385486','#b65b2d'];
const arrow='<svg class="arrow" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const food='<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M5 5v9a6 6 0 0012 0V5M11 5v30M31 35V5q-8 5-7 18h7"/></svg>';
const missingCook='<svg class="missingCook" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M5 18v-3a5 5 0 0 1 1-10 7 7 0 0 1 12 0 5 5 0 0 1 1 10v3zM5 19.5h14V21q0 1-1 1H6q-1 0-1-1Z"/><path d="M9.3 8a2.8 2.8 0 1 1 4.1 2.5Q12 11 12 12.5M12 15.4v.1" fill="none" stroke="var(--hat-ink,#282521)" stroke-width="2.1" stroke-linecap="round"/></svg>';
const needsCook=day=>ready&&online&&!day.cook&&day.home!=='2222';
let previousCooks=[],reminderHour=-1,regular=[],nextAttendance=null;
const weekOpen=()=>!by('weekly').hidden;
let pix={};const portraits={};
function avatar(i,size){if(portraits[people[i]])return '<span class="avatar '+(size||'')+'"><img alt="" src="'+portraits[people[i]]+'"></span>';
 const hair=['<path d="M21 43Q14 15 38 14Q50 4 69 14Q83 20 78 44L71 37 67 28Q41 36 29 30L26 43Z" fill="#624634"/>','<path d="M21 46Q13 11 49 9Q85 9 79 46Q61 41 52 24Q41 40 21 46" fill="#8d512e"/>','<path d="M21 44Q14 30 23 23Q20 11 35 13Q44 2 54 11Q69 4 73 19Q86 18 77 44L71 34Q59 39 52 31Q43 39 30 34L26 44Z" fill="#543328"/>','<path d="M21 46Q13 12 46 12Q66 9 77 28L74 44 66 29Q52 39 26 35L25 46" fill="#82512b"/><path d="M18 32Q18 7 48 7Q74 7 77 28L71 31Z" fill="#315a65"/><path d="M16 32Q53 19 90 30Q87 37 67 34Z" fill="#174049"/>'][i];
 return '<span class="avatar '+(size||'')+'" aria-hidden="true" style="background:'+bg[i]+'"><svg viewBox="0 0 100 100">'+(i===1?'<rect x="17" y="12" width="66" height="77" rx="31" fill="#8d512e"/>':'')+'<path d="M8 106Q11 75 50 75T92 106" fill="'+shirts[i]+'"/><rect x="41" y="60" width="18" height="23" rx="8" fill="#e49c75"/><g fill="#f3bd91"><circle cx="25" cy="48" r="7"/><circle cx="75" cy="48" r="7"/><rect x="24" y="17" width="52" height="57" rx="25"/></g>'+hair+'<g fill="#2c3435"><circle cx="39" cy="47" r="2.7"/><circle cx="61" cy="47" r="2.7"/></g><g stroke="#633728" stroke-linecap="round" fill="none" stroke-width="2.5"><path d="M43 59q7 6 14 0"/>'+(i===0?'<circle cx="39" cy="47" r="8"/><circle cx="61" cy="47" r="8"/><path d="M47 46h6"/>':'')+'</g></svg></span>';
}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
const D=86400000;
const weekdays=['Mandag','Tirsdag','Onsdag','Torsdag','Fredag','Lørdag','Søndag'], short=weekdays.map(x=>x.slice(0,3));
const iso=ms=>new Date(ms).toISOString().slice(0,10),index=ms=>(new Date(ms).getUTCDay()+6)%7,weekNo=m=>1+Math.floor((m+3*D-Date.UTC(new Date(m+3*D).getUTCFullYear(),0,1))/(D*7));
function desc(ms){return weekdays[index(ms)]+' '+new Date(ms).toLocaleDateString('da-DK',{timeZone:'UTC',day:'numeric',month:'long'})}
let today=0,monday=0,offset=0,person=-1,view='home',data={},ready=false,online=false,draft=null,saving=false,serial=0,toastTimer,backTimer,lastStart=0;
// Home rolls forward every day. The planner still pages through ISO weeks.
const start=()=>view==='home'?today:monday+offset*7*D;
const getDay=k=>data[k]||{date:k,rev:0,cook:'',home:'0000',menu:''};
const count=(a,c)=>a.home.split('').filter(x=>x===c).length;
function diners(a){const n=count(a,'1'),miss=count(a,'0');return miss===4?'Ubesvaret':n+' hjemme'+(miss?' · '+miss+' ?':'')}
function toast(s){by('notice').textContent=s;by('notice').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>by('notice').hidden=true,3500)}
function clock(){
 const p=clockParts(),time=p.hour+':'+p.minute;
 if(by('clock').textContent!==time)by('clock').textContent=time;
 dashboardTheme.tick(time,p);
 const t=Date.UTC(+p.year,+p.month-1,+p.day);
 if(t!==today){today=t;monday=t-D*index(t);by('date').textContent=desc(t);if(!draft&&!weekOpen())show('home')}
 if(reminderHour!==+p.hour){reminderHour=+p.hour;if(ready&&view==='home')render()}
}
const replyIcons = [
 '<path d="M3.5 10 12 3l8.5 7v11h-6v-7h-5v7h-6z"/>',
 '<circle cx="16" cy="3.6" r="2.35" fill="currentColor" stroke="none"/><path d="m5 10 3.2-3.5L13 8l3.6 4H21M13 8l-3.5 6 6 2.4L17 22M10 13l-3 5H2"/>'
].map(shape=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+shape+'</svg>');
function renderMembers(day){
 const panel=by('people');
 if(!panel.children.length){
  panel.innerHTML=people.map((k,i)=>{
   const buttons=['Hjemme','Ude'].map((label,j)=>'<button data-do="reply" data-val="'+i+'" data-answer="'+(j+1)+'" aria-label="'+chefs[k]+' · '+label.toLowerCase()+' til aftensmad">'+replyIcons[j]+label+'</button>').join('');
   return '<div class="member"><button class="who" data-do="profile" data-val="'+i+'">'+avatar(i)+chefs[k]+'</button><button class="upcoming" data-agenda="'+i+'"></button><div class="replies">'+buttons+'</div></div>'
  }).join('')
 }
 for(const b of panel.querySelectorAll('[data-answer]')){
  b.disabled=!ready||!online||saving;
  b.setAttribute('aria-pressed',String(day.home[b.dataset.val]===b.dataset.answer))
 }
}
by('people').addEventListener('click',e=>{
 const button=e.target.closest('button[data-agenda]');
 if(button)openCalendar(Number(button.dataset.agenda))
});
function replyToday(i,answer){
 if(!ready||!online||saving||draft||view!=='home')return;
 const day=getDay(iso(today)),value=day.home[i]===answer?'0':answer;
 const updated=Object.assign({},day,{home:day.home.slice(0,i)+value+day.home.slice(i+1)});
 saving=true;serial++;renderMembers(day);
 request(updated,(status,r)=>{
  saving=false;
  if(status===200&&r.day&&r.day.date===day.date){
   if(day.date===iso(today))data[day.date]=r.day;
   toast(chefs[people[i]]+' · '+states[+value]+(day.cook===people[i]&&!r.day.cook?' · Vælg ny kok':''));
  }else{
   connect(false);
   toast(status===409?'Planen er ændret. Tjek den og svar igen.':r.error||'Svar ikke bekræftet. Tjek forbindelsen.')
  }
  render();readPlan()
 })
}
function renderSupper(a,who){
 renderMembers(a);
 const title=!ready?'Henter plan…':!a.cook?(a.home==='2222'?'Ingen spiser hjemme':'Hvem laver mad?'):who>=0?chefs[a.cook]+' laver mad':chefs[a.cook];
 const menu=a.menu||a.proposalLabel?'<small class="cut dish">'+esc(a.menu||a.proposalLabel)+'</small>':'';
 const summary=!online?'Afventer forbindelse':diners(a).replace('Ubesvaret','4 mangler svar').replace(' ?',' mangler svar');
 by('meal').innerHTML=(who>=0?avatar(who,'mid'):food)+'<span class="grow"><span class="label">Aftensmad i dag</span><strong class="cut">'+title+'</strong>'+menu+'<small class="cut">'+summary+'</small></span>'+arrow;
 by('todayWheel').hidden=!needsCook(a);
 if(by('weeklyPrompt'))weekPlanner.prompt();
 if(ready&&online)by('meal').querySelector('.label').textContent=a.poll?'Stem om aftensmaden · '+a.poll.votes.filter(v=>v>=0).length+'/4':dinnerReminder(a,reminderHour);
 const t=by('tomorrow'),next=getDay(iso(today+D)),known=ready&&online;
 t.disabled=saving;
 t.classList.toggle('missing',needsCook(next));
 t.textContent='I morgen · '+(!known?'Afventer madplan':next.poll?'Afstemning i gang':next.proposalLabel||(!next.cook?(next.home==='2222'?'Ingen hjemme':'Vælg en madansvarlig'):chefs[next.cook]+(next.menu?' · '+next.menu:'')))
}
function render(){
 const base=start();
 if(view==='home'){
  const a=getDay(iso(today)),who=people.indexOf(a.cook);
  const weeks=weekNo(monday)+(today===monday?'':'–'+weekNo(monday+7*D));
  by('week').innerHTML='<button data-do="plan" id="wn" title="Åbn madplan for denne uge">Uge '+weeks+'</button>'+Array.from({length:7},(_,i)=>{
   const t=base+i*D;
   const state=i===0?'class="day today" aria-current="date"':'class="day"';
   const day=getDay(iso(t)),cook=people.indexOf(day.cook),missing=needsCook(day);
   const icon=cook>=0?avatar(cook):missing?missingCook:'';
   const note=cook>=0?chefs[day.cook]+' laver mad':missing?'Mangler madansvarlig':'';
   const hint=note?' title="'+note+'" aria-description="'+note+'"':'';
   return '<button '+state+' data-do="edit" data-val="'+i+'" aria-label="'+desc(t)+'"'+hint+'>'+short[index(t)]+'<strong>'+new Date(t).getUTCDate()+'</strong>'+icon+'</button>'
  }).join('');
  renderSupper(a,who);
 }else{
   const days=weekdays.map((_,i)=>getDay(iso(base+i*D))),wn=weekNo(base);
   const first=new Date(base),end=new Date(base+D*6),dates=first.toLocaleDateString('da-DK',{day:'numeric',month:'short',timeZone:'UTC'})+' – '+end.toLocaleDateString('da-DK',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
   let n=person>=0?days.filter(a=>a.cook===people[person]).length:0;
   by('person').innerHTML=(person>=0?avatar(person,'mid'):'')+'<div><h1>'+(person<0?'Madplan':chefs[people[person]])+'</h1><small class="sub">'+(person>=0?(n===1?'1 maddag':n+' maddage')+' · ':'')+dates+'</small></div>';
   if(person>=0)by("person").insertAdjacentHTML("beforeend",'<button id="profileCal">Kalender</button>');by('weektitle').textContent='Uge '+wn;
   by('routineOpen').hidden=by('tasteOpen').hidden=person<0;
   by('weeklyOpen').textContent=person<0?'Ugeplan og indkøb':'Ugeplan';
   by('rows').innerHTML=days.map((a,i)=>{
    const t=base+i*D,day=new Date(t),j=people.indexOf(a.cook),mine=person>=0&&j===person;
    const icon=needsCook(a)?missingCook:j>=0?avatar(j,'sm'):'';
    if(a.poll)a=Object.assign({},a,{menu:'Afstemning i gang'});
    return '<button class="row '+((person>=0?mine:t===today)?'focus':'')+'" data-do="edit" data-val="'+i+'"><span class="when">'+short[i]+'<small>'+day.getUTCDate()+'/'+(day.getUTCMonth()+1)+'</small></span><span class="chef flex '+(!a.cook?'empty':'')+'">'+icon+(mine?'Din tur':chefs[a.cook])+'</span><span class="menu cut grow">'+esc(a.menu||a.proposalLabel||'—')+'</span><span class="meta">'+(person>=0?states[+a.home[person]]:diners(a))+'</span>'+arrow+'</button>'
   }).join('');
   if(person>=0&&regular[person])for(const entry of regular[person].items){
    const row=by('rows').children[entry.day],note=document.createElement('small');
    note.className='routineNote cut';note.textContent=[entry.name,entry.start].filter(Boolean).join(' ');
    row.querySelector('.menu').append(note)
   }
 }
}
function show(to,i,off){
 cancelMealRequest();
 view=to;person=i==null?-1:i;offset=off||0;const home=to==='home';
 by('home').hidden=!home;by('plan').hidden=home;by('plantab').className=home?'':'on';by('daytab').className=home?'on':'';
 if(lastStart!==start()){ready=false;data={}}
 render();if(home){sun();by('home').dispatchEvent(new Event('showhome'))}readPlan();
}
function request(a,done,from=start()){
 const x=new XMLHttpRequest();x.open(a?'POST':'GET','/familie/madplan'+(a?'':'?from='+iso(from)));x.timeout=7000;
 x.setRequestHeader('X-Familie','1');if(a)x.setRequestHeader('Content-Type','application/json');
 x.onloadend=()=>{let b={};try{b=JSON.parse(x.responseText)}catch(e){} done(x.status,b)};x.send(a?JSON.stringify(a):null)
}
function connect(ok){online=!!ok;by('status').className=ok?'':'bad';by('status').textContent=ok?'Forbundet':'Ingen forbindelse'}
// A tap can arrive before the first response for a newly selected week.
let loadingStart=null,pendingMeal=null;
function cancelMealRequest(){
 if(!pendingMeal)return false;
 pendingMeal.button.removeAttribute('aria-busy');
 pendingMeal=null;
 by('notice').hidden=true;
 return true
}
function requestMeal(button,i,poll){
 if(!ready||!online){
  pendingMeal={button,i,poll};
  button.setAttribute('aria-busy','true');
  toast('Henter madplan…');
  clearTimeout(toastTimer);
  if(loadingStart!==start())readPlan();
  return
 }
 edit(i);
 if(poll&&draft?.poll)cookbook.open('poll')
}
function readPlan(){
 if(saving)return;
 const s=++serial,b=start(),wasOnline=online;
 loadingStart=b;
 request(null,(status,r)=>{
  if(s!==serial||b!==start())return;
  loadingStart=null;
  const meal=pendingMeal;
  cancelMealRequest();
  connect(status===200&&r&&r.days);
  if(!online){render();if(meal)toast('Ingen forbindelse til madplanen · Prøv igen');return}
  const changed=!ready||!wasOnline||lastStart!==b||JSON.stringify(data)!==JSON.stringify(r.days)||JSON.stringify(previousCooks)!==JSON.stringify(r.previous||[]);
  const updated=JSON.stringify(regular)!==JSON.stringify(r.routines||[])||JSON.stringify(nextAttendance)!==JSON.stringify(r.upcoming||null);
  regular=r.routines||[];nextAttendance=r.upcoming||null;
  previousCooks=r.previous||[];
  ready=true;data=r.days;lastStart=b;if(changed||updated)render()
  if(draft){refreshCookHelp();cookbook.sync()}
  if(meal&&!draft&&!weekOpen()&&!document.hidden)requestMeal(meal.button,meal.i,meal.poll);
  checkWheelRequest()
 },b)
}
by('menu').addEventListener('input',()=>{if(draft)delete draft.selectedRecipe});
function drawOptions(){
 const cook=people.indexOf(draft.cook);
 if(cook>=0&&draft.home[cook]==='2'){draft.cook='';toast('Kokken er ude · Vælg en ny')}
 refreshCookHelp();
 const choose=(k,i)=>'<button '+(draft.home[i]==='2'?'disabled ':'')+'data-do="cook" data-val="'+k+'" class="'+(i>=0?'pick':'opt')+(draft.cook===k?' active':'')+'" aria-pressed="'+(draft.cook===k)+'">'+(i>=0?avatar(i,'sm'):'')+chefs[k]+'</button>';
 by('picks').innerHTML=people.map(choose).join('');by('others').innerHTML=['','takeaway','ude'].map(k=>choose(k,-1)).join('');
 by('attendance').innerHTML=people.map((k,i)=>'<button class="answer a'+draft.home[i]+'" data-do="answer" data-val="'+i+'"><b>'+chefs[k]+'</b> <span>'+states[+draft.home[i]]+'</span></button>').join('');
}
let originalMeal;
function edit(i){
 if(!ready||!online){toast('Venter på forbindelse til madplanen');readPlan();return}
 let t=start()+i*D;draft=Object.assign({},getDay(iso(t)));
 originalMeal={...draft};cookbook.begin();
 by('menu').placeholder=draft.proposalLabel||'Skriv en ret';
 by('editorDay').textContent=desc(t);by('menu').value=draft.menu;by('error').textContent='';by('save').disabled=false;
 drawOptions();by('overlay').hidden=false;document.body.style.overflow='hidden';document.querySelector('.sheet').scrollTop=0;by('notice').hidden=true
}
function finishMeal(){
 by('overlay').hidden=true;document.body.style.overflow='';draft=null;clock();readPlan()
}
function mealNavigation(nested){
 const button=by('overlay').querySelector('.close');
 button.setAttribute('aria-label',nested?'Tilbage':'Luk');
 button.querySelector('path').setAttribute('d',nested?'M15 5l-7 7 7 7':'M5 5l14 14M19 5 5 19')
}
function closeSheet(){
 if(saving||discardOpen())return;
 if(weekOpen()){weekPlanner.close();return}
 if(!draft)return;
 if(!by('book').hidden){cookbook.back();return}
 if(!by('wheel').hidden){leaveWheel();return}
 const changed=draft.cook!==originalMeal.cook||draft.home!==originalMeal.home||by('menu').value.trim()!==originalMeal.menu;
 confirmDiscard(changed||cookbook.dirty(),()=>{
  finishMeal()
 })
}
function save(){
 if(!draft||saving||by('save').disabled)return;
 draft.menu=by('menu').value.trim();saving=true;serial++;by('save').disabled=true;by('save').textContent='Gemmer…';
 request(draft,(status,r)=>{
   saving=false;by('save').disabled=false;by('save').textContent='Gem';
   if(status===200&&r.day){data[r.day.date]=r.day;render();finishMeal();toast('Madplan gemt');return}
   if(status===409){by('save').disabled=true;readPlan()}
   by('error').textContent=r.error||'Kunne ikke bekræfte ændringen. Tjek forbindelsen.';if(!status)connect(false);
 })
}
function ping(tap){
 const tv=window.familieTv&&!document.hidden;
 const x=new XMLHttpRequest();x.open('GET','/familie/puls?v=overview82&tap='+(tap||'')+(tv?'&tv=1':''));x.timeout=5000;
 x.onload=()=>{
   if(x.responseText==='reload'&&!draft&&!weekOpen()&&!saving&&!busy)location.reload();
   if(tv&&x.responseText==='wheel')requestTvWheel();
   if(tv&&x.responseText==='birdcam'&&!document.hidden){
     wheelDeadline=0;
     if(!by('wakeHub').hidden)by('wakeHub').click();
     const bird=by('birdPanel');
     if(by('gardenPanel')?.open)by('gardenPanel').close();
     if(bird&&!bird.open)by('birdOpen').click()
   }
   if(x.getResponseHeader('X-Familie-Display')==='hub')enablePhotoFrame()
 };
 x.send()
}
function autoHome(){clearTimeout(backTimer);if(Math.max(innerWidth,innerHeight)>850&&innerWidth>innerHeight)backTimer=setTimeout(()=>{if(!draft&&!weekOpen()&&!saving&&view!=='home')show('home')},90000)}
document.addEventListener('touchstart',()=>{autoHome()},{passive:true});
document.addEventListener('click',cancelMealRequest,true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')cancelMealRequest()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(draft||weekOpen())&&!saving)closeSheet()});
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-do]');if(!b||saving)return;
 const a=b.dataset.do,v=b.dataset.val;autoHome();
 if((draft||weekOpen())&&!by('overlay').contains(b))return;
 if(a==='home'||a==='plan')show(a);
 if(a==='profile')show('plan',+v);
  if(a==='reply')replyToday(+v,b.dataset.answer);
 if(a==='next'||a==='prev'||a==='reset')show('plan',person,a==='reset'?0:Math.min(260,Math.max(-260,offset+(a==='next'?1:-1))));
 if(a==='edit'||a==='today'||a==='tomorrow')requestMeal(b,a==='edit'?+v:a==='tomorrow'?1:0,a!=='edit');
 if(a==='cancel')closeSheet();
 if(a==='cook'){draft.cook=v;drawOptions()}
 if(a==='answer'){const j=+v;draft.home=draft.home.slice(0,j)+((+draft.home[j]+1)%3)+draft.home.slice(j+1);drawOptions()}
 if(a==='save')save();
});
function sun(){
 const s=by("land");if(!s.clientHeight)return;
 Array.prototype.forEach.call(s.querySelectorAll("ellipse"),e=>{
 const r=+e.getAttribute("rx");e.setAttribute("ry",r*(s.clientWidth/1024)/(s.clientHeight/450));e.setAttribute("cy",s.clientWidth/s.clientHeight<3?243:216)
 });
}
new ResizeObserver(sun).observe(by('land'));
window.addEventListener("resize",sun);clock();sun();ping();setInterval(clock,1000);setInterval(()=>{if(!document.hidden)readPlan()},10000);setInterval(()=>ping(),15000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelMealRequest();else{clock();readPlan();ping()}});
const sets=()=>Object.keys(pix).filter(k=>k[0]==='b').sort(), pictureUrl='/familie/fotos';
const photoInterval=60000;
let shown='',busy=false,chooseKey='',viewer='',slideshow=false,imageSeq=0,listing=false,fullTimer,rotateTimer;
const objectURLs={},imageReq={};
function pMessage(s,bad){by('picReport').textContent=s;by('picReport').className=bad?'bad':''}
async function callPhoto(a){
 const id=typeof a==='string',post=typeof a==='object';
 let res=await fetch(pictureUrl+(id?'?id='+encodeURIComponent(a):''),{method:post?'POST':'GET',headers:{'X-Familie':'1',...(post?{'Content-Type':'application/json'}:{})},body:post?JSON.stringify(a):undefined,cache:'no-store'});
 if(res.ok&&id){const blob=await res.blob();if(blob.type.indexOf('image/jpeg')!==0)throw Error('Kunne ikke hente billede');return URL.createObjectURL(blob)}
 const b=await res.json();if(!res.ok)throw Error(b.error||'Billedet kunne ikke gemmes');return b
}
async function imageURL(id){
 if(!pix[id])throw Error('Fotoet er fjernet');
 const key=id+'.'+pix[id].v;
 if(objectURLs[key])return objectURLs[key];
 if(!imageReq[key])imageReq[key]=callPhoto(id).then(src=>{delete imageReq[key];objectURLs[key]=src;return src},err=>{delete imageReq[key];throw err});
 return imageReq[key]
}
function sweep(){
 const keep=new Set(people.concat([shown,viewer]).filter(k=>pix[k]).map(k=>k+'.'+pix[k].v));
 if(!by('pictures').hidden)visibleIDs().forEach(k=>keep.add(k+'.'+pix[k].v));
 Object.keys(objectURLs).forEach(key=>{if(!keep.has(key)){URL.revokeObjectURL(objectURLs[key]);delete objectURLs[key]}})
}
function portraitRefresh(){
 for(const b of by('people').querySelectorAll('.who')){
  const i=+b.dataset.val;b.innerHTML=avatar(i)+chefs[people[i]]
 }
 render();if(draft)drawOptions();if(!by("pictures").hidden)paintGallery()
}
function rotateLater(){clearTimeout(rotateTimer);rotateTimer=setTimeout(()=>{if(!by('lightbox').hidden||document.hidden||view!=='home'){rotateLater();return}const ids=sets();scenery(ids[(ids.indexOf(shown)+1)%ids.length])},photoInterval)}
async function scenery(k){
 const seq=++imageSeq;const im=by('scenery');rotateLater();
 if(!k){shown='';im.hidden=true;im.removeAttribute('src');im.parentNode.classList.remove('photo');sun();sweep();return}
 try{
 const src=await imageURL(k);
 if(seq!==imageSeq||!pix[k])return;
 im.onload=()=>{
   const portrait=im.naturalWidth<im.naturalHeight;
   im.parentNode.classList.toggle('portrait',portrait);
   im.parentNode.style.setProperty('--backdrop',portrait?'url("'+src+'")':'none');
   im.hidden=false;im.parentNode.classList.add('photo')
 };
 im.onerror=()=>{im.hidden=true;im.parentNode.classList.remove('photo')};
 shown=k;if(im.src!==src)im.src=src;sweep()
 }catch(e){if(shown===k)scenery('')}
}
function updateImages(items){
 const prev=pix;pix=items;
 people.forEach((k,i)=>{
 if(!items[k]){if(portraits[k]){delete portraits[k];portraitRefresh()}return}
 if(!prev[k]||prev[k].v!==items[k].v||!portraits[k])imageURL(k).then(src=>{if(pix[k]===items[k]){portraits[k]=src;portraitRefresh()}}).catch(()=>{})
 });
 const ids=sets();
 if(!shown||!items[shown])scenery(ids[0]);if(viewer&&!items[viewer])hidePic();
 if(!by('pictures').hidden)paintGallery();
}
async function refreshImages(){
 if(busy||listing)return;listing=true;
 try{const r=await callPhoto();if(!busy&&JSON.stringify(pix)!==JSON.stringify(r.items))updateImages(r.items)}
 catch(e){if(!by('pictures').hidden)pMessage('Kan ikke hente billedlisten. Prøv igen.',true)}
 finally{listing=false}
}
let gallerySeq=0,pageNo=0;
function visibleIDs(){return sets().slice(pageNo*6,pageNo*6+6)}
by('prevSet').onclick=()=>{pageNo=Math.max(0,pageNo-1);paintGallery()};
by('nextSet').onclick=()=>{pageNo++;paintGallery()};
async function paintGallery(){
 const g=++gallerySeq;
 by('userPictures').innerHTML=people.map((k,i)=>'<div><button class="who" data-pick="'+k+'">'+avatar(i)+chefs[k]+'<small>'+ (pix[k]?'Skift foto':'Vælg foto')+'</small></button>'+(pix[k]?'<button class="removePhoto" data-remove="'+k+'">Fjern</button>':'')+'</div>').join('');
 const total=sets().length,maxPage=Math.max(0,Math.ceil(total/6)-1);
 pageNo=Math.min(pageNo,maxPage);
 by('picPaging').hidden=total<=6;by('picPage').textContent=(pageNo+1)+' / '+(maxPage+1);
 by('prevSet').disabled=!pageNo;by('nextSet').disabled=pageNo>=maxPage;
 const ids=visibleIDs();sweep();by('photosGrid').scrollTop=0;
 by('photosGrid').innerHTML=ids.map(k=>'<div><button style="width:100%" data-preview="'+k+'"><img alt="Baggrund" id="thumb'+k+'"></button><button class="removePhoto" data-remove="'+k+'">Fjern</button></div>').join('');
 for(const k of ids){
   if(g!==gallerySeq||by('pictures').hidden)return;
   try{const u=await imageURL(k);if(g===gallerySeq&&by('thumb'+k))by('thumb'+k).src=u}catch(e){}
 }
}
function selectImages(k){
 if(busy)return;
 chooseKey=k;const f=by('filePick');f.value='';f.multiple=k==='baggrund';f.click()
}
async function jpeg(file,profile){
 const src=URL.createObjectURL(file);
 try{
 const img=await new Promise((ok,fail)=>{let i=new Image();i.onload=()=>ok(i);i.onerror=()=>fail(Error('Formatet understøttes ikke. Vælg JPEG eller PNG.'));i.src=src});
 const w=img.naturalWidth,h=img.naturalHeight,side=Math.min(w,h),sw=profile?side:w,sh=profile?side:h,scale=Math.min(1,(profile?320:1440)/Math.max(sw,sh));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(sw*scale));c.height=Math.max(1,Math.round(sh*scale));const ctx=c.getContext('2d');ctx.fillStyle='#f9f8ef';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,(w-sw)/2,(h-sh)/2,sw,sh,0,0,c.width,c.height);
 for(const q of [.85,.74,.62,.48,.34]){const data=c.toDataURL('image/jpeg',q).split(',')[1];if(data&&data.length<=780000)return data}
 throw Error('Billedet fylder for meget.')
 }finally{URL.revokeObjectURL(src)}
}
async function uploadSelected(files,key){
 if(!files.length||busy)return;
 busy=true;by('addPictures').disabled=true;let done=0,first;
 try{
 for(const f of files){pMessage('Gemmer '+(done+1)+' af '+files.length+' …');
 const a={action:'add',id:key,rev:pix[key]?pix[key].v:0,jpeg:await jpeg(f,key!=='baggrund')};
 const r=await callPhoto(a);if(!first)first=r.id;done++;if(key==="baggrund")pageNo=Math.floor((sets().length)/6);updateImages(r.items)}
 if(key==='baggrund')scenery(first);pMessage(done===1?'Billedet er gemt på din Pi.':done+' billeder er gemt på din Pi.')
 }catch(e){pMessage((done?done+' gemt. ':'')+e.message,true)}
 finally{busy=false;by('addPictures').disabled=false;by('filePick').value='';refreshImages()}
}
by('filePick').onchange=e=>uploadSelected(Array.from(e.target.files),chooseKey);
for(const toggle of by('pictureBox').querySelectorAll('.sectionToggle')){
 const group=by(toggle.getAttribute('aria-controls'));
 toggle.onclick=()=>{
  group.hidden=!group.hidden;
  toggle.setAttribute('aria-expanded',String(!group.hidden));
  if(!group.hidden)toggle.scrollIntoView({block:'start'})
 }
}
by('photosBtn').onclick=()=>{
 if(draft)return;
 by('pictures').hidden=false;by('pictureBox').scrollTop=0;document.body.style.overflow='hidden';pMessage('');paintGallery();refreshImages()
};
function closePictures(){
 if(busy)return;by('pictures').hidden=true;document.body.style.overflow='';gallerySeq++;by('photosGrid').innerHTML='';sweep()
}
by('closePictures').onclick=closePictures;by('addPictures').onclick=()=>selectImages('baggrund');
by('pictureBox').addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b||busy)return;
 if(b.dataset.pick)selectImages(b.dataset.pick);
 if(b.dataset.preview)openPic(b.dataset.preview);
 const k=b.dataset.remove;
 if(!k||!pix[k])return;
 if(b.dataset.sure!=='yes'){b.dataset.sure='yes';b.textContent='Bekræft';setTimeout(()=>{b.dataset.sure='';b.textContent='Fjern'},5000);return}
 busy=true;
 try{let r=await callPhoto({action:'remove',id:k,rev:pix[k].v});updateImages(r.items);pMessage('Den lokale kopi er fjernet.')}catch(err){pMessage(err.message,true)}finally{busy=false;refreshImages()}
});
function hidePic(){
 clearTimeout(fullTimer);
 viewer='';slideshow=false;
 by('largePic').removeAttribute('src');by('lightbox').hidden=true;
 sweep();rotateLater()
}
async function openPic(k,play=false){
 if(!pix[k])return;
 clearTimeout(fullTimer);
 viewer=k;slideshow=play;
 try{
   const u=await imageURL(k);
   if(viewer!==k)return;
   by('largePic').src=u;by('lightbox').hidden=false;
   by('newPic').hidden=by('oldPic').hidden=sets().length<=1;
   sweep();
   fullTimer=slideshow ? setTimeout(()=>movePic(1),photoInterval) : setTimeout(hidePic,90000)
 }catch(e){if(viewer===k)hidePic()}
}
by('scenery').onclick=()=>openPic(shown,true);
by('largePic').onclick=by('hidePic').onclick=hidePic;
by('scenery').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.currentTarget.click()}};
function movePic(n){
 const ids=sets();
 openPic(ids[(ids.indexOf(viewer)+n+ids.length)%ids.length],slideshow)
}
by('oldPic').onclick=()=>movePic(-1);by('newPic').onclick=()=>movePic(1);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(viewer)hidePic();else if(!by('pictures').hidden)closePictures()}});
refreshImages();setInterval(()=>{if(!document.hidden)refreshImages()},20000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshImages()});let weatherData,wxTimer;
function wxName(w,day){
 return ({0:day?'Sol':'Klart',1:day?'Mest sol':'Klart',2:'Let skyet',3:'Overskyet',45:'Tåge',48:'Rimtåge',51:'Let støvregn',53:'Støvregn',55:'Tæt støvregn',56:'Isslag',57:'Isslag',61:'Let regn',63:'Regn',65:'Kraftig regn',66:'Isslag',67:'Isslag',71:'Let sne',73:'Sne',75:'Kraftig sne',77:'Kornsne',80:'Lette byger',81:'Regnbyger',82:'Kraftige byger',85:'Snebyger',86:'Snebyger',95:'Torden',96:'Torden med hagl',99:'Torden med hagl'})[w]||'Ukendt'
}
function wxIcon(w,day){
 const clear=w<=1,cloud=w>=1,wet=w>=51&&w<=67||w>=80&&w<=82,snow=w>=71&&w<=77||w===85||w===86;
 return '<svg viewBox="0 0 56 50" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
 (w<=2?'<g transform="'+(clear&&w===0?'translate(6 6)':'translate(0 0)')+'">'+(day?'<circle cx="21" cy="19" r="11" fill="#ffbf44"/><path d="M21 1v3m0 30v3M3 19h3m30 0h3M8 6l3 3m20 20 3 3M8 32l3-3M31 9l3-3" stroke="#f8ac36" stroke-width="2.6"/>':'<path d="M26 3a16 16 0 1 0 12 23A16 16 0 0 1 26 3" fill="#ffcc72"/>')+'</g>':'')+
 (cloud?'<path d="M13 35a9 9 0 1 1 1-18 14 14 0 0 1 27 3 8 8 0 1 1 1 15Z" fill="#e1edef" stroke="#84aab5" stroke-width="1.7"/>':'')+
 (wet?'<path d="M18 39l-3 6m14-6-4 8m14-8-3 6" stroke="#389bd1" stroke-width="3"/>':snow?'<g fill="#72b4ce"><circle cx="15" cy="41" r="2.5"/><circle cx="27" cy="45" r="2.5"/><circle cx="39" cy="41" r="2.5"/></g>':w>=95?'<path d="m27 26 10 0-7 9h6L21 50l4-11h-7Z" fill="#efa629"/>':w===45||w===48?'<path d="M7 40h31M16 45h28" stroke="#93abb5" stroke-width="2"/>':'')+'</svg>'
}
const localClock=ts=>new Date(ts).toLocaleTimeString('da-DK',{timeZone:zone,hour:'2-digit',minute:'2-digit',hour12:false}).replace('.',':');
const dec=x=>Number.isFinite(x)?Number(x.toFixed(1)).toLocaleString('da-DK'):'–';
function drawWx(){
 const w=weatherData,age=w?(Date.now()-w.ts)/60000:Infinity;
 if(!w||age>180){by('wxLine').textContent='Vejr';by('wxName').textContent='Ikke tilgængeligt';by('nowWx').textContent='Vejrudsigten kunne ikke hentes.';by('wxHours').innerHTML='';by('wxInfo').textContent='Prøver igen senere';return}
 const c=w.current,n=wxName(c.weather_code,c.is_day),icon=wxIcon(c.weather_code,c.is_day);
 by('wxLine').innerHTML=icon+'<b>'+Math.round(c.temperature_2m)+'°</b><em>›</em>';
 by('wxName').textContent=age>35?'Fra kl. '+localClock(w.ts):n;
 by('nowWx').innerHTML=icon+'<div><b>'+Math.round(c.temperature_2m)+'° · '+n+'</b><small>Føles som '+Math.round(c.apparent_temperature)+'° · Vind '+dec(c.wind_speed_10m)+' m/s</small></div>';
 by('wxInfo').textContent='Hentet kl. '+localClock(w.ts)+(age>35?' · Forsinket':'');
 const hours=w.hours.filter(a=>a[0]*1000>Date.now()).slice(0,24);
 const sc=by('wxHours').scrollTop;
 by('wxHours').innerHTML='<div class="wxRow head"><span>Kl.</span><span>Vejr</span><span>°C</span><span>Regn</span><span>mm</span><span>m/s</span></div>'+hours.map(a=>{
 const ts=a[0]*1000;let date=localClock(ts);if(date==='00:00')date=new Date(ts).toLocaleDateString('da-DK',{timeZone:zone,weekday:'short'})+' 00';
 return '<div class="wxRow"><span>'+date+'</span><span>'+wxIcon(a[2],a[6])+'<em>'+wxName(a[2],a[6])+'</em></span><b>'+dec(a[1])+'°</b><span>'+dec(a[4])+'%</span><span>'+dec(a[5])+'</span><span>'+dec(a[3])+'</span></div>'
 }).join('');by('wxHours').scrollTop=sc
}
async function refreshWx(){try{const r=await fetch('/familie/vejr',{headers:{'X-Familie':'1'},cache:'no-store'});if(r.ok)weatherData=await r.json()}catch(e){}drawWx();clearTimeout(wxTimer);wxTimer=setTimeout(refreshWx,weatherData?180000:15000)}
function wxClose(){
 const editor=by('sensorEditor');
 if(editor&&!editor.hidden){by('cancelRoom').click();return}
 by('wxView').hidden=true
}
by('weather').onclick=()=>{by('wxView').hidden=false;by('wxHours').scrollTop=0;refreshWx()};
by('wxClose').onclick=wxClose;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!by('wxView').hidden){e.preventDefault();wxClose()}});refreshWx();
let cal={mode:'off'},calFilter=-1,lastCal='';
const sources=['Familie','__SOURCE1__','__SOURCE2__','__SOURCE3__','__SOURCE4__','__SOURCE5__'],owners=[-1,2,3,2,0,0],calNames=['Alle','__NAME0__','__NAME1__','__NAME2__','__NAME3__','Familie'];
function nameFor(id){return cal.mode==='titles'?sources[id]:(owners[id]===-1?'Familie':chefs[people[owners[id]]])}
function getEvents(filter){
 if(!cal.events)return [];
 const now=Date.now();
 return cal.events.filter(a=>(a[2].length===10?a[2]>iso(today):Date.parse(a[2])>now)&&(filter===-1||(filter===4?a[0]===0:owners[a[0]]===filter||a[0]===0))).sort((a,b)=>a[1].slice(0,10).localeCompare(b[1].slice(0,10))||Date.parse(a[1])-Date.parse(b[1]));
}
function whenCal(a,brief){
 const same=a[1].slice(0,10)===iso(today),all=a[1].length===10;
 const time=all?'Hele dagen':localClock(Date.parse(a[1]));
 let d=Date.parse(a[1].slice(0,10));
 if(brief){if((!all&&Date.parse(a[1])<=Date.now())||(all&&d<today))return 'I gang';if(same)return time;return (d===today+D?'I morgen':new Date(d).getUTCDate()+'/'+(new Date(d).getUTCMonth()+1))+(all?'':' '+time)}
 if(all)return a[1]===iso(Date.parse(a[2])-D)?time:'Hele dagen';
 return time+'–'+localClock(Date.parse(a[2]))
}
function calText(a){const n=nameFor(a[0]);return cal.mode==='titles'&&a[3]?n+' · '+a[3]:n+' · Optaget'}
let calendarFailed=false;
function eventTime(a){
 const d=a[1].slice(0,10),ms=Date.parse(d),all=a[1].length===10;
 const day=ms===today?'I dag':ms===today+D?'I morgen':short[index(ms)]+' '+new Date(ms).getUTCDate()+'/'+(new Date(ms).getUTCMonth()+1);
 if(all)return ms<today?'I gang':day+' · Hele dagen';
 if(Date.parse(a[1])<=Date.now())return 'I gang';
 return day+' · '+localClock(Date.parse(a[1]))
}
function overview(events,connected){
 const now=Date.now(),stale=connected&&(now-Date.parse(cal.at)>30*3600000||cal.until<=iso(today+D));
 const alert=calendarFailed?'Offline':stale?'Tjek kalenderen':'';
 const active=a=>a[1].length===10?a[1]<=iso(today):Date.parse(a[1])<=now;
 const upcoming=events.filter(a=>!active(a));
 const title=a=>cal.mode==='titles'&&a[3]?a[3]:'Optaget';
 const empty=alert?'Tjek Google Kalender':connected?'Ingen kommende aftaler':'Ingen kalender tilknyttet';
 by('people').querySelectorAll('[data-agenda]').forEach((button,i)=>{
  const mine=events.filter(a=>owners[a[0]]===i);
  const a=mine.find(x=>!active(x))||mine[0];
  const count=a?mine.filter(x=>x[1].slice(0,10)===a[1].slice(0,10)).length-1:0;
  const stamp=a?eventTime(a)+(count?' +'+count:''):['__HINT0__','__HINT1__','__HINT2__','__HINT3__'][i];
  const label=a?title(a):i===1?'Kun fælles aftaler':empty;
  button.classList.toggle('empty',!a);
  button.innerHTML='<b class="cut">'+esc(stamp)+'</b><span>'+esc(label)+'</span>';
  button.setAttribute('aria-label',chefs[people[i]]+' · '+stamp+' · '+label)
 });
 // Reserve one row for a shared event, then fill in chronological order.
 const firstShared=events.find(a=>a[0]===0);
 const ongoing=firstShared&&active(firstShared)?[firstShared]:events.filter(active).slice(-1);
 const chosen=ongoing.concat(upcoming).slice(0,3);
 if(firstShared&&!chosen.includes(firstShared)){
  if(chosen.length===3)chosen.pop();
  chosen.push(firstShared);chosen.sort((a,b)=>events.indexOf(a)-events.indexOf(b))
 }
 const slots=chosen.map(a=>{
  const mins=a[1].length===10?Infinity:Math.ceil((Date.parse(a[1])-now)/60000);
  const soon=mins>0&&mins<=180;
  const countdown=soon?'<em>om '+(mins>=60?Math.floor(mins/60)+' t ':'')+(mins%60?mins%60+' min':'')+'</em>':'';
  const label=a[0]===0?'Fælles · '+title(a):calText(a);
  return '<span class="slot"><b class="cut'+(soon?' soon':'')+'">'+esc(eventTime(a))+countdown+'</b><span class="cut">'+esc(label)+'</span></span>'
 });
 const heading=!connected||alert?'Kalender':!chosen.length?'I dag og i morgen':chosen[0][1].slice(0,10)>iso(today+D)?'Ingen aftaler i dag eller i morgen':chosen[0][1].slice(0,10)>iso(today)?'Ingen aftaler i dag · Næste aftaler':'Næste aftaler';
 const btn=by('nextEvent');
 btn.innerHTML='<span class="label">'+heading+'<span id="calWarning" '+(alert?'':'hidden')+'> · '+alert+'</span></span>'+
  (slots.join('')||'<span class="slot"><span style="grid-column:1/3">'+empty+'</span></span>')+arrow;
 btn.setAttribute('aria-label','Åbn kalender. '+btn.innerText);
}
function showCalendar(){
 const connected=cal.mode==='time'||cal.mode==='titles';
 overview(getEvents(-1),connected);
 if(view==='home')sun();
 by('calFilters').hidden=!connected;
 if(!connected){by('calNote').textContent='Ingen kalenderdata på skærmen';by('calList').innerHTML='<p>Aftaler vises først, når der er valgt, hvad familien må se.</p>';return}
 const snapshot=new Date(cal.at);
 by('calNote').textContent='Hentet '+snapshot.toLocaleDateString('da-DK',{day:'numeric',month:'short',timeZone:zone})+' kl. '+localClock(snapshot.getTime())+' · Til og med '+new Date(Date.parse(cal.until)-D).toLocaleDateString('da-DK',{timeZone:'UTC'})+(calendarFailed||Date.now()-snapshot.getTime()>30*3600000?' · Tjek ændringer i Google Kalender':'');
 by('calFilters').innerHTML=calNames.map((x,i)=>'<button data-calf="'+(i-1)+'" aria-pressed="'+(calFilter===i-1)+'" class="'+(calFilter===i-1?'chosen':'')+'">'+x+'</button>').join('');
 const events=getEvents(calFilter),now=Date.now();
 const next=events.find(a=>a[1].length===10?Date.parse(a[1])>today:Date.parse(a[1])>now);
 let html='',heading='';
 for(const a of events){
   const d=a[1].slice(0,10),ms=Date.parse(d);
   const group=ms<today?'ongoing':d;
   if(group!==heading){
    heading=group;
    html+=ms===today?'<h2 aria-current="date">I dag</h2>':'<h2>'+(ms<today?'I gang':ms===today+D?'I morgen':desc(ms))+'</h2>'
   }
   let endExtra='',endDay=(a[2].length===10?iso(Date.parse(a[2])-D):a[2].slice(0,10));
   if(endDay>d)endExtra=' · til '+new Date(Date.parse(endDay)).toLocaleDateString('da-DK',{day:'numeric',month:'short',timeZone:'UTC'});
   const badge=a===next?'<span class="nextBadge">Næste</span>':'';
   html+='<div class="event'+(badge?' nextEvent':'')+'"><span>'+whenCal(a,false)+'</span><div>'+badge+'<strong>'+esc(cal.mode==='titles'&&a[3]?a[3]:'Optaget')+'</strong><small>'+esc(nameFor(a[0])+endExtra)+'</small></div></div>';
 }
 by('calList').innerHTML=(calFilter===1?'<p>Kun fælleskalenderen er med for __NAME1__.</p>':'')+(html||'<p>Ingen kommende aftaler i det hentede tidsrum.</p>');
}
function openCalendar(i){calFilter=i;by('agenda').hidden=false;showCalendar();by('calList').scrollTop=0}
by('calFilters').onclick=e=>{let b=e.target.closest('button[data-calf]');if(b)openCalendar(Number(b.dataset.calf))};
by('openAgenda').onclick=by('nextEvent').onclick=()=>openCalendar(-1);
by('closeAgenda').onclick=()=>by('agenda').hidden=true;
by('person').addEventListener('click',e=>{if(e.target.closest('#profileCal'))openCalendar(person)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')by('agenda').hidden=true});
async function pullCalendar(){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
 try{
  const r=await fetch('/familie/kalender',{headers:{'X-Familie':'1'},cache:'no-store',signal:controller.signal});
  if(!r.ok)throw Error();
  const next=await r.json();
  if(next.mode!=='off'&&!Array.isArray(next.events))throw Error();
  cal=next;calendarFailed=false
 }catch(e){calendarFailed=true}
 finally{clearTimeout(timer)}
 showCalendar();
 if(ready&&view==='home')render();
 if(draft)refreshCookHelp()
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pullCalendar()});
pullCalendar();setInterval(()=>{if(!document.hidden)pullCalendar()},60000);
