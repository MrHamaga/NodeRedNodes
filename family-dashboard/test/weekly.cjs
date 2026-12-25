'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {nodes,html}=require('../build.cjs').build();
const site=require('../site.example.json'),profiles=site.people.map(x=>x.id);
const functions=new Map(nodes.filter(n=>n.func).map(n=>[n.name,new Function('msg','node','flow','Date',n.func)]));
let now,serial=0;
class Clock extends Date{static now(){return now}}
const flow=new Map(),weeklyLog=[],mealLog=[],recipeLog=[];
function run(name,msg){return functions.get(name)(msg,{status(){}},flow,Clock)}
function restart(){
 flow.clear();
 run('Indlæs madplan',{payload:mealLog.join('\n')});
 run('Indlæs opskrifter',{payload:recipeLog.join('\n')});
 run('Indlæs ugeplan',{payload:weeklyLog.join('\n')});
 assert(flow.get('ready')&&flow.get('weekData')&&flow.get('recipes'));
}
function api(payload,query={},timer=false,fail=false){
 const req=timer?undefined:{headers:{'x-familie':'1','content-type':'application/json',host:site.server},
  socket:{remoteAddress:'127.0.0.1'},method:payload?'POST':'GET',query};
 const result=run('Tjek dag og version',{_msgid:String(++serial),req,payload,topic:timer?'weekly-clock':''});
 if(!result)return;
 const [res,meal,recipe,weekly]=result;
 if(res)return res;
 const write=meal||recipe||weekly;
 if(fail)write.error={code:'DISK'};else (meal?mealLog:recipe?recipeLog:weeklyLog).push(write.payload);
 return run(meal?'Bekræft gemt':recipe?'Bekræft opskrift':'Bekræft ugeændring',write)
}
const tick=stamp=>{now=Date.parse(stamp);api(null,{},true)};
const from='2026-12-28',days=Array.from({length:7},(_,i)=>new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10));
const get=()=>api(null,{from,weekly:'1'}).payload;
const post=(op,fields={})=>api({action:'week',from,op,...fields}).statusCode;
const record=(i,update)=>assert.equal(api({date:days[i],home:'0000',menu:'',cook:'',rev:0,...update}).statusCode,200);
const routine=(day,name)=>({name,day,start:'',end:'',skip:true});
const choices=w=>({revs:w.rows.map(r=>r.rev),choices:w.rows.map(r=>r.proposal?{id:r.proposal,rev:r.recipe.rev,chef:r.chef}:null)});
function setup(){
 recipeLog.length=0;
 weeklyLog.length=mealLog.length=0;restart();now=Date.parse('2026-12-25T10:00:00Z');
 assert.equal(post('routine',{person:0,rev:0,items:[routine(0,'Håndbold'),routine(3,'Løb')]}),200);
 assert.equal(post('routine',{person:2,rev:0,items:[routine(0,'Musik'),routine(1,'Dans')]}),200);
 assert.equal(post('routine',{person:0,rev:0,items:[]}),409);
 assert.equal(post('routine',{person:3,rev:0,items:[{...routine(0,'Tennis'),start:'26:10'}]}),400);
 record(0,{home:'1110'});record(1,{home:'0212'});record(2,{home:'1102',menu:'Pasta med tomat og mozzarella',cook:profiles[1]});
 record(4,{cook:'takeaway'});record(5,{home:'2222'});
 assert.equal(api({date:days[6],rev:0,action:'poll',ids:[1,2]}).statusCode,200);
}
// The weekly TV conversation always targets the next Copenhagen Monday.
function checkWeekConversation(){
 setup();
 const view=()=>api(null,{attendance:"1",planning:"1"}).payload.next;
 const edit=(day,person,value="1")=>({day,person,before:"0",value});
 const save=(edits,fail=false)=>api({action:"weeklyAttendance",from,edits}, {},false,fail);
 record(3,{cook:'ude'});
 for(const [stamp,prefer] of [['24T22:59',false],['24T23:00',true],['26T18:00',true],['27T22:59',true]]){
  now=Date.parse('2026-12-'+stamp+'Z');
  assert.equal(view().from,from);assert.equal(view().prefer,prefer);
 }
 assert.equal(view().days[0].activities[0],'Håndbold');
 assert.equal(view().days[3].out,true);
 assert.equal(save([]).statusCode,400);
 assert.equal(save([edit(1,0,'0')]).statusCode,400);
 assert.equal(save([{...edit(0,0),before:'1'}]).statusCode,400);
 assert.equal(save([edit(3,0)]).statusCode,409);
 assert.equal(save([edit(0,3),edit(1,1)]).statusCode,409);
 assert.equal(view().days[0].home,'1110');
 const edits=[edit(0,3),edit(1,0,'2'),edit(2,2),edit(6,1)];
 assert.deepEqual(save(edits).payload,{saved:true});
 assert.equal(save(edits).statusCode,409);
 restart();
 assert.deepEqual(view().days.map(d=>d.home),['1111','2212','1112','0000','0000','2222','0100']);
 assert.equal(flow.get('dinners')[days[2]].cook,profiles[1]);
 assert(flow.get('dinners')[days[6]].poll);
 assert.equal(save([edit(6,0)],true).statusCode,503);
 restart();assert.equal(view().days[6].home,'0100');
 assert.equal(save([edit(4,0),edit(4,1),edit(4,2),edit(4,3),edit(6,0),edit(6,2),edit(6,3)]).statusCode,200);
 assert.equal(view().prefer,false);
 now=Date.parse('2026-12-27T23:00:00Z');
 assert.equal(view().from,'2027-01-04');
 assert.equal(save([edit(6,0)]).statusCode,409);
 now=Date.parse('2026-03-29T21:59:00Z');
 assert.equal(view().from,'2026-03-30');assert(view().prefer);
 now+=60000;
 assert.equal(view().from,'2026-04-06');assert(!view().prefer);
}
checkWeekConversation();
// Today's confirmation uses a stale-write check on the whole day.
function checkConversation(){
 setup();
 const snapshot=()=>api(null,{attendance:"1"}).payload;
 const save=(d,home,fail=false)=>api({action:"attendance",date:d.date,rev:d.rev,before:d.home,home,
  cook:"ude",menu:"ignored"}, {},false,fail);
 const first=snapshot();
 assert.deepEqual(first,{date:"2026-12-25",rev:0,home:"0000",out:false,cook:-1,names:site.people.map(x=>x.name)});
 for(const invalid of ["0000","yyyn",1234,null,"11111"])assert.equal(save(first,invalid).statusCode,400);
 assert.equal(save(first,"1200").statusCode,200);
 assert.equal(save(first,"2222").statusCode,409);
 restart();assert.equal(snapshot().home,"1200");
 assert.equal(save(snapshot(),"0000").statusCode,400);
 const edited=snapshot();
 now=Date.parse('2026-12-25T23:00:00Z');
 assert.equal(snapshot().date,'2026-12-26');
 assert.equal(save(edited,'1211').statusCode,409);
 record(2,{home:'1102',menu:'Suppe',cook:profiles[1],rev:1});
 now=Date.parse('2026-12-30T14:00:00Z');
 const saved=save(snapshot(),'1122').payload.day;
 assert.equal(saved.menu,'Suppe');assert.equal(saved.cook,profiles[1]);
 now=Date.parse('2026-12-28T14:00:00Z');
 const poll=api({action:'poll',date:days[0],rev:1,ids:[1,2]}).payload.day.poll;
 assert.deepEqual(save(snapshot(),'1111').payload.day.poll,poll);
 record(3,{cook:'ude'});
 now=Date.parse('2026-12-31T14:00:00Z');
 assert(snapshot().out);assert.equal(save(snapshot(),'1111').statusCode,409);
 now=Date.parse('2027-01-02T14:00:00Z');
 assert.equal(save(snapshot(),'1111',true).statusCode,503);
 restart();assert.equal(snapshot().home,'2222');
}
checkConversation();
function phaseFive(){
 weeklyLog.length=mealLog.length=0;restart();now=Date.parse('2026-12-25T10:00:00Z');
 const taste=(person,rev,likes,avoid)=>post('taste',{person,rev,likes,dislikes:'ris',avoid});
 assert.equal(post('routine',{person:0,rev:0,items:[routine(0,'Sport'),routine(3,'Løb')]}),200);
 assert.equal(post('routine',{person:2,rev:0,items:[routine(0,'Musik'),routine(1,'Dans')]}),200);
 assert.equal(taste(0,0,'torsk',''),200);
 assert.equal(taste(0,0,'andet',''),409);
 assert.equal(taste(1,0,'x'.repeat(241),''),400);
 assert.equal(taste(1,0,'','laks'),200);
 assert.equal(post('strategy',{rev:0,mode:'saving',minutes:100,leftovers:true}),400);
 assert.equal(post('strategy',{rev:0,mode:'balance',minutes:25,leftovers:true}),200);
 record(0,{home:'1011'});record(3,{home:'1221'});
 restart();
 assert.equal(get().routines[0].items.length,2);
 assert.equal(get().preferences[0].likes,'torsk');
 assert.equal(get().preferences[1].avoid,'laks');
 assert.equal(get().preferences[2].likes,'');
 tick('2026-12-27T13:00:00Z');
 const week=get(),pair=week.rows.findIndex(r=>r.leftover);
 assert.equal(week.rows[0].recipe.id,10);
 assert(week.rows.every(r=>!r.blocked.length));
 assert(week.rows.every(r=>!r.quick||r.recipe.minutes<=25||r.leftover));
 assert.equal(pair,3);
 assert.equal(week.rows[2].extra,2);
 assert.equal(week.rows[2].proposal,week.rows[3].proposal);
 assert.equal(week.rows[3].portions,2);
 assert.equal(post('lock',{day:pair,...choices(week)}),200);
 assert.equal(post('swap',{day:2,...choices(get())}),400);
 assert.equal(post('replan',choices(get())),200);
 restart();
 const locked=get();
 assert(locked.rows[2].locked&&locked.rows[3].locked);
 assert.equal(locked.rows[3].proposal,week.rows[3].proposal);
 assert.equal(taste(0,1,'',locked.rows[0].recipe.name),200);
 assert.deepEqual(get().rows[0].blocked,[0]);
 assert.equal(post('approve',choices(locked)),409);
 assert.equal(post('replan',choices(get())),200);
 const final=get();
 assert.notEqual(final.rows[0].proposal,locked.rows[0].proposal);
 assert.equal(post('approve',choices(final)),200);restart();
 assert.deepEqual(get().items,final.items);
 assert(get().rows[3].menu.startsWith('Rester'));
 assert.equal(get().rows[2].extra,2);
 assert.equal(post('strategy',{rev:1,mode:'green',minutes:30,leftovers:false}),200);
 assert.equal(post('strategy',{rev:1,mode:'saving',minutes:25,leftovers:false}),409);
 assert.equal(get().strategy.mode,'green');
 const match=new Function(fs.readFileSync('web/nutrition.js','utf8')+'\n'+fs.readFileSync('web/taste.js','utf8')+';return tasteMatch')();
 const prefs=get().preferences,fish=flow.get('recipes')[4];
 assert.deepEqual(match(fish,'1011',prefs).avoid,[1]);
 assert.deepEqual(match(fish,'1211',prefs).avoid,[]);
 console.log('PASS individual preferences, exclusions, planned portions, protected pairs, strategy and stale approval')
}
phaseFive();
setup();
tick('2026-12-27T12:59:59Z');
assert(!get().rows.some(r=>r.proposal));
tick('2026-12-27T13:00:00Z');
const initial=mealLog.length;
tick('2026-12-27T13:01:00Z');assert.equal(mealLog.length,initial);
restart();
const w=get();
assert.deepEqual(w.rows.map(r=>!!r.proposal),[true,true,false,true,false,false,false]);
assert.equal(w.rows[0].chef,profiles[1]);assert.equal(w.rows[1].chef,'');
assert.equal(w.rows[0].portions,4);assert.equal(w.rows[1].portions,2);assert.equal(w.rows[5].portions,0);
assert(w.rows[0].recipe.minutes<=25);
assert.equal(new Set(w.rows.filter(r=>r.recipe).map(r=>r.recipe.id)).size,4);
assert(w.rows[6].poll);
assert.equal(post('swap',{day:0,...choices(w)}),200);
assert.notEqual(get().rows[0].proposal,w.rows[0].proposal);
assert.equal(post('approve',choices(w)),409);
const edit={day:0,person:3,before:'0',value:'2'};
assert.equal(post('answers',{edits:[edit]}),200);
assert.equal(post('answers',{edits:[{...edit,day:1,person:0},edit]}),409);
assert.equal(get().rows[1].home,'0212');
assert.equal(get().rows[0].portions,3);
assert.equal(post('approve',choices(get())),200);restart();
assert.equal(get().rows[0].cook,profiles[1]);assert.equal(get().rows[0].home,'1112');
assert.equal(get().rows[2].menu,'Pasta med tomat og mozzarella');
assert.equal(get().rows[6].poll,true);
const first=get().items[0];
assert.equal(post('check',{id:first.id,done:true}),200);
restart();assert.equal(get().items[0].done,true);
assert.equal(post('check',{id:'fake',done:true}),409);
const shop=new Function(fs.readFileSync('functions/recipes.js','utf8')+fs.readFileSync('functions/shopping.js','utf8')+'\nreturn shoppingList;')();
const rows=['500 g ris\n2 dl mælk\n1 dåse majs\n1/2 løg\nSalt','1 kg Ris\n0,4 l mælk\n1 dåse majs\n1 løg\nsalt'].map(ingredients=>({recipe:{servings:4,ingredients},portions:2}));
const find=(items,name)=>items.find(item=>item.name===name);
const items=shop(rows,[]);
assert.equal(items.length,5);
assert.equal(find(items,'ris').qty,'750 g');
assert.equal(find(items,'majs').qty,'1 dåse');
assert.equal(find(items,'mælk').qty,'300 ml');
assert.equal(find(items,'løg').qty,'1 stk.');
assert.equal(find(shop([rows[0]],[find(items,'ris').id]),'ris').done,false);
mealLog.length=0;restart();
tick('2027-03-28T11:59:00Z');assert.equal(mealLog.length,0);
tick('2027-03-28T12:00:00Z');assert.equal(Object.keys(flow.get('dinners')).length,7);
assert.ok(flow.get('dinners')['2027-03-29'].proposal);
console.log('PASS Copenhagen schedule and DST, protected days, swaps, attendance, conflicts, cook exclusions, portions and shared shopping');
function smartShopping(){
 weeklyLog.length=mealLog.length=0;restart();
 now=Date.parse('2026-12-25T10:00:00Z');
 const next='2027-01-04',following=()=>api(null,{weekly:'1',from:next}).payload;
 const add=(name,fields={})=>post('staple',{rev:get().shopping.pantryRev,id:0,name,quantity:1,unit:'stk',section:'',price:null,repeat:false,...fields});
 const line=(x,changes={})=>post('line',{id:x.id,rev:get().shopping.rev,pantryRev:get().shopping.pantryRev,
  price:null,section:'',stock:false,done:false,...changes});
 const item=name=>get().items.find(x=>x.name===name);
 assert.equal(get().shopping.budget.limit,null);
 assert.equal(add('Toiletpapir',{quantity:2,unit:'pakke',price:3995,repeat:true}),200);
 assert.equal(add(' toiletPAPIR '),400);
 assert.equal(add('Kaffe',{price:-1}),400);
 assert.equal(add('Kaffe',{price:0.1}),400);
 assert.equal(add('Kaffe',{section:'Ukendt'}),400);
 assert.equal(add('Kaffe',{quantity:0}),400);
 assert.equal(add('Kaffe',{rev:0}),409);
 assert.equal(add('Kaffe'),200);
 assert.equal(item('Toiletpapir').section,'Husholdning');
 assert.equal(item('Kaffe').section,'Drikkevarer');
 assert.equal(get().shopping.budget.missing,1);
 assert.equal(get().shopping.budget.total,3995);
 assert.equal(post('defaultBudget',{rev:2,limit:10000}),200);
 assert.equal(post('budget',{rev:0,limit:3500}),200);
 assert.equal(post('budget',{rev:0,limit:3200}),409);
 assert.equal(post('budget',{rev:1,limit:-1}),400);
 assert.equal(get().shopping.budget.limit,3500);
 assert.equal(following().shopping.budget.limit,10000);
 assert.equal(line(item('Kaffe'),{price:2800,done:true,section:'Kolonial'}),200);
 assert.equal(line(item('Kaffe'),{rev:1,price:0}),409);
 assert.equal(item('Kaffe').section,'Kolonial');
 assert.equal(get().shopping.budget.total,6795);
 assert.equal(get().shopping.budget.cart,2800);
 assert.equal(line(item('Toiletpapir'),{stock:true}),200);
 assert.equal(post('check',{id:item('Toiletpapir').id,done:true}),409);
 assert.equal(get().shopping.budget.total,2800);
 assert.equal(get().shopping.budget.missing,0);
 assert.equal(post('budget',{rev:get().shopping.rev,limit:null}),200);
 assert.equal(get().shopping.budget.limit,10000);
 restart();
 const later=following();
 assert.equal(later.items.length,1);assert(!later.items[0].done&&!later.items[0].stock);
 assert.equal(post('need',{from:next,id:item('Kaffe').staple,pantryRev:later.shopping.pantryRev}),200);
 assert.equal(following().shopping.budget.total,6795);
 assert.equal(following().shopping.budget.cart,0);
 assert.equal(following().shopping.budget.estimated,2);
 assert.equal(get().shopping.budget.cart,2800);
 assert.equal(post('deleteStaple',{id:item('Kaffe').staple,rev:0}),409);
 assert.equal(post('deleteStaple',{id:item('Kaffe').staple,rev:get().shopping.pantryRev}),200);
 assert(!item('Kaffe'));
 record(0,{menu:'Kylling i karry',home:'1111'});
 const rice=item('ris');
 assert.equal(rice.qty,'300 g');
 assert.equal(line(rice,{done:true,price:1000}),200);
 assert.equal(add('Ris',{quantity:1,unit:'kg',price:2500}),200);
 const combined=item('ris');
 assert.equal(combined.qty,'1,3 kg');assert.equal(combined.estimate,5000);
 assert(!combined.done&&combined.entered===null);
 assert.equal(post('check',{id:rice.id,done:true}),409);
 const first=get();
 restart();assert.deepEqual(get(),first);
 const stale=get().shopping;
 assert.equal(api({action:'week',from,op:'budget',limit:2000,rev:stale.rev},{},false,true).statusCode,503);
 restart();assert.deepEqual(get(),first);
 weeklyLog.length=mealLog.length=0;
 weeklyLog.push(JSON.stringify({kind:'checks',key:from,rev:1,items:[rice.id]}));
 restart();record(0,{menu:'Kylling i karry',home:'1111'});
 assert(item('ris').done&&get().shopping.budget.limit===null);
 assert.equal(get().shopping.budget.cartMissing,1);
 assert.equal(line(item('ris'),{price:0,done:true}),200);
 assert.equal(get().shopping.budget.cartMissing,0);
 console.log('PASS staple quantities, sections, weekly repeats, stock, price history, budget overrides and legacy checks')
}
smartShopping();

function samplePrices(){
 const {flyer,observation}=require('../functions/market-feed.cjs');
 const cat={id:'a',run_from:'2026-12-26T23:00:00+0000',run_till:'2026-12-27T22:59:59+0000',label:'Lidl avis'};
 const raw={...cat,heading:'Danske kartofler',catalog_id:'a',dealer_id:'71c90',description:'2 kg',
  pricing:{currency:'DKK',price:12.95},quantity:{unit:{symbol:'kg'},size:{from:2,to:2},pieces:{from:1,to:1,max:2}}};
 const deal=flyer(raw,cat,'Lidl');
 assert.equal(deal.start,'2026-12-27');assert.equal(deal.end,deal.start);assert.equal(deal.price,1295);
 for(const patch of [{heading:'Kartofler på glas'},{description:'Med Lidl Plus'},{dealer_id:'other'},
  {quantity:{...raw.quantity,size:{from:1,to:2}}},{pricing:{currency:'EUR',price:3}}]){
  assert.equal(flyer({...raw,...patch},cat,'Lidl'),undefined)
 }
 const obs={store:'Netto',name:'Kartofler',price_status:'observed',size:'1 kg',price_last_seen_at:'2026-12-25',price:11};
 assert(!observation({...obs,price_last_seen_at:'2026-12-18'},now));
 assert(!observation({...obs,store:'Lidl',lidl_availability:'future'},now));
 const payload=JSON.stringify({Lidl:{at:now,items:[deal]},Netto:{at:now,items:[
  {...deal,store:'Netto',start:from,end:from,price:500}]},Madpris:{at:now,items:[observation(obs,now)]}});
 run('Indlæs priser',{payload});
}
function marketTests(){
 weeklyLog.length=mealLog.length=0;restart();now=Date.parse('2026-12-25T10:00:00Z');
 samplePrices();
 const trip=(opts={})=>post('market',{trip:from,stores:['Netto'],deals:true,rev:get().shopping.rev,...opts});
 const item=()=>get().items[0];
 assert.equal(get().shopping.market.date,'2026-12-27');
 assert.equal(get().shopping.market.offers.length,1);
 assert.equal(post('staple',{rev:0,id:0,name:'Kartofler',quantity:3,unit:'kg',section:'',price:7000,repeat:false}),200);
 assert.equal(item().price,2590);assert.equal(item().quote.packs,2);assert.equal(item().alternative.total,3300);
 flow.get('market').Madpris.items[0].reduced=true;
 assert(!item().alternative);
 samplePrices();
 flow.get('market').Lidl.items[0].max=1;
 assert.equal(item().price,3300);
 samplePrices();
 assert.equal(trip({trip:'2026-12-39'}),400);assert.equal(trip({stores:['Other']}),400);
 assert.equal(trip({rev:77}),409);
 assert.equal(trip({trip:'2026-12-27'}),200);
 assert.equal(item().price,3300);assert(!item().quote.offer);
 assert.equal(trip(),200);restart();samplePrices();
 assert.equal(item().price,1000);assert.equal(get().shopping.market.date,from);
 assert.equal(post('check',{id:item().id,done:true}),200);
 now+=31*3600000;
 assert.equal(get().shopping.market.count,0);
 assert.equal(get().shopping.budget.cart,1000);
 assert.equal(post('check',{id:item().id,done:false}),200);
 assert.equal(item().price,7000);
 samplePrices();
 assert.equal(post('line',{id:item().id,rev:get().shopping.rev,pantryRev:1,price:1550,stock:false,done:false,section:''}),200);
 assert.equal(item().price,1550);
 function plan(deals,avoid=''){
  weeklyLog.length=mealLog.length=0;restart();now=Date.parse('2026-12-27T12:59:00Z');
  samplePrices();
  const base=flow.get('recipes')[1];
  flow.set('recipes',{1:{...base,id:1,name:'Pasta',ingredients:'200 g penne'},2:{...base,id:2,name:'Mos',ingredients:'800 g kartofler'}});
  for(let i=1;i<7;i++)record(i,{home:'2222'});
  assert.equal(trip({stores:['Lidl'],trip:'2026-12-27',deals}),200);
  if(avoid)assert.equal(post('taste',{person:0,rev:0,likes:'',dislikes:'',avoid}),200);
  tick('2026-12-27T13:00:00Z');
  return get().rows[0]
 }
 assert.equal(plan(false).proposal,1);
 const selected=plan(true);
 assert.equal(selected.proposal,2);assert(selected.reasons.some(r=>r.includes('Lidl')));
 assert.equal(plan(true,'kartofler').proposal,1);
 console.log('PASS dated Lidl and Netto, whole packs, manual prices, stale cache, Sunday ranking and exclusions')
}
marketTests();
function splitBasket(){
 weeklyLog.length=mealLog.length=0;restart();now=Date.parse('2026-12-27T10:00:00Z');
 samplePrices();
 const add=(name,quantity=1,unit='stk')=>assert.equal(post('staple',{rev:get().shopping.pantryRev,id:0,
  name,quantity,unit,section:'',price:null,repeat:false}),200);
 add('Kartofler',3,'kg');add('Æg',9);add('Agurk');add('Lime');add('Te');
 const offer=(store,key,size,price)=>flow.get('market')[store].items.push({
  store,key,name:key,size,unit:'',price,start:'2026-12-27',end:from,offer:true});
 offer('Lidl','æg',8,1600);offer('Netto','æg',10,2000);
 offer('Lidl','agurk',1,700);offer('Netto','agurk',1,700);offer('Netto','lime',1,300);
}
function splitTests(){
 splitBasket();
 const find=name=>get().items.find(x=>x.name===name);
 assert.equal(find('Kartofler').store,'Lidl');
 assert.equal(find('Æg').store,'Netto');
 assert.equal(find('Agurk').store,'Netto');
 assert.equal(find('Agurk').quote.store,'Netto');
 assert.equal(find('Lime').other,null);
 assert(!find('Te').store);
 const expected={count:3,mixed:5290,Lidl:6490,Netto:6000,saving:710};
 assert.deepEqual(get().shopping.comparison,expected);
 assert.equal(get().shopping.budget.total,5590);assert.equal(get().shopping.budget.missing,1);
 const id=find('Kartofler').id;
 assert.equal(post('check',{id,done:true}),200);
 assert.deepEqual(get().shopping.comparison,expected);
 assert.deepEqual(get().shopping.remaining,{count:2,mixed:2700,Lidl:3900,Netto:2700,saving:0});
 restart();
 assert.equal(find('Kartofler').store,'Lidl');
 assert.deepEqual(get().shopping.comparison,{count:1,mixed:2590,Lidl:2590,Netto:3300,saving:0});
 assert.equal(get().shopping.remaining.saving,null);
 assert.equal(post('check',{id,done:false}),200);
 assert.equal(post('check',{id,done:true}),200);
 assert.equal(get().shopping.comparison.saving,null);
 assert.equal(find('Kartofler').price,null);
 splitBasket();
 const edit=(name,changes)=>post('line',{id:find(name).id,rev:get().shopping.rev,pantryRev:get().shopping.pantryRev,
  price:null,section:'',stock:false,done:false,...changes});
 assert.equal(edit('Kartofler',{stock:true}),200);
 assert.equal(edit('Æg',{price:1995}),200);
 assert(!find('Æg').store);assert(!find('Kartofler').store);
 assert.deepEqual(get().shopping.comparison,{count:1,mixed:700,Lidl:700,Netto:700,saving:0});
 assert.equal(post('market',{rev:get().shopping.rev,stores:['Netto'],trip:'2026-12-27',deals:true}),200);
 assert(!get().shopping.comparison);
 console.log('PASS store allocation, pack rounding, ties, equal baskets, coverage, checkout snapshots and single-store selection')
}
splitTests();
function offerWeek(){
 weeklyLog.length=mealLog.length=0;restart();now=Date.parse('2026-12-27T10:00:00Z');samplePrices()
}
function offerTests(){
 offerWeek();
 const ideas=()=>get().shopping.market.ideas;
 const pair=ideas().find(x=>x.fewer);
 assert(pair);assert.equal(pair.offer.packs,1);assert.equal(pair.packSaving,905);
 assert.deepEqual(pair.picks.map(x=>x.id).sort((a,b)=>a-b),[3,13]);
 const use=idea=>post('offerIdea',{idea:JSON.stringify(idea),revs:get().rows.map(r=>r.rev)});
 assert.equal(use({...pair,offer:{...pair.offer,price:1}}),409);
 flow.get('market').Lidl.items[0].end='2026-12-26';
 assert.equal(use(pair),409);
 samplePrices();
 assert.equal(use(pair),200);
 const w=get();
 assert.equal(w.rows.filter(x=>x.proposal).length,2);
 assert(w.rows.filter(x=>x.proposal).every(x=>!x.menu&&x.reasons.some(reason=>reason.includes('Deler kartofler'))));
 assert.equal(w.items.find(x=>x.name==='kartofler').price,1295);
 assert.equal(use(pair),409);
 offerWeek();
 flow.get('market').Madpris.items[0].price=1500;
 assert.equal(post('taste',{person:1,rev:0,likes:'',dislikes:'',avoid:'grisekød'}),200);
 assert(ideas().length&&ideas().every(x=>x.picks.every(p=>p.id!==13)));
 offerWeek();
 flow.get('market').Lidl.items[0].size=1000;
 assert(!ideas().some(x=>x.fewer));
 offerWeek();
 assert.equal(post('routine',{person:1,rev:0,items:[routine(0,'Sport')]}),200);
 assert(ideas().every(x=>x.picks.every(p=>p.day!==0)));
 flow.get('market').Madpris.items[0].price=1500;
 const one=ideas().find(x=>x.picks.length===1);
 assert.equal(use(one),200);
 const day=one.picks[0].day;
 assert.equal(post('lock',{day,revs:get().rows.map(r=>r.rev)}),200);
 const linked=ideas().find(x=>x.fewer);
 assert(linked.picks.some(x=>x.day===day&&x.keep));
 assert.equal(use(linked),200);assert(get().rows[day].locked);
 assert.equal(post('market',{rev:0,stores:['Lidl','Netto'],trip:'2026-12-27',deals:false}),200);
 assert.deepEqual(ideas(),[]);
 function rankedPair(enabled){
  offerWeek();
  const base=flow.get('recipes')[1];
  flow.set('recipes',{
   1:{...base,id:1,name:'Suppe',ingredients:'800 g kartofler'},
   2:{...base,id:2,name:'Mos',ingredients:'1800 g kartofler'},
   3:{...base,id:3,name:'Salat',ingredients:'800 g kartofler'}
  });
  record(0,{menu:'Suppe',recipeId:1});
  for(let i=2;i<7;i++)record(i,{home:'2222'});
  assert.equal(post('market',{rev:0,stores:['Lidl','Netto'],trip:'2026-12-27',deals:enabled}),200);
  tick('2026-12-27T13:00:00Z');
  return get().rows[1].proposal
 }
 assert.equal(rankedPair(false),2);
 assert.equal(rankedPair(true),3);
 console.log('PASS offer recipes, shared packs across days, live revalidation, locked meals, quick nights and exclusions')
}
offerTests();
function foodPreferences(){
 offerWeek();
 const change=(person,fields)=>post('taste',{person,rev:get().preferences[person].rev,likes:'',dislikes:'',avoid:'',...fields});
 assert.equal(change(0,{focus:'bad'}),400);
 assert.equal(change(0,{wheat:'yes'}),400);
 assert.equal(change(0,{wheat:true,likes:'fisk'}),200);
 assert.equal(change(1,{focus:'light'}),200);
 assert.equal(change(2,{focus:'protein'}),200);
 assert.equal(change(3,{focus:'protein'}),200);
 assert.equal(change(0,{likes:'fisk'}),200);
 restart();samplePrices();
 const prefs=get().preferences,book=flow.get('recipes');
 assert.equal(prefs[0].wheat,true);assert.equal(prefs[0].likes,'fisk');
 const match=new Function(fs.readFileSync('web/nutrition.js','utf8')+'\n'+fs.readFileSync('web/taste.js','utf8')+';return tasteMatch')();
 const food=(name,ingredients='')=>match({name,ingredients},'0111',prefs);
 for(const label of ['Rugbrød','Franskbrød','Sandwich','Pitabrød','Burgerboller','Toast','Hvidløgsbrød','Burger','Pizza','Wrap','Spaghetti','Hvedemel']){
  assert(food(label).priority<0,label);assert.deepEqual(food(label).avoid,[],label)
 }
 for(const label of ['Brioche','Briocheboller','Brioche brød','Brioche-burgerbolle','Burger i brioche','Kødboller','Boller i karry','Tortillas','Majstortillas','Risnudler','Majspasta']){
  assert.equal(food(label).priority,0,label)
 }
 assert.equal(food('Burger','4 briocheboller').priority,0);
 assert(food('Brioche','Rugbrød').priority<0);
 assert.deepEqual(match(book[9],'2111',prefs).avoid,[]);
 assert.deepEqual(match(book[3],'1111',prefs).skipBread,[0]);
 assert(match(book[3],'1111',prefs).priority>0);
 assert.deepEqual(match(book[3],'1111',[{wheat:true,avoid:'brød'}]).avoid,[0]);
 const full=match(book[10],'1111',prefs);
 assert(full.priority>0);
 assert.equal(match(book[10],'0000',prefs).priority,full.priority/2);
 assert(full.nutrition.kcal<match(book[10],'2111',prefs).nutrition.kcal);
 assert.equal(match(book[10],'1222',prefs).priority,0);
 const pair=get().shopping.market.ideas.find(x=>x.fewer);
 assert(pair.picks.some(x=>x.skipBread.includes(0)));
 assert(pair.picks.every(x=>x.nutrition.kcal>0&&x.nutrition.protein>0));
 assert(pair.picks.some(x=>x.nutrition.withoutBread));
 record(0,{home:'1111',menu:book[2].name,recipeId:2});
 record(1,{home:'2111',menu:book[10].name,recipeId:10});
 assert(get().rows[0].reasons.includes('Brug majstortillas'));
 assert(!get().rows[1].reasons.includes('Brug majstortillas'));
 assert.equal(get().items.find(x=>x.name==='majstortillas').qty,'8 stk.');
 assert.equal(get().items.find(x=>x.name==='tortillas').qty,'6 stk.');
 assert(book[2].ingredients.includes('8 tortillas'));
 const proposal=home=>{
  mealLog.length=0;restart();
  const base=flow.get('recipes')[1];
  flow.set('recipes',{
   1:{...base,id:1,name:'Pita',ingredients:'4 pitabrød\n1000 g kyllingebryst',protein:true,light:true},
   2:{...base,id:2,name:'Suppe',ingredients:'1 løg',protein:true,light:false},
   3:{...base,id:3,name:'Kylling',ingredients:'500 g kyllingebryst',protein:false,light:true}});
  record(0,{home});
  for(let i=1;i<7;i++)record(i,{home:'2222'});
  tick('2026-12-27T13:00:00Z');
  return get().rows[0].proposal
 };
 assert.equal(proposal('1111'),3);
 assert.equal(proposal('1122'),2);
 assert.equal(proposal('2111'),1);
 console.log('PASS profile persistence, protein and lighter rankings, attendance, bread sides, brioche and offer combinations')
}
foodPreferences();
function nutritionTests(){
 offerWeek();
 const calc=new Function(fs.readFileSync('web/nutrition.js','utf8')+'\n'+fs.readFileSync('web/taste.js','utf8')+';return nutritionFor')();
 const food=(ingredients,servings=4)=>calc({ingredients,servings}).serving;
 const recipes=api(null,{book:'1',from}).payload.recipes;
 assert.equal(recipes.length,15);
 for(const r of recipes){
  assert(r.nutrition&&r.nutrition.kcal>0&&r.nutrition.protein>0,r.name);
  assert.deepEqual(calc(r,false).serving,r.nutrition);
  assert(calc(r,true).serving)
 }
 assert.deepEqual(food('400 g kyllingebryst\n200 g ris'),{kcal:283,protein:26.9});
 assert.deepEqual(food('0,4 kg kyllingebryst\n1/5 kg ris',2),{kcal:565,protein:53.8});
 assert.deepEqual(food('4 laksefileter à 125 g'),food('500 g laks'));
 assert.deepEqual(food('2 dåser kidneybønner'),food('480 g kidneybønner'));
 assert.deepEqual(food('2 dl yoghurt'),food('200 g yoghurt'));
 assert.equal(food('ris'),null);assert.equal(food(''),null);
 assert.equal(food('1 spsk olie\n2 poser ukendt'),null);
 const soup=recipes.find(r=>r.id===3);
 assert.equal(soup.nutrition.kcal-soup.nutrition.withoutBread.kcal,127);
 const r={ingredients:'100 g ukendt',servings:2,nutritionEdits:[{name:'100 g ukendt',grams:100,kcal:300,protein:12.5}]};
 assert.deepEqual(calc(r).serving,{kcal:150,protein:6.3});
 r.ingredients='200 g ukendt';assert.equal(calc(r).serving,null);
 const match=new Function(fs.readFileSync('web/nutrition.js','utf8')+'\n'+fs.readFileSync('web/taste.js','utf8')+';return tasteMatch')();
 assert.equal(match({...r,light:true,protein:true},'1111',[{focus:'light'},{focus:'protein'}]).priority,0);
 console.log('PASS all starter recipes, unit conversions, portion scaling, unknowns, label corrections and sides')
}
nutritionTests();
function reliability(){
 setup();
 record(3,{home:'2222',cook:profiles[0]});
 assert.equal(get().rows[3].cook,'');
 const away={day:2,person:1,before:'1',value:'2'};
 assert.equal(post('answers',{edits:[away]}),200);
 restart();assert.equal(get().rows[2].cook,'');
 record(0,{rev:1,home:'1110',cook:profiles[1]});
 now=Date.parse(from+'T11:00:00Z');
 assert.equal(api({action:'attendance',date:from,rev:2,before:'1110',home:'1210'}).payload.day.cook,'');
 setup();
 record(6,{rev:1,cook:profiles[1]});
 assert.equal(api({action:'weeklyAttendance',from,edits:[{...away,day:6,before:'0'}]}).statusCode,200);
 assert.equal(get().rows[6].cook,'');
 tick('2026-12-27T13:05:00Z');
 const plan=get();
 assert.equal(plan.rows[0].chef,profiles[1]);
 const cal={at:new Date(now-31*3600000).toISOString(),from,until:'2027-01-04',
  events:[[3,from+'T16:00:00Z',from+'T17:00:00Z','']]};
 flow.set('calendar',cal);
 const stale=get().rows[0];
 assert(stale.calendarWarning&&stale.busy[2]&&!stale.chef);
 assert.equal(post('approve',choices(plan)),409);
 cal.at=new Date(now).toISOString();cal.until=days[1];
 assert.equal(get().rows[0].chef,profiles[1]);
 assert(get().rows[1].calendarWarning&&!get().rows[1].chef);
 flow.delete('calendar');
 now=Date.parse(from+'T08:00:00Z');
 const monday=api(null,{from}).payload.days[from];
 assert(monday.proposalLabel.includes(plan.rows[0].recipe.name)&&!monday.menu);
 assert.equal(api({...monday,home:'1111'}).statusCode,200);
 assert(!flow.get('dinners')[from].proposalLabel&&get().rows[0].proposal);
 console.log('PASS cook reassignment, stale and incomplete calendar coverage, unapproved Monday proposals');

 setup();
 const recipe=flow.get('recipes')[1];
 record(3,{menu:recipe.name,selectedRecipe:recipe.id,home:'1111'});
 assert.equal(flow.get('dinners')[days[3]].recipeId,recipe.id);
 const legacy={date:days[1],rev:2,menu:recipe.name,home:'0212',cook:''};
 mealLog.push(JSON.stringify(legacy));restart();
 const before=get().items;
 assert(before.some(x=>x.days.includes(3)&&x.days.includes(1)));
 assert.equal(api({...recipe,action:'recipe',name:'Nyt navn'}).statusCode,200);
 restart();
 assert.equal(get().rows[3].recipe.name,'Nyt navn');
 assert.equal(get().rows[1].recipe.name,'Nyt navn');
 assert.deepEqual(get().items,before);
 record(3,{menu:'Frit valg',rev:1});
 assert(!get().rows[3].recipe);
 console.log('PASS manual recipe link, rename, shopping quantities, restart and free text');

 // Model the file node exactly, including its trailing newline.
 const logs=[[mealLog,'Indlæs madplan','ready'],[weeklyLog,'Indlæs ugeplan','weekData'],[recipeLog,'Indlæs opskrifter','recipes']];
 for(const [log,name,key] of logs){
  const valid=log.join('\n')+'\n';
  run(name,{payload:valid+'{"cut":\n'+valid});assert(!flow.get(key));
  run(name,{payload:valid+'{}'});assert(!flow.get(key));
  run(name,{payload:valid+'{bad}'});assert(!flow.get(key));
  log.splice(0,log.length,valid+'{"cut":');
 }
 restart();
 record(3,{menu:'Ny ret',rev:2});
 assert.equal(post('routine',{person:0,rev:1,items:[]}),200);
 assert.equal(api({...flow.get('recipes')[1],action:'recipe',name:'Ny titel'}).statusCode,200);
 for(const [log] of logs)log.splice(0,log.length,log.join('')+'\n');
 restart();restart();
 assert.equal(get().rows[3].menu,'Ny ret');
 assert.equal(get().routines[0].rev,2);
 assert.equal(flow.get('recipes')[1].name,'Ny titel');
 assert.equal(get().rows[0].home,'1110');
 console.log('PASS three interrupted journals, next append, double restart and rejection of interior damage')
}
reliability();
if(process.argv.includes('--ui'))(async()=>{
 setup();now=Date.parse('2026-12-27T10:00:00Z');samplePrices();
 const browser=await require('playwright').chromium.launch();
 const errors=[];
 try{
 const page=await browser.newPage({hasTouch:true,viewport:{width:1024,height:600},timezoneId:'Europe/Copenhagen'});
 page.setDefaultTimeout(5000);
 page.on('pageerror',err=>errors.push(String(err)));
 await page.clock.setFixedTime(new Date(now));
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;
  if(p==='/familie')return route.fulfill({contentType:'text/html',body:html});
  if(p.endsWith('puls'))return route.fulfill({body:'ok'});
  if(p.endsWith('fotos'))return route.fulfill({json:{items:{}}});
  if(p.endsWith('kalender'))return route.fulfill({json:{mode:'off'}});
  if(p.endsWith('madplan')){
   const res=api(req.method()==='POST'?req.postDataJSON():null,Object.fromEntries(url.searchParams));
   return route.fulfill({status:res.statusCode,json:res.payload})
  }
  return route.fulfill({status:404,body:''})
 });
 const action=name=>page.locator('[data-week="'+name+'"]').first().click();
 const saved=async name=>page.waitForSelector('#weekAlert:text("'+name+'")');
 const snap=async label=>{
  assert(await page.evaluate(()=>{const s=document.querySelector('#overlay .sheet');return s.scrollWidth<=s.clientWidth+1}));
  if(process.env.PREVIEW)await page.screenshot({path:'dist/week-'+label+'.png'})
 };
 await require('./controls.cjs')(page);
 // Two devices change the same cell. The six remaining edits must survive.
 await page.goto('http://127.0.0.1/familie');
 await page.tap('#weeklyPrompt');await page.waitForSelector('.replyCell');
 await require('./card-themes.cjs')(page,{'#weeklyOpen':'card-action','#weekFooter':'paper','#weekNav [aria-pressed=true]':'card-action'});
 await page.tap('[data-week=later]');await page.waitForSelector('#replyTotal:text("0 / 28")');
 await page.tap('[data-week=fill][data-n="1"]');
 const later='2027-01-04';
 assert.equal(post('answers',{from:later,edits:[{day:0,person:1,before:'0',value:'2'}]}),200);
 await page.tap('[data-week=saveAnswers]');await page.waitForSelector('.changedElsewhere');
 assert.equal(await page.locator('.changedElsewhere').getAttribute('data-reply'),'2');
 assert.equal(await page.locator('.replyCell[data-reply="1"]').count(),6);
 await page.evaluate(fs.readFileSync(process.env.TV_REMOTE||'tv/app/assets/remote.js','utf8'));
 await page.evaluate(()=>{
  for(let i=0;i<12&&!familieTv.selected.closest('#weekFooter');i++)familieTv.key('Down');
  for(let i=0;i<3&&familieTv.selected.dataset.week!=='saveAnswers';i++)familieTv.key('Right');
  if(familieTv.selected.dataset.week!=='saveAnswers')throw Error('Remote could not reach merged answers');
  familieTv.key('OK')
 });
 await saved('Svar gemt');
 assert.equal(api(null,{from:later,weekly:'1'}).payload.rows.map(r=>r.home[1]).join(''),'2111111');
 tick('2026-12-27T13:05:00Z');now=Date.parse(from+'T08:00:00Z');
 await page.clock.setFixedTime(new Date(now));await page.goto('http://127.0.0.1/familie');
 await page.waitForSelector('#weeklyPrompt');assert.match(await page.innerText('#meal'),/Forslag ·/);
 await page.tap('#meal');
 await page.tap('#picks button[data-val=sam]');await page.tap('[data-do=answer][data-val="1"]');
 assert(await page.isDisabled('#picks button[data-val=sam]'));
 assert.equal(await page.locator('#picks .active').count(),0);
 await page.tap('#overlay .close');
 await require('./card-themes.cjs')(page,{'#discardDialog':'paper','#keepDraft':'card-action'});
 await page.tap('#dropDraft');
 await page.tap('#weeklyPrompt');await page.waitForSelector('.weekDish.suggested');
 assert.match(await page.innerText('#editorDay'),/Uge 53/);
 console.log('PASS touch and remote conflict recovery, Monday shortcut and away cook controls');
 setup();now=Date.parse('2026-12-27T10:00:00Z');samplePrices();
 await page.clock.setFixedTime(new Date(now));
 await page.goto('http://127.0.0.1/familie');
 await page.waitForSelector('#weeklyPrompt');
 await snap('home');
 await page.click('#weeklyPrompt');await page.waitForSelector('.replyCell');
 assert.match(await page.innerText('#weekBody'),/Håndbold/);
 await snap('attendance');
 await page.setViewportSize({width:390,height:844});await snap('phone');
 await action('fill');await action('saveAnswers');await saved('Svar gemt');
 assert.equal(get().rows[1].home,'1212');
 assert.equal(get().rows[3].home[0],'0','An appointment requires its own answer');
 assert.equal(get().rows[5].home,'2222');
 await action('menus');await action('openMarket');await snap('market');
 assert.match(await page.innerText('.marketRow'),/Danske kartofler/);
 await page.fill('#tripDate',from);await page.selectOption('#tripStores','Netto');
 await page.selectOption('#tripDeals','no');await action('saveMarket');await saved('Indkøbsdag og tilbud gemt');
 assert.equal(get().shopping.market.date,from);
 assert.equal(get().shopping.market.enabled,false);
 flow.delete('market');await action('generate');await saved('Ugeforslag klar');
 await page.setViewportSize({width:800,height:480});await snap('small');
 await page.setViewportSize({width:1280,height:720});await snap('draft');
 await action('lock');await saved('Retten er låst');
 const held=get().rows[0].proposal;
 await action('replan');await action('confirmPlan');await saved('Nye forslag klar');
 assert.equal(get().rows[0].proposal,held);
 await action('lock');await saved('Retten er låst op');
 await action('swap');await saved('Retten er skiftet');
 await action('approve');await saved('Ugeplan gemt');
 await action('shop');await page.waitForSelector('#groceries button');
 await require('./card-themes.cjs')(page,{'.budgetBox':'card-surface','#groceries [aria-pressed=false]':'card-surface'});
 await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.listCopy=text}}})});
 await action('copy');assert.match(await page.evaluate(()=>window.listCopy),/Indkøb · Uge 53[\s\S]*penne/);
 await snap('shop');await action('check');
 await page.waitForSelector('#groceries [aria-pressed=true]');
 assert.equal(get().items[0].done,true);
 await page.setViewportSize({width:390,height:844});
 await action('remaining');assert.equal(await page.locator('#groceries [aria-pressed=true]').count(),0);
 await snap('trip');
 assert.match(await page.innerText('#groceries h3:first-child'),/vare/);
 await action('remaining');await action('openMarket');await snap('market-phone');
 assert.equal(await page.inputValue('#tripStores'),'Netto');await action('shopCancel');
 await action('budget');await page.fill('#budgetAmount','950,50');await action('saveBudget');await saved('Budget gemt');
 assert.equal(get().shopping.budget.standard,95050);
 await action('addStaple');await page.fill('#stapleName','Toiletpapir');
 await page.selectOption('#stapleUnit','pakke');await page.fill('#staplePrice','44,95');
 await page.selectOption('#stapleRepeat','yes');await snap('staple');
 await action('saveStaple');await saved('Basisvare gemt');await snap('shopping-phone');
 assert.equal(get().shopping.budget.total,4495);
 const paper=page.locator('.grocery').filter({hasText:'Toiletpapir'});
 await paper.locator('.linePrice').click();await page.selectOption('#lineStock','done');
 await page.fill('#lineAmount','39,90');await action('saveLine');await saved('Vare gemt');
 assert.equal(get().shopping.budget.cart,3990);
 await action('budget');await page.selectOption('#budgetScope','week');
 await page.fill('#budgetAmount','30');await action('saveBudget');await saved('Budget gemt');
 assert.match(await page.innerText('.budgetNote'),/9,90 kr. over budget/);
 await action('pantry');await page.waitForSelector('.pantryRow');await snap('pantry');
 assert.match(await page.innerText('.pantryRow'),/Købt/);
 await action('editLine');await page.selectOption('#lineStock','stock');
 await action('saveLine');await saved('Vare gemt');
 assert.equal(get().shopping.budget.total,0);
 await action('copy');const grouped=await page.evaluate(()=>window.listCopy);
 assert(!grouped.includes('Toiletpapir'));assert(grouped.includes('Frugt og grønt')&&grouped.includes('Budget'));
 await paper.locator('.linePrice').click();await page.selectOption('#lineStock','need');
 await action('saveLine');await saved('Vare gemt');
 await action('copy');assert.match(await page.evaluate(()=>window.listCopy),/Husholdning[\s\S]*Toiletpapir/);
 await page.click('#overlay .close');
 await page.click('.member .who');await page.click('#tasteOpen');
 await page.waitForSelector('#likes');await page.setViewportSize({width:390,height:844});
 await page.fill('#likes','bønner, fisk');await page.fill('#avoid','selleri');
 await page.selectOption('#tasteFocus','protein');await page.selectOption('#tasteWheat','less');
 await page.locator('#tasteFocus').scrollIntoViewIfNeeded();await snap('taste');
 await action('saveTaste');await saved('Madpræferencer gemt');
 await page.click('[data-week=member][data-n="1"]');assert.equal(await page.inputValue('#likes'),'');
 await page.click('[data-week=member][data-n="0"]');assert.equal(await page.inputValue('#avoid'),'selleri');
 assert.equal(await page.inputValue('#tasteFocus'),'protein');assert.equal(await page.inputValue('#tasteWheat'),'less');
 await action('menus');await action('settings');
 await page.click('#overlay .close[aria-label=Tilbage]');
 assert(await page.isVisible('#weekly'));
 await action('settings');await page.selectOption('#planMode','saving');
 await action('saveSettings');await saved('Indstillinger gemt');assert.equal(get().strategy.mode,'saving');
 await page.setViewportSize({width:1280,height:720});
 await page.click('#overlay .close[aria-label=Tilbage]');
 await page.click('#overlay .close[aria-label=Luk]');
 await page.click('#routineOpen');
 await page.waitForSelector('.routineRow');
 await action('add');await page.fill('#activityName','Tennis');
 await page.selectOption('#activityDay','4');
 await page.fill('#activityStart','17:00');await action('saveRoutine');await saved('Aftalen er gemt');
 await snap('routine');
 restart();assert.equal(get().routines[0].items[2].name,'Tennis');
 await page.evaluate(fs.readFileSync(process.env.TV_REMOTE||'tv/app/assets/remote.js','utf8'));
 await page.evaluate(()=>familieTv.key('Back'));
 assert(await page.isHidden('#overlay'));
 splitBasket();
 await page.reload();await page.click('#weeklyPrompt');await page.waitForSelector('.replyCell');await action('shop');
 await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.listCopy=text}}})});
 await page.waitForSelector('.storeTitle');
 await snap('split');
 await page.setViewportSize({width:390,height:844});await snap('split-phone');
 assert.match(await page.innerText('.storeCompare'),/Spar ca. 7,10 kr/);
 assert.equal(await page.locator('.storeTitle').count(),3);
 await action('copy');
 const splitCopy=await page.evaluate(()=>window.listCopy);
 assert.match(splitCopy,/Fordelt · 52,90 kr.[\s\S]*Kun Lidl · 64,90 kr.[\s\S]*Kun Netto · 60 kr./);
 assert.match(splitCopy,/Lidl · 25,90 kr.[\s\S]*Kartofler[\s\S]*Netto · 30 kr.[\s\S]*Æg[\s\S]*Vælg selv butik[\s\S]*Te/);
 await action('groupStores');assert.equal(await page.locator('.storeTitle').count(),0);
 await action('groupStores');
 await page.locator('.grocery').filter({hasText:'Kartofler'}).locator('[data-week=check]').click();
 await page.waitForSelector('#groceries [aria-pressed=true]');
 await action('remaining');assert.match(await page.innerText('.storeCompare'),/Samme pris/);
 await action('copy');assert(!(await page.evaluate(()=>window.listCopy)).includes('Kartofler'));
 assert.equal(await page.locator('.storeTitle').first().evaluate(h=>getComputedStyle(h).display),'flex');
 await snap('split-trip');
 offerWeek();await page.reload();await page.click('#weeklyPrompt');await page.waitForSelector('.replyCell');
 await action('menus');await action('openMarket');
 await page.locator('.offerIdea').first().scrollIntoViewIfNeeded();await snap('offer-pair');
 assert.match(await page.locator('.offerIdea').first().innerText(),/én pakke mindre/);
 await action('useIdea');await saved('Tilføjet til ugeforslaget');
 assert.equal(get().rows.filter(x=>x.proposal).length,2);
 assert.match(await page.innerText('#weekBody'),/Deler kartofler/);
 assert.deepEqual(errors,[]);
 console.log('PASS weekly attendance, draft approval, shopping, recurring profile entries, mobile layout and TV Back')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
