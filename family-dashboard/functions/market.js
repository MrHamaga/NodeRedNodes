// The shopping date belongs to the basket. Use civil dates in Copenhagen,
// including at the DST boundary. A past shopping date cannot attract a new deal.
function marketFor(from){
 const list=basket(from),now=Date.now(),today=localMoment(now).slice(0,10);
 const sunday=dayKey(Date.parse(from)-dayMs);
 const date=list.trip||(today>sunday&&today<=dayKey(Date.parse(from)+6*dayMs)?today:sunday),cache=flow.get("market")||{};
 const info={date,past:date<today,enabled:list.deals!==false,stores:list.stores||["Lidl","Netto"],sources:[],offers:[],count:0};
 const index=new Map();
 for(const source of ["Lidl","Netto","Madpris"]){
  const feed=cache[source],fresh=feed&&feed.at<=now&&now-feed.at<=30*3600000;
  info.sources.push({source,at:fresh?localMoment(feed.at):"",failed:!fresh||!!feed.failed});
  if(!fresh||date<today)continue;
  for(const x of feed.items){
   if(!info.stores.includes(x.store))continue;
   if(x.seen){
    if(x.reduced&&date!==today||x.seen>today||x.seen<dayKey(Date.parse(today)-3*dayMs))continue
   }else if(x.start>date||x.end<date)continue;
   if(!index.has(x.key))index.set(x.key,[]);
   index.get(x.key).push(x);
   if(x.offer)info.offers.push(x);
   info.count++
  }
 }
 info.offers.sort((a,b)=>a.key.localeCompare(b.key,"da")||a.price-b.price);
 function quotes(line,store){
  if(line.amount===null||line.amount<=0)return [];
  const matches=[];
  for(const x of index.get(shoppingKey(line.name))||[]){
   if(x.unit!==line.unit||store&&x.store!==store)continue;
   const packs=Math.ceil(line.amount/x.size-1e-8),total=packs*x.price;
   if(packs<1||x.max&&packs>x.max||!validMoney(total))continue;
   matches.push(Object.assign({},x,{packs,total}))
  }
  return matches.sort((a,b)=>a.total-b.total||Number(!!b.offer)-Number(!!a.offer))
 }
 function quote(line,store){
  return quotes(line,store)[0]||null
 }
 const unavailable=new Set(list.stock.concat(list.items,list.lines.filter(l=>l.price!==null).map(l=>l.id)));
 const cacheByMeal=new Map();
 function deals(r,portions,corn){
  if(!info.enabled||!info.offers.length)return [];
  const key=r.id+"-"+portions+"-"+corn;
  if(!cacheByMeal.has(key)){
   const matches=[];
   for(const line of shoppingList([{recipe:r,portions,corn}],[])){
    if(unavailable.has(line.id))continue;
    // A larger promotional pack may win only after two meals are combined.
    const priced=quotes(line);
    for(const q of priced)if(q.offer&&!matches.some(x=>samePack(x,q)))
     matches.push(Object.assign({amount:line.amount,separate:priced[0].total,separatePacks:priced[0].packs,best:q===priced[0]},q))
   }
   cacheByMeal.set(key,matches)
  }
  return cacheByMeal.get(key)
 }
 return {info,quote,deals,unavailable}
}
// Only count a shared pack when the same offer covers both portions with
// fewer packs than buying for each dinner separately.
function samePack(a,b){
 return a.key===b.key&&a.store===b.store&&a.name===b.name&&a.unit===b.unit&&a.size===b.size&&a.price===b.price
}
function sharedPack(a,b){
 if(!samePack(a,b))return false;
 const packs=Math.ceil((a.amount+b.amount)/a.size-1e-8);
 return packs<a.packs+b.packs&&packs<a.separatePacks+b.separatePacks&&(!a.max||packs<=a.max)&&packs*a.price<a.separate+b.separate
}
function sharesWithPlan(q,deals,market){
 const amount=deals.reduce((sum,d)=>sum+(samePack(q,d)?d.amount:0),0);
 if(!amount)return false;
 const price=n=>market.quote({name:q.key,unit:q.unit,amount:n});
 const prior=price(amount),combined=price(amount+q.amount);
 return prior&&combined&&samePack(q,combined)&&sharedPack(q,Object.assign({},q,{amount,separate:prior.total,separatePacks:prior.packs,packs:Math.ceil(amount/q.size-1e-8)}))
}
function offerIdeas(rows){
 const from=rows[0].date,market=marketFor(from);
 if(!market.info.enabled||!market.info.offers.length)return [];
 const prefs=preferences(),settings=strategy(),book=Object.values(recipes);
 const today=localMoment(Date.now()).slice(0,10);
 const planned=new Set(rows.filter(x=>x.recipe&&!x.skip).map(x=>x.recipe.id));
 const choices=rows.map((row,i)=>{
  if(row.skip||row.poll||row.leftover||row.date<market.info.date||row.date<today)return [];
  const flexible=row.eligible&&!row.locked&&!(rows[i+1]&&rows[i+1].leftover);
  const options=[];
  for(const r of book){
   const keep=row.recipe&&row.recipe.id===r.id;
   if(!keep&&(!flexible||planned.has(r.id)||row.quick&&r.minutes>settings.minutes))continue;
   const taste=tasteMatch(r,row.home,prefs);
   if(taste.avoid.length)continue;
   const score=(keep?40:row.proposal?-25:0)+taste.priority/2+taste.fans.length*8-taste.dislikes.length*12+
    (r.favorite?6:0)+r.rating-r.minutes/15;
   for(const q of market.deals(r,row.portions,row.corn)){
    options.push({day:i,r,keep:!!keep,score,q,taste})
   }
  }
  return options.sort((a,b)=>b.score-a.score||a.r.id-b.r.id).slice(0,12)
 });
 const candidates=[];
 choices.forEach((options,i)=>{
  for(const first of options){
   if(first.q.best)candidates.push({parts:[first],score:first.score});
   for(let j=i+1;j<choices.length;j++){
    for(const second of choices[j]){
     if(first.r.id!==second.r.id&&sharedPack(first.q,second.q))
      candidates.push({parts:[first,second],score:60+first.score+second.score-(j-i)})
    }
   }
  }
 });
 const ideas=[],seen=new Set(),extras=staplesFor(from);
 // Recheck the consolidated purchase, including other dinners and pantry
 // items, before advertising a pack size, limit or price.
 for(const candidate of candidates.sort((a,b)=>b.score-a.score).slice(0,100)){
  const parts=candidate.parts,q=parts[0].q;
  const key=parts.map(x=>x.r.id).sort().join(",")+"-"+q.key;
  if(seen.has(key))continue;
  const proposed=rows.slice();
  for(const x of parts)proposed[x.day]=Object.assign({},rows[x.day],{recipe:x.r});
  const line=shoppingList(proposed,[],extras).find(l=>shoppingKey(l.name)===q.key&&l.unit===q.unit);
  if(!line||market.unavailable.has(line.id))continue;
  const purchase=market.quote(line);
  if(!purchase||!purchase.offer||!samePack(q,purchase))continue;
  const packs=parts.reduce((sum,x)=>sum+x.q.separatePacks,0);
  if(parts.length===2&&purchase.packs>=packs)continue;
  const separate=parts.reduce((sum,x)=>sum+x.q.separate,0);
  if(parts.length===2&&purchase.total>=separate)continue;
  const picks=parts.map(x=>({day:x.day,id:x.r.id,rev:x.r.rev,name:x.r.name,minutes:x.r.minutes,
   amount:x.q.amount,keep:x.keep,nutrition:x.taste.nutrition,reasons:x.taste.reasons,skipBread:x.taste.skipBread}));
  ideas.push({date:market.info.date,picks,offer:purchase,packSaving:parts.length===2?separate-purchase.total:0,fewer:Math.max(0,packs-purchase.packs)});
  seen.add(key);
  if(ideas.length===5)break
 }
 return ideas
}
