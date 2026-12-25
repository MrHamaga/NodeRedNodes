// The existing day editor owns the draft and revision. Only Gem writes it.
const dinnerHours={attendanceHour:8,cookHour:12,menuHour:14};
for(const id of Object.keys(dinnerHours)){
 const select=by(id);
 select.add(new Option('Fra','24'));
 for(let h=6;h<20;h++)select.add(new Option(String(h).padStart(2,'0')+':00',String(h)));
 const key='familie.'+id;
 try{
  const saved=localStorage.getItem(key);
  if([...select.options].some(o=>o.value===saved))dinnerHours[id]=Number(saved);
 }catch{}
 select.value=String(dinnerHours[id]);
 select.onchange=()=>{
  dinnerHours[id]=Number(select.value);
  try{localStorage.setItem(key,select.value)}catch{toast('Gælder kun indtil genindlæsning')}
  render()
 }
}
function dinnerReminder(day,hour){
 const label='Aftensmad i dag';
 if(hour>=20||day.home==='2222'||['takeaway','ude'].includes(day.cook))return label;
 if(!day.cook&&hour>=dinnerHours.cookHour){
  const first=cookSuggestion(day);
  return first?'Forslag · '+chefs[first.key]:'Vælg en madansvarlig'
 }
 if(day.cook&&!day.menu&&hour>=dinnerHours.menuHour)return 'Hvad er på menuen?';
 if(day.home.includes('0')&&hour>=dinnerHours.attendanceHour)return 'Spiser du hjemme?';
 return label
}
function checkCalendar(date){
 return calendarFailed||(['time','titles'].includes(cal.mode)&&
  (!(Date.now()-Date.parse(cal.at)<30*3600000)||date<cal.from||date>=cal.until))
}
function dinnerConflict(date,i){
 if(regular[i]&&regular[i].items.some(a=>a.day===index(Date.parse(date))&&a.skip))return true;
 if(!['time','titles'].includes(cal.mode))return false;
 const local=stamp=>{
  const p={};
  fmt.formatToParts(new Date(stamp)).forEach(v=>p[v.type]=v.value);
  return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute
 };
 return cal.events.some(([source,a,b])=>owners[source]===i&&a.length>10&&
  local(a)<date+'T18:30'&&local(b)>date+'T16:30')
}
function cookChoices(day){
 const history=previousCooks.slice();
 for(let t=lastStart;t<Date.parse(day.date)&&t<lastStart+7*D;t+=D)history.push(getDay(iso(t)).cook);
 const week=history.slice(-7);
 return people.map((key,i)=>{
  const turns=week.filter(k=>k===key).length,yesterday=week[week.length-1]===key;
  const away=day.home[i]==='2',busy=dinnerConflict(day.date,i);
  return {key,i,turns,yesterday,away,busy,home:day.home[i]==='1',weight:1/(1+turns+(yesterday?2:0))}
 })
}
function cookSuggestion(day){
 if(checkCalendar(day.date))return;
 return cookChoices(day).filter(p=>p.home&&!p.busy).sort((a,b)=>b.weight-a.weight)[0]
}
const calendarNotice=document.createElement('p');
calendarNotice.id='cookCalendar';
calendarNotice.textContent='Tjek kalenderen, før du vælger kok. Aftalerne er muligvis ikke opdateret.';
calendarNotice.hidden=true;
by('cookHelp').before(calendarNotice);
function refreshCookHelp(){
 calendarNotice.hidden=!checkCalendar(draft.date)||draft.date<iso(today)||draft.home==='2222'||['takeaway','ude'].includes(draft.cook);
 by('cookHelp').hidden=!needsCook(draft)||draft.date<iso(today);
 if(by('cookHelp').hidden)return;
 const first=cookSuggestion(draft);
 const button=by('suggestCook');
 button.hidden=!first;
 if(first){
  button.textContent='Forslag · '+chefs[first.key];
  button.onclick=()=>{draft.cook=first.key;drawOptions()}
 }
}
let candidates=[],fairMode=true,spinning=false,winner=null,finishSpin;
let chime;
by('wheelSound').hidden=!window.AudioContext;
by('wheelSound').onclick=()=>{
 const on=by('wheelSound').getAttribute('aria-pressed')!=='true';
 if(on){
  try{chime=chime||new AudioContext();chime.resume().catch(()=>{})}catch{return}
 }
 by('wheelSound').textContent=on?'Lyd til':'Lyd fra';
 by('wheelSound').setAttribute('aria-pressed',String(on))
};
function ringWinner(){
 if(!chime||chime.state!=='running'||by('wheelSound').getAttribute('aria-pressed')!=='true')return;
 [523,659,784].forEach((hz,i)=>{
  const osc=chime.createOscillator(),gain=chime.createGain(),start=chime.currentTime+i*.1;
  osc.frequency.value=hz;
  gain.gain.setValueAtTime(.055,start);
  gain.gain.exponentialRampToValueAtTime(.0001,start+.35);
  osc.connect(gain);gain.connect(chime.destination);osc.start(start);osc.stop(start+.36)
 })
}
function participants(){return candidates.filter(p=>p.included)}
function renderWheel(){
 clearTimeout(finishSpin);
 winner=null;spinning=false;
 const list=participants(),locked=draft.cook||draft.home==='2222';
 by('fair').setAttribute('aria-pressed',String(fairMode));
 by('random').setAttribute('aria-pressed',String(!fairMode));
 by('wheelModes').hidden=by('wheelPeople').hidden=!!locked;
 by('wheelPeople').innerHTML=candidates.map(p=>{
  const state=p.away?'Ude':p.busy?'Aftale':p.home?'Hjemme':'Uvist';
  const recent=p.yesterday?'I går':p.turns+' af 7';
  return '<button data-player="'+p.i+'" aria-pressed="'+p.included+'" '+(p.away?'disabled':'')+'>'+
    '<b class="cut">'+chefs[p.key]+'</b><span>'+state+' · '+recent+'</span></button>'
 }).join('');
 by('wheelResult').textContent=locked?(draft.cook?chefs[draft.cook]:'Ingen hjemme'):'Hvem laver mad?';
 by('wheelHint').textContent=locked?'Dagen er allerede afklaret.':!list.length?'Vælg en deltager ovenfor.':
  fairMode?'Færre maddage de sidste 7 dage giver større felter. I går tæller ekstra.':'Alle på hjulet har lige stor chance.';
 if(checkCalendar(draft.date)&&!locked)by('wheelHint').textContent='Tjek kalenderen og deltagerne, før du drejer.';
 by('winnerActions').hidden=true;
 by('spin').hidden=!!locked;
 by('spin').disabled=!list.length;
 by('spin').textContent=list.length===1?'Vælg '+chefs[list[0].key]:'Drej hjulet';
 const dial=by('dial');
 by('wheelResult').classList.remove('celebrate');
 dial.style.transition='none';
 dial.style.transform='rotate(0deg)';
 dial.replaceChildren();
 const total=list.reduce((n,p)=>n+(fairMode?p.weight:1),0);
 let edge=0;
 const slices=list.map(p=>{
  const from=edge;
  edge+=360*(fairMode?p.weight:1)/total;
  p.middle=(from+edge)/2;
  p.end=edge;
  const badge=document.createElement('div');
  badge.className='wheelBadge';
  const rad=p.middle*Math.PI/180,r=list.length===1?0:29;
  badge.style.left=(50+r*Math.sin(rad))+'%';
  badge.style.top=(50-r*Math.cos(rad))+'%';
  badge.style.width=Math.min(34,Math.max(9,0.52*(edge-from)))+'%';
  badge.innerHTML=avatar(p.i)+'<b class="cut">'+chefs[p.key]+'</b>';
  dial.append(badge);
  return shirts[p.i]+' '+from+'deg '+edge+'deg'
 });
 dial.style.background=list.length?'conic-gradient('+slices.join(',')+')':'#325658';
 if(!list.length)dial.innerHTML=food;
 by('dialFrame').classList.toggle('empty',!list.length)
}
function openWheel(fromTv=false){
 if(!draft||saving||!by('wheel').hidden||!by('book').hidden)return;
 // Only offer another date on a fresh TV launch. An existing editor may have unsaved changes.
 const next=fromTv&&(draft.cook||draft.home==='2222')&&[1,2,3,4,5,6].find(i=>needsCook(getDay(iso(today+i*D))));
 by('nextWheel').hidden=!next;
 if(next){
  by('nextWheel').textContent='Drej for '+desc(today+next*D).toLowerCase();
  by('nextWheel').onclick=()=>{
   if(!online||saving||lastStart!==today)return;
   leaveWheel();edit(next);openWheel()
  }
 }
 candidates=cookChoices(draft);
 const confirmed=candidates.some(p=>p.home&&!p.busy);
 for(const p of candidates)p.included=!draft.cook&&!p.away&&!p.busy&&(!confirmed||p.home);
 by('mealEdit').hidden=true;
 by('wheel').hidden=false;mealNavigation(true);
 by('editorDay').textContent='Madhjulet';
 by('wheelDate').textContent=desc(Date.parse(draft.date));
 by('overlay').querySelector('.sheet').scrollTop=0;
 renderWheel()
}
function leaveWheel(){
 clearTimeout(finishSpin);
 spinning=false;winner=null;
 by('wheel').hidden=true;mealNavigation(false);
 by('mealEdit').hidden=false;
 by('editorDay').textContent=desc(Date.parse(draft.date));
 by('overlay').querySelector('.sheet').scrollTop=0;
 drawOptions()
}
function spin(){
 const list=participants();
 if(spinning||winner||!list.length||draft.cook)return;
 spinning=true;
 const draw=Math.random()*360;
 const chosen=list.find(p=>p.end>draw)||list[list.length-1];
 const duration=list.length===1||matchMedia('(prefers-reduced-motion: reduce)').matches?0:3300;
 const dial=by('dial');
 const angle=5*360-chosen.middle;
 by('wheelResult').textContent='Hjulet drejer…';
 dial.style.transition='transform '+duration+'ms cubic-bezier(.15,.64,.12,1)';
 dial.style.transform='rotate('+angle+'deg)';
 for(const b of dial.children){
  b.style.transition=dial.style.transition;
  b.style.transform='translate(-50%,-50%) rotate('+(-angle)+'deg)'
 }
 finishSpin=setTimeout(()=>{
  spinning=false;winner=chosen;
  by('wheelResult').textContent=chefs[winner.key]+'!';
  by('wheelResult').classList.add('celebrate');
  ringWinner();
  by('wheelHint').textContent='Vælg for at sætte navnet i madplanen. Bekræft med Gem.';
  by('accept').textContent='Vælg '+chefs[winner.key];
  by('spin').hidden=true;
  by('winnerActions').hidden=false
 },duration)
}
by('wheelPeople').onclick=e=>{
 const b=e.target.closest('button');
 if(!b||spinning||b.disabled)return;
 const p=candidates[+b.dataset.player];
 p.included=!p.included;renderWheel()
};
by('fair').onclick=by('random').onclick=e=>{
 if(spinning)return;
 fairMode=e.currentTarget.id==='fair';renderWheel()
};
by('decline').onclick=()=>{if(winner){winner.included=false;renderWheel()}};
by('accept').onclick=()=>{if(winner){draft.cook=winner.key;leaveWheel()}};
by('spin').onclick=spin;
by('backToDay').onclick=leaveWheel;
by('openWheel').onclick=()=>openWheel();
by('todayWheel').onclick=()=>{if(!saving&&!draft&&ready&&online){edit(0);openWheel()}};

// An already running TV may be in the photo frame or another view.
// Wait for fresh meals and never discard an open draft or interrupt a write.
let wheelDeadline=0;
function requestTvWheel(){
 if(weekOpen())return;
 wheelDeadline=Date.now()+25000;
 if(!by('wakeHub').hidden)by('wakeHub').click();
 if(draft){wheelDeadline=0;openWheel();return}
 if(view!=='home')show('home');else readPlan()
}
function checkWheelRequest(){
 if(weekOpen())return;
 if(!wheelDeadline||document.hidden||Date.now()>wheelDeadline||busy||saving||!window.familieTv)return;
 if(draft){wheelDeadline=0;openWheel();return}
 for(let i=0;i<4&&document.querySelector('.overlay:not([hidden])');i++){
  if(!window.familieTv.key('Back'))return
 }
 if(document.querySelector('.overlay:not([hidden])'))return;
 if(view!=='home'){show('home');return}
 wheelDeadline=0;edit(0);openWheel(true)
}
setInterval(()=>{if(window.familieTv&&!document.hidden)ping()},2500);
