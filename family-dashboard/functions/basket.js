// Section overrides and known prices follow an exact consolidated line.
// Earlier purchases are estimates, never a new week's checkmarks.
function sectionFor(name){
 const rules=[
  ["Husholdning",/papir|rengøring|sæbe|opvask|vaskemiddel|tandpasta|skralde|affald|bleer|shampoo|folie|køkkenrulle|husholdning/],
  ["Frost",/frost|frosne|frossen|isterninger|iscreme|^is$/],
  ["Drikkevarer",/juice|saft|sodavand|vand$|øl$|vin$|kaffe|^te$/],
  ["Kolonial",/dåse|hakkede tomater|tomatpur|passata|kokosmælk|pasta|ris$|penne|spaghetti|mel$|sukker|krydder|olie|salt|peber$|havregryn|linser|bønner|kikærter|majs|nudler|lasagneplader|bouillon|soja|ketchup|eddike|spidskommen|paprika|oregano|chili|sauce|karry|honning|müsli|marmelade/],
  ["Mejeri og æg",/mælk|smør|yoghurt|fløde|skyr|cremefraiche|creme fraiche|mozzarella|ost$|æg$|feta|parmesan/],
  ["Kød og fisk",/kylling|fisk|laks|torsk|tun$|reje|kød|bacon|skinke|pølse|kalkun|okse|svine|grise/],
  ["Brød",/brød|tortilla|wrap|bolle|pizzadej|baguette/],
  ["Frugt og grønt",/kartof|løg|salat|kål|æble|pære|appelsin|banan|druer|bær|avocado|citron|lime|tomat|guler|agurk|peberfrugt|squash|broccoli|porre|champignon|spinat|basilikum|persille|dild|purløg|ingefær|koriander|grønt|blomkål|ærter/]
 ];
 const rule=rules.find(x=>x[1].test(recipeKey(name)));
 return rule?rule[0]:"Andet"
}
function pantry(){
 return weekly["shop:pantry"]||{kind:"pantry",key:"shop:pantry",rev:0,limit:null,items:[]}
}
function basket(from){
 return Object.assign({kind:"checks",key:from,rev:0,items:[],stock:[],extra:[],lines:[],limit:null},weekly[from])
}
// Compare identical subsets. A single known price can guide the trip but
// cannot establish a saving. Entered prices carry no store information.
function compareStores(items){
 const totals={count:0,mixed:0,Lidl:0,Netto:0,saving:null};
 for(const item of items){
  if(!item.store||item.other==null)continue;
  totals.count++;
  totals.mixed+=item.price;
  totals.Lidl+=item.store==="Lidl"?item.price:item.other;
  totals.Netto+=item.store==="Netto"?item.price:item.other
 }
 if(totals.count)totals.saving=Math.min(totals.Lidl,totals.Netto)-totals.mixed;
 return totals
}
function assignStores(items){
 const ties=[],counts={Lidl:0,Netto:0};
 for(const item of items){
  if(item.stock||item.entered!==null)continue;
  if(item.quote){
   if(item.alternative&&item.alternative.total===item.price){
    ties.push(item);continue
   }
   item.store=item.quote.store;
   item.other=item.alternative?item.alternative.total:null
  }
  if(item.store)counts[item.store]++
 }
 // Put equal prices where more of the trip is already going.
 const preferred=counts.Netto>counts.Lidl?"Netto":"Lidl";
 for(const item of ties){
  if(item.quote.store!==preferred){
   const tmp=item.quote;item.quote=item.alternative;item.alternative=tmp
  }
  item.store=preferred;item.other=item.price
 }
}
function staplesFor(from){
 const list=basket(from);
 return pantry().items.filter(x=>x.from===from||x.repeat&&x.from<from||list.extra.includes(x.id))
}
function groceries(from,rows){
 const base=pantry(),list=basket(from);
 const market=marketFor(from);
 const items=shoppingList(rows,list.items,staplesFor(from));
 const saved=new Map(list.lines.map(x=>[x.id,x]));
 const past=new Map();
 for(const date of Object.keys(weekly).filter(k=>k<from&&weekly[k].kind==="checks").sort()){
  const entry=weekly[date];
  for(const x of entry.lines||[]){
   if(x.price!==null&&entry.items.includes(x.id))past.set(x.id,x.price)
  }
 }
 const budget={standard:base.limit,override:list.limit,limit:list.limit===null?base.limit:list.limit,
  total:0,cart:0,missing:0,cartMissing:0,estimated:0};
 for(const item of items){
  const line=saved.get(item.id);
  item.stock=list.stock.includes(item.id);
  item.section=(line&&line.section)||item.section||sectionFor(item.name);
  item.customSection=line?line.section:"";
  item.entered=line?line.price:null;
  if(item.estimate===undefined)item.estimate=past.has(item.id)?past.get(item.id):null;
  if(item.done&&line&&line.snapshot!=null){
   item.estimate=line.snapshot;
   if(line.store&&item.entered===null&&!item.stock){
    item.store=line.store;item.other=line.other
   }
  }
  if(!item.done&&!item.stock){
   item.quote=market.quote(item);
   if(item.quote){
    item.estimate=item.quote.total;
    const other=market.info.stores.find(store=>store!==item.quote.store);
    if(other)item.alternative=market.quote(item,other)
   }
  }
  item.price=item.entered===null?item.estimate:item.entered;
  if(item.stock)continue;
  if(item.price===null){
   budget.missing++;if(item.done)budget.cartMissing++
  }else{
   budget.total+=item.price;
   if(item.entered===null)budget.estimated++;
   if(item.done)budget.cart+=item.price
  }
 }
 items.sort((a,b)=>shopSections.indexOf(a.section)-shopSections.indexOf(b.section)||a.name.localeCompare(b.name,"da"));
 const shopping={market:market.info,budget,sections:shopSections,units:stapleUnits,staples:base.items,pantryRev:base.rev,rev:list.rev};
 assignStores(items);
 if(market.info.stores.length===2){
  shopping.comparison=compareStores(items);
  shopping.remaining=compareStores(items.filter(item=>!item.done))
 }
 return {items,shopping}
}
function updateShopping(a,rows){
 const base=pantry(),list=basket(a.from);
 const bad=()=>reply(400,{error:"Tjek vare, beløb og antal."});
 if(a.op==="staple"||a.op==="deleteStaple"||a.op==="defaultBudget"){
  if(a.rev!==base.rev)return conflict();
  const next=Object.assign({},base,{items:base.items.slice(),rev:base.rev+1});
  if(a.op==="defaultBudget"){
   if(!validMoney(a.limit))return bad();
   next.limit=a.limit
  }else{
   const i=next.items.findIndex(x=>x.id===a.id);
   if(i<0&&a.id!==0)return conflict();
   if(a.op==="deleteStaple"){
    if(i<0)return bad();
    next.items.splice(i,1)
   }else{
    const staple={id:i<0?next.rev:a.id,name:typeof a.name==="string"?a.name.trim():"",
     quantity:a.quantity,unit:a.unit,section:a.section,price:a.price,repeat:a.repeat,
     from:i<0?a.from:next.items[i].from};
    if(!validStaple(staple))return bad();
    if(next.items.some(x=>x.id!==staple.id&&shoppingKey(x.name)===shoppingKey(staple.name)))
     return reply(400,{error:"Varen findes allerede under basisvarer."});
    if(i<0)next.items.push(staple);else next.items[i]=staple
   }
  }
  return saveWeekEntry(next)
 }
 if(a.op==="market"){
  if(a.rev!==list.rev)return conflict();
  if(!Array.isArray(a.stores)||typeof a.deals!=="boolean"||typeof a.trip!=="string")return bad();
  list.trip=a.trip;list.stores=a.stores;list.deals=a.deals
 }else if(a.op==="budget"){
  if(a.rev!==list.rev)return conflict();
  if(!validMoney(a.limit))return bad();
  list.limit=a.limit
 }else if(a.op==="need"){
  if(!base.items.some(x=>x.id===a.id)||a.pantryRev!==base.rev)return conflict();
  if(!list.extra.includes(a.id))list.extra=list.extra.concat(a.id)
 }else{
  const item=groceries(a.from,rows).items.find(x=>x.id===a.id);
  if(!item)return conflict();
  const current=list.lines.find(x=>x.id===item.id);
  const entry={id:item.id,price:current?current.price:null,section:current?current.section:""};
  if(a.op==="check"){
   if(typeof a.done!=="boolean"||item.stock)return conflict();
  }else if(a.op==="line"){
   if(a.rev!==list.rev||a.pantryRev!==base.rev)return conflict();
   if(!validMoney(a.price)||typeof a.done!=="boolean"||typeof a.stock!=="boolean"||a.stock&&a.done||a.section!==""&&!shopSections.includes(a.section))return bad();
   entry.price=a.price;entry.section=a.section;
   list.stock=list.stock.filter(id=>id!==a.id);
   if(a.stock)list.stock.push(a.id)
  }else return bad()
  list.items=list.items.filter(id=>id!==a.id);
  if(a.done)list.items.push(a.id);
  // Freeze both pack totals on checkout, independently of purchase history.
  // Removing the check also removes the snapshot, even after quotes expire.
  if(a.done&&entry.price===null&&item.estimate!==null&&validMoney(item.estimate)){
   entry.snapshot=item.estimate;
   if(item.store){entry.store=item.store;entry.other=item.other}
  }
  list.lines=list.lines.filter(x=>x.id!==item.id);
  if(entry.price!==null||entry.section||entry.snapshot!=null)list.lines.push(entry)
 }
 list.rev++;
 return saveWeekEntry(list)
}
