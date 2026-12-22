"use strict";
// Runs outside the flow on Node 22. Only fixed public grocery searches leave the device.
const fs=require("node:fs");
const stores={Lidl:"71c90",Netto:"9ba51"};
const names=[
 "kartofler","små kartofler|babykartofler","løg","rødløg","porre|porrer","gulerod|gulerødder","tomat|tomater",
 "agurk|agurker","citron|citroner","lime","æble|æbler","broccoli","spidskål","avocado","squash","champignon","spinat",
 "peberfrugt","bananer|banan","hvidløg","ris|jasminris|basmatiris","spaghetti","penne","havregryn|finvalsede havregryn|grovvalsede havregryn",
 "hakkede tomater","kidneybønner","kikærter","kokosmælk","røde linser","mozzarella","revet ost","piskefløde",
 "æg|skrabeæg|frilandsæg","sødmælk","minimælk","letmælk","skummetmælk","smør","toiletpapir","rugbrød",
 "kyllingebryst|kyllingebrystfilet|kyllingebrystfileter","hakket oksekød","hakket grisekød|hakket svinekød",
 "bacon|bacon i skiver","laks|laksefilet|laksefileter","torsk|torskefilet","nudler","pizzadej","pitabrød","tortillas"
].map(s=>s.split("|"));
const aliases=new Map(names.flatMap(a=>a.map(k=>[k,a[0]])));
const dateFormat=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Copenhagen"});
const day=t=>dateFormat.format(new Date(t));
const hour=3600000;
function product(s){
 const key=s.toLowerCase().trim().replace(/\s+/g," ")
  .replace(/^(?:(?:danske?|økologiske?|øgo|dava|arla|karolines køkken|salling(?: princip)?|netto|madværket|rose|bakkedal|combino|milbona|vitasia|brunchy) )+/,"")
  .replace(/ (?:øko|\d+(?:[.,-]\d+)?\s*%(?: fedt)?)$/,"");
 return aliases.get(key)
}
function pack(n,u){
 const pair=new Map([["g",["g",1]],["kg",["g",1000]],["ml",["ml",1]],["cl",["ml",10]],["dl",["ml",100]],["l",["ml",1000]],["liter",["ml",1000]],["ltr",["ml",1000]],["pcs",["",1]],["stk",["",1]],["ruller",["rulle",1]]]).get(u.toLowerCase());
 if(!pair||!Number.isFinite(n)||n<=0||n>10000)return;
 const size=Math.round(n*pair[1]);
 if(size>0&&Math.abs(size-n*pair[1])<1e-6)return {size,unit:pair[0]}
}
function row(name,store,price,portion){
 if(!Object.hasOwn(stores,store)||typeof name!=="string"||name.length>100||!Number.isFinite(price)||price<0.01||price>10000||!portion)return;
 const key=product(name);
 if(key)return {key,name,store,price:Math.round(price*100),...portion}
}
function observation(x,now){
 if(x.price_status!=="observed"||x.store==="Lidl"&&x.lidl_availability!=="in_store")return;
 const seen=x.price_last_seen_at;
 if(!/^\d{4}-\d\d-\d\d$/.test(seen)||seen<day(now-72*hour)||seen>day(now))return;
 const m=/^(\d+(?:[.,]\d+)?)\s*([a-z]+)\.?$/i.exec(x.size);
 if(!m)return;
 const item=row(x.name,x.store,x.price,pack(Number(m[1].replace(",",".")),m[2]));
 if(item)return {...item,seen,reduced:x.old_price>x.price}
}
function flyer(x,cat,store){
 const q=x.quantity,s=q?.size,p=q?.pieces;
 if(x.dealer_id!==stores[store]||x.catalog_id!==cat.id||x.store_id||x.pricing?.currency!=="DKK"||
  !s||s.from!==s.to||p?.from!==1||p.to!==1||p.min>1||!q.unit?.symbol||
  p.max!=null&&(!Number.isInteger(p.max)||p.max<1)||
  /lidl\s*plus|netto\s*\+|medlem|kupon|app[- ]?pris|kun med|frit valg|ved køb|pr\.?\s*1\/2/i.test(x.heading+" "+x.description)||
  /(?:maks|max)\.?\s*\d/i.test(x.description)&&!p.max)return;
 const item=row(x.heading,store,x.pricing.price,pack(s.from,q.unit.symbol));
 if(!item)return;
 const start=day(Math.max(Date.parse(x.run_from),Date.parse(cat.run_from)));
 const end=day(Math.min(Date.parse(x.run_till),Date.parse(cat.run_till)));
 if(start<=end)return {...item,start,end,max:p.max||null,offer:Date.parse(end)-Date.parse(start)<15*86400000&&!/fast lav pris/i.test(cat.label)}
}
async function get(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(8000),redirect:"error",headers:{"User-Agent":"FamilieHousehold/1.0"}});
 if(!r.ok)throw Error(String(r.status));
 let bytes=0;
 const chunks=[];
 for await(const chunk of r.body){
  bytes+=chunk.length;
  if(bytes>6000000)throw Error("size");
  chunks.push(chunk)
 }
 return JSON.parse(Buffer.concat(chunks).toString())
}
async function catalogues(store,now){
 const root="https://squid-api.tjek.com/v2/";
 const cats=await get(root+"catalogs?dealer_ids="+stores[store]+"&limit=100");
 const items=[];
 for(const cat of cats.slice(0,10)){
  if(!/^[\w-]{1,60}$/.test(cat.id)||day(cat.run_till)<day(now)||/nonfood/i.test(cat.label))continue;
  for(let offset=0;offset<600;offset+=100){
   const rows=await get(root+"offers?catalog_id="+cat.id+"&limit=100&offset="+offset);
   for(const x of rows){
    const item=flyer(x,cat,store);
    if(item&&item.end>=day(now))items.push(item)
   }
   if(rows.length<100||offset+100>=cat.offer_count)break
  }
 }
 return items.slice(0,150)
}
async function prices(now){
 const items=new Map();
 let failures=0;
 for(const [term] of names){
  try{
   const data=await get("https://madpris.gratis.dk/api/products?stores=Lidl,Netto&sort=price&order=asc&q="+encodeURIComponent(term));
   for(const x of data.products){
    const item=observation(x,now);
    if(!item)continue;
    const k=JSON.stringify([item.key,item.size,item.unit,item.store]);
    if(!items.has(k)||items.get(k).price>item.price)items.set(k,item)
   }
  }catch(e){
   if(e.message==="429"||++failures>=3)throw e
  }
  await new Promise(resolve=>setTimeout(resolve,300))
 }
 if(failures)throw Error("incomplete");
 return [...items.values()].slice(0,250)
}
async function refresh(file,now=Date.now()){
 let cache={};
 try{cache=JSON.parse(fs.readFileSync(file,"utf8"))}catch{}
 function save(){
  fs.writeFileSync(file+".tmp",JSON.stringify(cache),{mode:0o600});
  fs.renameSync(file+".tmp",file)
 }
 const sources=["Lidl","Netto","Madpris"];
 const jobs=sources.filter(k=>!(cache[k]?.attempt>now-6*hour&&cache[k].attempt<=now));
 for(const k of jobs)cache[k]={...cache[k],attempt:now};
 if(jobs.length)save();
 await Promise.all(jobs.map(async k=>{
  try{
   const items=k==="Madpris"?await prices(now):await catalogues(k,now);
   cache[k]={attempt:now,at:now,items}
  }catch{cache[k].failed=true}
 }));
 if(jobs.length)save();
 return cache
}
if(process.argv[1]==="family-market"){
 refresh(process.argv[2]).then(cache=>console.log(JSON.stringify(cache))).catch(()=>{process.exitCode=1})
}
module.exports={observation,flyer,refresh};
