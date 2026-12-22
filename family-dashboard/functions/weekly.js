// @schedule
// @shopping
const dayMs=86400000;
const dayKey=stamp=>new Date(stamp).toISOString().slice(0,10);
const datesOf=from=>Array.from({length:7},(_,i)=>dayKey(Date.parse(from)+i*dayMs));
const blank=date=>({date,rev:0,cook:"",menu:"",home:"0000"});
const weekly=flow.get("weekData");
const routines=()=>profiles.map(k=>weekly&&weekly[k]||{rev:0,items:[]});
let localFormat;
function localMoment(ms){
 if(!localFormat)localFormat=new Intl.DateTimeFormat("en-US",{timeZone:"Europe/Copenhagen",year:"numeric",month:"2-digit",
  day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false});
 const parts={};
 for(const item of localFormat.formatToParts(new Date(ms)))parts[item.type]=item.value;
 return parts.year+"-"+parts.month+"-"+parts.day+"T"+(parts.hour==="24"?"00":parts.hour)+":"+parts.minute
}
function attendance(from){
 const missing=[0,0,0,0];
 let proposed=0,open=0;
 for(const date of datesOf(from)){
  const day=p[date]||blank(date);
  if(day.cook==="ude")continue;
  for(let i=0;i<4;i++)if(day.home[i]==="0")missing[i]++;
  if(!day.menu&&!day.poll&&day.cook!=="takeaway"&&day.home!=="2222"){
   open++;if(day.proposal)proposed++
  }
 }
 return {from,missing,proposed,open}
}
function weekModel(from,now){
 const today=localMoment(now).slice(0,10);
 const days=datesOf(from).map(date=>p[date]||blank(date));
 const rules=routines(),cal=flow.get("calendar"),owners=[-1,2,3,2,0,0];
 const timed=cal&&now-Date.parse(cal.at)<30*3600000?cal.events.filter(e=>e[1].length>10&&e[2].length>10&&
  e[1].slice(0,10)<=days[6].date&&e[2].slice(0,10)>=from).map(e=>[owners[e[0]],localMoment(Date.parse(e[1])),localMoment(Date.parse(e[2]))]):[];
 const history=Array.from({length:7},(_,i)=>(p[dayKey(Date.parse(from)+(i-7)*dayMs)]||{}).cook);
 const list=Object.values(recipes);
 return days.map((d,i)=>{
  const skip=d.cook==="ude"||d.cook==="takeaway"||d.home==="2222";
  const portions=skip?0:d.home.split("").filter(c=>c!=="2").length;
  const busy=profiles.map((_,j)=>rules[j].items.some(a=>a.day===i&&a.skip)||
    timed.some(t=>t[0]===j&&t[1]<d.date+"T18:30"&&t[2]>d.date+"T16:30"));
  const available=profiles.filter((k,j)=>d.home[j]==="1"&&!busy[j]);
  const load=k=>history.filter(v=>v===k).length+(history[6]===k?2:0);
  available.sort((a,b)=>load(a)-load(b)||profiles.indexOf(a)-profiles.indexOf(b));
  const eligible=!skip&&!d.menu&&!d.poll&&d.date>=today;
  const proposal=eligible&&recipes[d.proposal]?d.proposal:0;
  const chef=d.cook||(eligible&&available[0])||"";
  history.shift();history.push(chef);
  const recipe=proposal?recipes[proposal]:recipes[d.recipeId]||list.find(r=>recipeKey(r.name)===recipeKey(d.menu));
  return {date:d.date,rev:d.rev,home:d.home,cook:d.cook,menu:d.menu,poll:!!d.poll,
    eligible,skip,portions,busy,chef,proposal,recipe,quick:busy.some(Boolean)}
 })
}
function publicWeek(from,rows){
 const checks=weekly[from]||{items:[]};
 const items=shoppingList(rows,checks.items);
 return {from,routines:routines(),items,rows:rows.map(r=>Object.assign({},r,{recipe:r.recipe?
  {id:r.recipe.id,name:r.recipe.name,minutes:r.recipe.minutes,rev:r.recipe.rev,has:!!r.recipe.ingredients.trim()}:null}))}
}
function suggestWeek(rows,swap){
 const last=new Map();
 for(const date of Object.keys(p)){
  if(date>=rows[0].date||!p[date].menu)continue;
  const key=recipeKey(p[date].menu);
  if(!last.has(key)||last.get(key)<date)last.set(key,date)
 }
 const used=new Set(rows.filter(r=>r.recipe&&!r.skip).map(r=>r.recipe.id));
 const changes=[];
 rows.forEach((row,i)=>{
  if(!row.eligible||(swap===undefined?row.proposal:swap!==i))return;
  const candidates=Object.values(recipes).filter(r=>r.id!==row.proposal);
  const score=r=>{
   const previous=last.get(recipeKey(r.name));
   const age=previous?(Date.parse(row.date)-Date.parse(previous))/dayMs:30;
   return (used.has(r.id)?-500:0)+(row.quick&&r.minutes>25?-60:0)+Math.min(age,30)-
    (age<7?40:0)+(r.favorite?10:0)+r.rating*2+(r.cook>=0&&profiles[r.cook]===row.chef?12:0)+
    (r.servings>=row.portions?4:0)-(i<5?r.minutes/10:0)
  };
  candidates.sort((a,b)=>score(b)-score(a)||a.id-b.id);
  if(!candidates.length)return;
  const picked=candidates[0];used.add(picked.id);
  const old=p[row.date]||blank(row.date);
  changes.push(Object.assign({},old,{rev:old.rev+1,proposal:picked.id}))
 });
 return changes
}
function saveDays(changes){
 if(!changes.length)return msg.req?reply(200,{saved:true}):null;
 msg.entries=changes;
 msg.payload=changes.map(encode).join("\n");
 flow.set("pending",msg._msgid);
 return [null,msg]
}
function autoWeek(now){
 if(!weekly||!recipes||!flow.get("ready")||flow.get("pending")||flow.get("weekPending")||flow.get("recipePending"))return;
 const time=localMoment(now),date=time.slice(0,10),dow=new Date(date).getUTCDay();
 const sunday=dow===0&&time.slice(11)>="14:00",catchup=dow===1&&time.slice(11)<"08:00";
 if(!sunday&&!catchup)return;
 const from=sunday?dayKey(Date.parse(date)+dayMs):date;
 const status=attendance(from);
 if(status.open===status.proposed)return;
 return saveDays(suggestWeek(weekModel(from,now)))
}
function saveWeekEntry(entry){
 if(!validSchedule(entry))return reply(400,{error:"Tjek ugedag, navn og tidspunkt"});
 flow.set("weekPending",msg._msgid);msg.weekEntry=entry;msg.payload=encode(entry);
 return [null,null,null,msg]
}
function updateWeek(a){
 if(!weekly||!recipes)return unavailable();
 if(flow.get("weekPending")||flow.get("recipePending"))return reply(503,{error:"Prøv igen om et øjeblik"});
 const bad=()=>reply(400,{error:"Tjek uge og valg"});
 if(a.op==="routine"){
  if(!Number.isInteger(a.person)||!profiles[a.person]||!Array.isArray(a.items)||a.items.length>40)return bad();
  if(routines()[a.person].rev!==a.rev)return conflict();
  const items=a.items.map(x=>x&&({day:x.day,name:typeof x.name==="string"?x.name.trim():"",start:x.start,end:x.end,skip:x.skip}));
  return saveWeekEntry({kind:"routine",key:profiles[a.person],rev:a.rev+1,items})
 }
 if(!mondayOK(a.from))return bad();
 const rows=weekModel(a.from,Date.now());
 if(a.op==="answers"){
  if(!Array.isArray(a.edits)||a.edits.length>28)return bad();
  const updated=new Map();
  for(const edit of a.edits){
   if(!edit||!Number.isInteger(edit.day)||!rows[edit.day]||!Number.isInteger(edit.person)||!profiles[edit.person]||
     !["0","1","2"].includes(edit.value))return bad();
   const row=rows[edit.day],day=updated.get(row.date)||Object.assign({},p[row.date]||blank(row.date),{rev:row.rev+1});
   const i=edit.person;
   if(day.home[i]!==edit.before||day.cook==="ude")return conflict();
   day.home=day.home.slice(0,i)+edit.value+day.home.slice(i+1);
   if(day.home==="2222")delete day.proposal;
   updated.set(row.date,day)
  }
  return saveDays(Array.from(updated.values()))
 }
 if(a.op==="check"){
  const item=publicWeek(a.from,rows).items.find(x=>x.id===a.id);
  if(!item||typeof a.done!=="boolean")return conflict();
  const prev=weekly[a.from]||{rev:0,items:[]};
  const items=prev.items.filter(id=>id!==a.id);
  if(a.done)items.push(a.id);
  return saveWeekEntry({kind:"checks",key:a.from,rev:prev.rev+1,items})
 }
 if(!Array.isArray(a.revs)||rows.some((r,i)=>r.rev!==a.revs[i]))return conflict();
 if(a.op==="generate")return saveDays(suggestWeek(rows));
 if(a.op==="swap"&&Number.isInteger(a.day)&&rows[a.day]&&rows[a.day].proposal)
  return saveDays(suggestWeek(rows,a.day));
 if(a.op==="approve"){
  const changes=[];
  if(!Array.isArray(a.choices))return bad();
  for(let i=0;i<7;i++){
   const row=rows[i],choice=a.choices[i];
   if(!row.proposal){if(choice)return conflict();continue}
   if(!choice||choice.id!==row.proposal||choice.rev!==row.recipe.rev||choice.chef!==row.chef)return conflict();
   const updated=Object.assign({},p[row.date],{rev:row.rev+1,recipeId:row.recipe.id,menu:row.recipe.name,cook:row.chef});
   delete updated.proposal;changes.push(updated)
  }
  return saveDays(changes)
 }
 return bad()
}
