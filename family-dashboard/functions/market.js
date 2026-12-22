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
 function quote(line,store){
  if(line.amount===null||line.amount<=0)return null;
  let best=null;
  for(const x of index.get(shoppingKey(line.name))||[]){
   if(x.unit!==line.unit||store&&x.store!==store)continue;
   const packs=Math.ceil(line.amount/x.size-1e-8),total=packs*x.price;
   if(packs<1||x.max&&packs>x.max||!validMoney(total))continue;
   if(!best||total<best.total||total===best.total&&x.offer&&!best.offer)
    best=Object.assign({},x,{packs,total})
  }
  return best
 }
 const unavailable=new Set(list.stock.concat(list.items,list.lines.filter(l=>l.price!==null).map(l=>l.id)));
 function deals(r,portions){
  if(!info.enabled||!info.offers.length)return [];
  return shoppingList([{recipe:r,portions}],[]).filter(l=>!unavailable.has(l.id)).map(l=>quote(l)).filter(q=>q&&q.offer)
 }
 return {info,quote,deals}
}
