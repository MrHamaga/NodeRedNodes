// Preferences are independent of recurring appointments and shopping checks.
function preferences(){
 return profiles.map(k=>{
  const entry=weekly&&weekly["taste:"+k]||{rev:0,items:["","",""]};
  return {rev:entry.rev,likes:entry.items[0],dislikes:entry.items[1],avoid:entry.items[2],
   focus:entry.focus||"none",wheat:!!entry.wheat}
 })
}
function strategy(){
 const entry=weekly&&weekly["plan:settings"]||{rev:0,items:["balance",25,true]};
 return {rev:entry.rev,mode:entry.items[0],minutes:entry.items[1],leftovers:entry.items[2]}
}
function sharedIngredients(r){
 const staples=["salt","peber","olie","vand","olivenolie","smør"];
 return shoppingList([{recipe:r,portions:r.servings}],[]).map(x=>recipeKey(x.name))
  .filter(name=>!staples.includes(name))
}
function overlap(first,second){
 return first.filter(name=>second.includes(name))
}
function explainWeek(rows){
 const prefs=preferences(),settings=strategy(),used=[];
 rows.forEach((row,i)=>{
  const r=row.recipe,prev=rows[i-1];
  row.reasons=[];row.blocked=[];
  if(!r||row.skip)return;
  const taste=tasteMatch(r,row.home,prefs);
  row.blocked=taste.avoid;row.skipBread=taste.skipBread;row.nutrition=taste.nutrition;
  row.reasons.push.apply(row.reasons,taste.reasons);
  if(row.leftover){
   if(prev&&!prev.skip&&prev.recipe&&prev.recipe.id===r.id){
    prev.extra=row.portions;
    prev.reasons.unshift("Lav "+(prev.portions+row.portions)+" portioner i alt");
    row.reasons.push("Rester fra dagen før")
   }else row.orphan=true
  }
  if(!row.leftover&&row.quick&&r.minutes<=settings.minutes)row.reasons.push("Hurtig på en travl dag");
  if(taste.fans.length)row.reasons.push("Matcher "+taste.fans.length+" ved bordet");
  if(taste.dislikes.length)row.reasons.push("Mindre populær hos "+taste.dislikes.length);
  if(r.price==="Billig")row.reasons.push("Billig");
  if(r.category&&r.category!=="Andet")row.reasons.push(r.category);
  const ingredients=sharedIngredients(r),common=overlap(ingredients,used);
  if(!row.leftover&&common.length)row.reasons.push("Bruger også "+common.slice(0,2).join(" og "));
  used.push.apply(used,ingredients);
  if(!row.reasons.length)row.reasons.push(r.favorite?"Familiefavorit":"Passer til ugens menu")
 })
}

// Keep a bounded set of partial weeks. Reserve fixed meals even when they
// occur later in the week. Only an explicit pair can create a leftover day.
function suggestWeek(rows,swap,replan){
 const prefs=preferences(),settings=strategy(),last=new Map();
 for(const date of Object.keys(p)){
  if(date>=rows[0].date||!p[date].menu)continue;
  const key=recipeKey((linkedRecipe(p[date])||{}).name||p[date].menu);
  if(!last.has(key)||last.get(key)<date)last.set(key,date)
 }
 const open=rows.map((r,i)=>r.eligible&&!r.locked&&(swap===undefined?replan||!r.proposal:i===swap));
 const fixed=rows.filter((r,i)=>!open[i]&&!r.skip&&r.recipe).map(r=>r.recipe);
 const book=Object.values(recipes),ingredients=new Map(book.map(r=>[r.id,sharedIngredients(r)]));
 const market=marketFor(rows[0].date);
 const offers=(r,row)=>row.date<market.info.date?[]:market.deals(r,row.portions,row.corn);
 const reserved=[];
 rows.forEach((row,i)=>{
  if(!open[i]&&!row.skip&&row.recipe)reserved.push.apply(reserved,offers(row.recipe,row))
 });
 const save=settings.mode==="saving",green=settings.mode==="green";
 const candidates=rows.map((row,i)=>{
  if(!open[i])return [];
  const options=[];
  for(const r of book){
   if(swap!==undefined&&r.id===row.proposal)continue;
   const taste=tasteMatch(r,row.home,prefs);
   if(taste.avoid.length)continue;
   const previous=last.get(recipeKey(r.name));
   const age=previous?(Date.parse(row.date)-Date.parse(previous))/dayMs:30;
   let score=Math.min(age,30)-(age<7?40:0)+(r.favorite?10:0)+r.rating*2+
    (r.cook>=0&&profiles[r.cook]===row.chef?12:0)+(r.servings>=row.portions?4:0)-
    (i<5?r.minutes/10:0)+taste.priority+taste.fans.length*22-taste.dislikes.length*36;
   if(row.quick&&r.minutes>settings.minutes)score-=r.prep?65:85;
   if(r.price==="Billig")score+=save?25:3;
   if(r.price==="Dyr")score-=save?35:5;
   if(green&&["Vegetar","Fisk"].includes(r.category))score+=32;
   const deals=offers(r,row);
   score+=Math.min(2,deals.filter(q=>q.best).length)*(save?10:5);
   if(replan&&r.id===row.proposal)score-=8;
   options.push({r,score,deals})
  }
  return options.sort((a,b)=>b.score-a.score||a.r.id-b.r.id)
 });
 const allowPair=settings.leftovers&&swap===undefined;
 let states=[{score:0,deals:reserved,used:fixed,plan:[],paired:rows.some((r,i)=>!open[i]&&r.leftover)}];
 for(let i=0;i<7;i++){
  const row=rows[i],next=[];
  for(const s of states){
   const prev=s.plan[i-1];
   if(!open[i]||!candidates[i].length){
    next.push(Object.assign({},s,{plan:s.plan.concat({r:open[i]||row.skip?null:row.recipe})}));
    continue
   }
   for(const option of candidates[i].slice(0,32)){
    const r=option.r;
    let score=s.score+option.score;
    const repeated=s.used.some(x=>x.id===r.id);
    if(repeated)score-=500;
    if(r.category&&r.category!=="Andet"){
     const count=s.used.filter(x=>x.category===r.category).length;
     if(!count)score+=r.category==="Fisk"?28:r.category==="Vegetar"?22:10;
     if(count>=2)score-=green&&r.category==="Vegetar"?3:17;
     if(prev&&prev.r&&prev.r.category===r.category)score-=16
    }
    if(r.main&&s.used.some(x=>x.main&&recipeKey(x.main)===recipeKey(r.main)))score-=14;
    if(r.cuisine&&prev&&prev.r&&prev.r.cuisine===r.cuisine)score-=9;
    if(!repeated&&s.used.some(x=>overlap(ingredients.get(x.id),ingredients.get(r.id)).length))score+=save?15:6;
    if(!repeated&&option.deals.some(q=>sharesWithPlan(q,s.deals,market)))score+=save?12:6;
    next.push({score,deals:s.deals.concat(option.deals),used:s.used.concat(r),plan:s.plan.concat({r}),paired:s.paired})
   }
   if(allowPair&&!s.paired&&open[i-1]&&!rows[i-1].quick&&prev&&prev.r&&prev.r.batch&&(row.quick||save)){
    const r=prev.r,taste=tasteMatch(r,row.home,prefs);
    if(!taste.avoid.length)next.push({score:s.score+72+taste.priority+taste.fans.length*18-taste.dislikes.length*40,
     deals:s.deals.concat(offers(r,row)),used:s.used,plan:s.plan.concat({r,leftover:true}),paired:true})
   }
  }
  next.sort((a,b)=>b.score-a.score);
  states=next.slice(0,24)
 }
 const changes=[];
 states[0].plan.forEach((pick,i)=>{
  if(!open[i])return;
  const old=p[rows[i].date]||blank(rows[i].date);
  if(!pick.r&&(!old.proposal||swap!==undefined))return;
  const day=Object.assign({},old,{rev:old.rev+1});
  if(pick.r)day.proposal=pick.r.id;else delete day.proposal;
  if(pick.leftover)day.leftover=true;else delete day.leftover;
  changes.push(day)
 });
 return changes
}
