// @recipes
function dateOK(s){
 if(typeof s!=="string"||!/^20\d\d-\d\d-\d\d$/.test(s))return false;
 const ms=Date.parse(s+"T00:00:00Z");
 return isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===s;
}
function valid(a){return a&&dateOK(a.date)&&Number.isSafeInteger(a.rev)&&a.rev>=0&&
 ["","__KEY0__","__KEY1__","__KEY2__","__KEY3__","takeaway","ude"].indexOf(a.cook)>=0&&
 typeof a.menu==="string"&&a.menu.length<=90&&!/[\x00-\x1f\x7f]/.test(a.menu)&&
 typeof a.home==="string"&&/^[012]{4}$/.test(a.home)}
const p=flow.get("dinners")||{};
const recipes=flow.get("recipes");
function linkedRecipe(day){
 if(!recipes||!day.menu)return;
 if(day.recipeId)return recipes[day.recipeId];
 const key=recipeKey(day.menu),list=Object.values(recipes);
 const match=list.find(r=>recipeKey(r.name)===key);
 if(match)return match;
 const old=list.filter(r=>r.oldNames&&r.oldNames.includes(key));
 if(old.length===1)return old[0]
}
// @weekly
if(!msg.req){
 if(msg.topic==="weekly-clock")return autoWeek(Date.now());
 return
}
const r=msg.req,h=r.headers,ip=(r.socket.remoteAddress||"").replace(/^::ffff:/,"");
function reply(status,data){msg.statusCode=status;msg.payload=data;return [msg,null]}
if(!/^__NETWORK__\d{1,3}$/.test(ip)||h.host!=="__HOST__"||h["x-familie"]!=="1"||
 (h.origin&&h.origin!=="http://__HOST__"))return reply(403,{error:"Kun på hjemmenetværket"});
if(!flow.get("ready"))return reply(503,{error:"Madplanen er ikke klar"});
function unavailable(){return reply(503,{error:"Opskrifterne er ikke klar"})}
function conflict(){return reply(409,{error:"Planen er ændret. Tjek den og prøv igen."})}
function appendLog(key,text){
 const prefix=flow.get(key+"Prefix")||"";
 flow.set(key+"Prefix","");
 return prefix+text
}
function clearAwayCook(day){
 if(day.home[profiles.indexOf(day.cook)]==="2")day.cook=""
}
function encode(item){
 return JSON.stringify(item).replace(/[^\x20-\x7e]/g,c=>"\\u"+("0000"+c.charCodeAt(0).toString(16)).slice(-4))
}
function nextMonday(date){
 const start=Date.parse(date);
 return dayKey(start+(7-(new Date(start).getUTCDay()+6)%7)*dayMs)
}
if(r.method==="GET"){
 if(r.query.attendance==="1"){
  const date=localMoment(Date.now()).slice(0,10),day=p[date]||blank(date);
  const view={date,rev:day.rev,home:day.home,out:day.cook==="ude",cook:profiles.indexOf(day.cook),
   names:["__NAME0__","__NAME1__","__NAME2__","__NAME3__"]};
  if(r.query.planning==="1"){
   if(!weekly||!recipes)return unavailable();
   const from=nextMonday(date),rules=routines();
   const days=datesOf(from).map((key,d)=>{
    const row=p[key]||blank(key);
    return {home:row.home,out:row.cook==="ude",cook:profiles.indexOf(row.cook),
     activities:rules.map(rule=>rule.items.filter(x=>x.day===d).map(x=>x.name).join(" og ").slice(0,100))}
   });
   view.next={from,days,prefer:Date.parse(from)-Date.parse(date)<=3*dayMs&&attendance(from).missing.some(Boolean)}
  }
  return reply(200,view)
 }
 const from=r.query.from;
 if(!dateOK(from))return reply(400,{error:"Dato"});
 if(r.query.weekly==="1"){
  if(!mondayOK(from))return reply(400,{error:"Vælg en mandag"});
  if(!weekly||!recipes)return unavailable();
  return reply(200,publicWeek(from,weekModel(from,Date.now())))
 }
 if(r.query.book==="1"){
  if(!recipes)return unavailable();
  const last=new Map();
  for(const date of Object.keys(p)){
   if(date>=from||!p[date].menu)continue;
   const key=recipeKey((linkedRecipe(p[date])||{}).name||p[date].menu);
   if(!last.has(key)||last.get(key)<date)last.set(key,date)
  }
  return reply(200,{preferences:preferences(),recipes:Object.values(recipes).map(item=>
   Object.assign({},item,{nutrition:nutritionFor(item,false).serving,last:last.get(recipeKey(item.name))||""}))})
 }
 let days={};let start=Date.parse(from+"T00:00:00Z");
 for(let i=0;i<7;i++){
  const k=dayKey(start+i*dayMs);
  if(!p[k])continue;
  const day=p[k],proposal=recipes&&recipes[day.proposal];
  days[k]=proposal&&!day.menu&&day.home!=="2222"&&!day.poll&&day.cook!=="ude"&&day.cook!=="takeaway"?
   {...day,proposalLabel:"Forslag · "+(day.leftover?"Rester · ":"")+proposal.name}:day
 }
 if(ip==="__DISPLAY__")node.status({fill:"green",shape:"dot",text:"Display · "+new Date().toISOString()});
 // Before the requested week, only cook IDs are needed for rotation.
 const previous=Array.from({length:7},(_,i)=>{
   const day=p[new Date(start-(7-i)*86400000).toISOString().slice(0,10)];
   return day?day.cook:"";
 });
 const next=nextMonday(from);
 return reply(200,{days:days,previous:previous,routines:routines(),upcoming:attendance(next)});
}
const a=msg.payload;
if(!/^application\/json\b/i.test(h["content-type"]||"")||!a)return reply(400,{error:"Tjek dato og felter"});
if(a.action==="importRecipe"){
 if(typeof a.link!=="string"||a.link.length>500||!/^https:\/\/(?:www\.)?(?:arla|valdemarsro|madensverden)\.dk\/[a-z0-9%_./-]+$/i.test(a.link))
  return reply(400,{error:"Brug et opskriftslink fra Arla, Valdemarsro eller Madens Verden."});
 // Only this base64 token reaches the fixed exec command.
 msg.payload=Buffer.from(a.link,"utf8").toString("base64");
 return [null,null,null,null,msg]
}
if(a.action==="recipe"){
 if(!recipes)return unavailable();
 if(flow.get("recipePending"))return reply(503,{error:"Prøv igen om et øjeblik"});
 const {id,rev,name,minutes,level,servings,cook,rating,favorite,ingredients,steps}=a;
 const item={id,rev,name,minutes,level,servings,cook,rating,favorite,ingredients,steps};
 for(const k of ["category","main","cuisine","price","batch","freeze","prep","protein","light","breadSide","nutritionEdits","photo","source"]){
  if(a[k]!==undefined)item[k]=a[k];
  else if(recipes[id]&&recipes[id][k]!==undefined)item[k]=recipes[id][k]
 }
 if(id===0&&rev===0)item.id=Math.max(999,...Object.keys(recipes).map(Number))+1;
 if(!recipeValid(item))return reply(400,{error:"Tjek navn, tid, portioner og tekst"});
 if(id!==0&&(!recipes[id]||recipes[id].rev!==rev))return reply(409,{error:"Opskriften er ændret. Åbn den igen."});
 if(Object.values(recipes).some(x=>x.id!==id&&recipeKey(x.name)===recipeKey(name)))
  return reply(409,{error:"Der findes allerede en ret med det navn"});
 item.name=name.trim();item.rev++;
 msg.recipe=item;msg.payload=appendLog("recipe",encode(item));
 rememberNames(item,recipes[id]);
 flow.set("recipePending",msg._msgid);
 return [null,null,msg]
}
if(flow.get("pending"))return reply(503,{error:"Vent et øjeblik, og prøv igen"});
if(a.action==="weeklyAttendance"){
 if(a.from!==nextMonday(localMoment(Date.now()).slice(0,10)))return conflict();
 if(!Array.isArray(a.edits)||!a.edits.length||a.edits.some(e=>!e||e.before!=="0"||!["1","2"].includes(e.value)))
  return reply(400,{error:"Tjek svarene"});
 return updateWeek({op:"answers",from:a.from,edits:a.edits})
}
if(a.action==="week")return updateWeek(a);
if(!dateOK(a.date))return reply(400,{error:"Tjek dato"});
const day=p[a.date]||{date:a.date,cook:"",menu:"",home:"0000",rev:0};
const value=Object.assign({},day,{rev:day.rev+1});
if(a.action==="vote"){
 // Merge independent votes on the current ballot, even when another person just voted.
 if(!day.poll||a.pollId!==day.poll.id)return conflict();
 if(!Number.isInteger(a.person)||a.person<0||a.person>3||!Number.isInteger(a.choice)||
    a.choice<0||a.choice>=day.poll.options.length)return reply(400,{error:"Ugyldig stemme"});
 const votes=day.poll.votes.slice();votes[a.person]=a.choice;
 value.poll=Object.assign({},day.poll,{votes});
}else{
 if(day.rev!==a.rev)return conflict();
 if(a.action==="attendance"){
  if(day.date!==localMoment(Date.now()).slice(0,10)||day.cook==="ude"||a.before!==day.home)return conflict();
  if(typeof a.home!=="string"||!/^[012]{4}$/.test(a.home)||a.home===day.home||
    a.home.split("").some((v,i)=>v==="0"&&day.home[i]!=="0"))
   return reply(400,{error:"Tjek svarene"});
  value.home=a.home;
 }else if(a.action==="poll"){
  if(!recipes)return unavailable();
  if(day.poll||day.menu||day.cook==="takeaway"||day.cook==="ude"||day.home==="2222")return conflict();
  if(!Array.isArray(a.ids)||a.ids.length<2||a.ids.length>3||new Set(a.ids).size!==a.ids.length||
     !a.ids.every(id=>Number.isSafeInteger(id)&&recipes[id]))return reply(400,{error:"Vælg to eller tre retter"});
  value.poll={id:value.rev,options:a.ids.map(id=>({id,name:recipes[id].name})),votes:[-1,-1,-1,-1]};
 }else if(a.action==="cancelPoll"){
  if(!day.poll||day.poll.id!==a.pollId)return conflict();
  delete value.poll;
 }else{
  if(a.action||!valid(a))return reply(400,{error:"Tjek dato og felter"});
  value.cook=a.cook;value.home=a.home;value.menu=a.menu.trim();
  if(day.menu!==value.menu){delete value.recipeId;delete value.leftover}
  if(value.menu&&(!value.recipeId||a.selectedRecipe)){
   const selected=a.selectedRecipe;
   if(selected&&!recipes)return unavailable();
   const recipe=selected&&Number.isSafeInteger(selected)?recipes[selected]:linkedRecipe(value);
   if(selected&&(!recipe||recipe.id!==selected||recipeKey(recipe.name)!==recipeKey(value.menu)))
    return reply(400,{error:"Opskriften er ændret. Vælg den igen."});
   if(recipe)value.recipeId=recipe.id
  }
  if(value.menu||value.cook==="takeaway"||value.cook==="ude")delete value.poll;
 }
}
clearAwayCook(value);
if(value.menu||value.poll||value.cook==="takeaway"||value.cook==="ude"||value.home==="2222")delete value.proposal;
if(!value.proposal)delete value.locked;
if(!value.proposal&&!value.recipeId)delete value.leftover;
flow.set("pending",msg._msgid);
msg.entry=value;
msg.payload=appendLog("meal",encode(value));
return [null,msg];
