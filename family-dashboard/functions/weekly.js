// @schedule
// @shopping
// @market
// @basket
// @nutrition
// @taste
// @planner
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
 const timed=cal?cal.events.filter(e=>e[1].length>10&&e[2].length>10&&
  e[1].slice(0,10)<=days[6].date&&e[2].slice(0,10)>=from).map(e=>[owners[e[0]],localMoment(Date.parse(e[1])),localMoment(Date.parse(e[2]))]):[];
 const history=Array.from({length:7},(_,i)=>(p[dayKey(Date.parse(from)+(i-7)*dayMs)]||{}).cook);
 const prefs=preferences();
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
  const calendarWarning=!!cal&&(!(now-Date.parse(cal.at)<30*3600000)||d.date<cal.from||d.date>=cal.until);
  const chef=d.cook||(eligible&&!calendarWarning&&available[0])||"";
  history.shift();history.push(chef);
  const recipe=proposal?recipes[proposal]:linkedRecipe(d);
  return {date:d.date,rev:d.rev,home:d.home,cook:d.cook,menu:d.menu,poll:!!d.poll,
    corn:preferCorn(d.home,prefs),eligible,skip,portions,busy,calendarWarning,chef,proposal,recipe,quick:busy.some(Boolean),
    locked:!!(proposal&&d.locked),leftover:!!(recipe&&d.leftover)}
 })
}
function publicWeek(from,rows){
 explainWeek(rows);
 const {items,shopping}=groceries(from,rows);
 shopping.market.ideas=offerIdeas(rows);
 if(shopping.market.enabled){
  for(const item of items){
   const q=item.quote;
   if(!q||!q.offer||item.entered!==null)continue;
   for(const i of item.days){
    const row=rows[i];
    if(!row.leftover&&row.date>=shopping.market.date)
     row.reasons.push("Tilbud hos "+q.store+" · "+q.key)
   }
  }
  for(const idea of shopping.market.ideas){
   if(idea.fewer&&idea.picks.every(x=>x.keep)){
    for(const pick of idea.picks)rows[pick.day].reasons.push("Deler "+idea.offer.key+" med "+["man.","tir.","ons.","tor.","fre.","lør.","søn."][idea.picks.find(x=>x!==pick).day])
   }
  }
 }
 return {from,shopping,routines:routines(),preferences:preferences(),strategy:strategy(),items,rows:rows.map(r=>Object.assign({},r,{recipe:r.recipe?
  {id:r.recipe.id,name:r.recipe.name,minutes:r.recipe.minutes,rev:r.recipe.rev,has:!!r.recipe.ingredients.trim()}:null}))}
}
function saveDays(changes){
 if(!changes.length)return msg.req?reply(200,{saved:true}):null;
 msg.entries=changes;
 changes.forEach(clearAwayCook);
 msg.payload=appendLog("meal",changes.map(encode).join("\n"));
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
 if(!validSchedule(entry))return reply(400,{error:"Tjek felterne, og prøv igen."});
 flow.set("weekPending",msg._msgid);msg.weekEntry=entry;msg.payload=appendLog("week",encode(entry));
 return [null,null,null,msg]
}
function updateWeek(a){
 if(!weekly||!recipes)return unavailable();
 if(flow.get("weekPending")||flow.get("recipePending"))return reply(503,{error:"Prøv igen om et øjeblik"});
 const bad=()=>reply(400,{error:"Tjek uge og valg"});
 if(a.op==="taste"){
  if(!Number.isInteger(a.person)||!profiles[a.person])return bad();
  const current=preferences()[a.person];
  if(current.rev!==a.rev)return conflict();
  return saveWeekEntry({kind:"taste",key:"taste:"+profiles[a.person],rev:a.rev+1,items:[a.likes,a.dislikes,a.avoid],
   focus:a.focus===undefined?current.focus:a.focus,wheat:a.wheat===undefined?current.wheat:a.wheat})
 }
 if(a.op==="strategy"){
  if(strategy().rev!==a.rev)return conflict();
  return saveWeekEntry({kind:"strategy",key:"plan:settings",rev:a.rev+1,items:[a.mode,a.minutes,a.leftovers]})
 }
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
   if(day.home[i]!==edit.before||day.cook==="ude")
    return reply(409,{error:"Svarene er ændret.",week:publicWeek(a.from,rows)});
   day.home=day.home.slice(0,i)+edit.value+day.home.slice(i+1);
   if(day.home==="2222"&&day.proposal){delete day.proposal;delete day.locked;delete day.leftover}
   updated.set(row.date,day)
  }
  return saveDays(Array.from(updated.values()))
 }
 if(["market","check","line","need","staple","deleteStaple","budget","defaultBudget"].includes(a.op))
  return updateShopping(a,rows);
 if(!Array.isArray(a.revs)||rows.some((r,i)=>r.rev!==a.revs[i]))return conflict();
 if(a.op==="offerIdea"){
  const idea=offerIdeas(rows).find(x=>JSON.stringify(x)===a.idea);
  if(!idea||!idea.picks.some(x=>!x.keep))return conflict();
  return saveDays(idea.picks.filter(x=>!x.keep).map(x=>{
   const row=rows[x.day];
   return Object.assign({},p[row.date]||blank(row.date),{rev:row.rev+1,proposal:x.id})
  }))
 }
 if(a.op==="generate")return saveDays(suggestWeek(rows));
 if(a.op==="replan")return saveDays(suggestWeek(rows,undefined,true));
 if(Number.isInteger(a.day)&&rows[a.day]&&rows[a.day].proposal){
  const row=rows[a.day],after=rows[a.day+1];
  if(a.op==="lock"){
   const pair=row.leftover?rows[a.day-1]:after&&after.leftover?after:null;
   const targets=pair&&pair.proposal===row.proposal?[row,pair]:[row];
   return saveDays(targets.map(r=>Object.assign({},p[r.date],{rev:r.rev+1,locked:!row.locked})))
  }
  if(a.op==="swap"&&!row.locked){
   if(after&&after.leftover&&after.proposal===row.proposal)return reply(400,{error:"Skift restedagen først."});
   const changes=suggestWeek(rows,a.day);
   if(!changes.length)return reply(400,{error:"Ingen anden ret passer. Tjek madpræferencer."});
   return saveDays(changes)
  }
 }
 if(a.op==="approve"){
  explainWeek(rows);
  const changes=[];
  if(!Array.isArray(a.choices))return bad();
  for(let i=0;i<7;i++){
   const row=rows[i],choice=a.choices[i];
   if(!row.proposal){if(choice)return conflict();continue}
   if(row.blocked.length||row.orphan)return reply(409,{error:"Skift ret, eller lav nye forslag. Tjek madpræferencer og rester."});
   if(!choice||choice.id!==row.proposal||choice.rev!==row.recipe.rev||choice.chef!==row.chef)return conflict();
   const updated=Object.assign({},p[row.date],{rev:row.rev+1,recipeId:row.recipe.id,menu:row.leftover?("Rester · "+row.recipe.name).slice(0,90):row.recipe.name,cook:row.chef});
   delete updated.locked;delete updated.proposal;changes.push(updated)
  }
  return saveDays(changes)
 }
 return bad()
}
