'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {nodes,html}=require('../build.cjs').build();
const site=require('../site.example.json'),profiles=site.people.map(x=>x.id);
const functions=new Map(nodes.filter(n=>n.func).map(n=>[n.name,new Function('msg','node','flow','Date',n.func)]));
let now,serial=0;
class Clock extends Date{static now(){return now}}
const flow=new Map(),weeklyLog=[],mealLog=[];
function run(name,msg){return functions.get(name)(msg,{status(){}},flow,Clock)}
function restart(){
 flow.clear();
 run('Indlæs madplan',{payload:mealLog.join('\n')});
 run('Indlæs opskrifter',{payload:''});
 run('Indlæs ugeplan',{payload:weeklyLog.join('\n')});
 assert(flow.get('ready')&&flow.get('weekData')&&flow.get('recipes'));
}
function api(payload,query={},timer=false,fail=false){
 const req=timer?undefined:{headers:{'x-familie':'1','content-type':'application/json',host:site.server},
  socket:{remoteAddress:'127.0.0.1'},method:payload?'POST':'GET',query};
 const result=run('Tjek dag og version',{_msgid:String(++serial),req,payload,topic:timer?'weekly-clock':''});
 if(!result)return;
 const [res,meal,,weekly]=result;
 if(res)return res;
 const write=meal||weekly;
 if(fail)write.error={code:'DISK'};else (meal?mealLog:weeklyLog).push(write.payload);
 return run(meal?'Bekræft gemt':'Bekræft ugeændring',write)
}
const tick=stamp=>{now=Date.parse(stamp);api(null,{},true)};
const from='2026-12-28',days=Array.from({length:7},(_,i)=>new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10));
const get=()=>api(null,{from,weekly:'1'}).payload;
const post=(op,fields={})=>api({action:'week',from,op,...fields}).statusCode;
const record=(i,update)=>assert.equal(api({date:days[i],home:'0000',menu:'',cook:'',rev:0,...update}).statusCode,200);
const routine=(day,name)=>({name,day,start:'',end:'',skip:true});
const choices=w=>({revs:w.rows.map(r=>r.rev),choices:w.rows.map(r=>r.proposal?{id:r.proposal,rev:r.recipe.rev,chef:r.chef}:null)});
function setup(){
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
 const match=new Function(fs.readFileSync('web/taste.js','utf8')+';return tasteMatch')();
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
if(process.argv.includes('--ui'))(async()=>{
 setup();now=Date.parse('2026-12-27T10:00:00Z');
 const browser=await require('playwright').chromium.launch();
 const errors=[];
 try{
 const page=await browser.newPage({viewport:{width:1024,height:600},timezoneId:'Europe/Copenhagen'});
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
 await action('menus');await action('generate');await saved('Ugeforslag klar');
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
 await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.listCopy=text}}})});
 await action('copy');assert.match(await page.evaluate(()=>window.listCopy),/Indkøb · Uge 53[\s\S]*penne/);
 await snap('shop');await action('check');
 await page.waitForSelector('#groceries [aria-pressed=true]');
 assert.equal(get().items[0].done,true);
 await page.click('#overlay .close');
 await page.click('.member .who');await page.click('#tasteOpen');
 await page.waitForSelector('#likes');await page.setViewportSize({width:390,height:844});
 await page.fill('#likes','bønner, fisk');await page.fill('#avoid','selleri');await snap('taste');
 await action('saveTaste');await saved('Madpræferencer gemt');
 await page.click('[data-week=member][data-n="1"]');assert.equal(await page.inputValue('#likes'),'');
 await page.click('[data-week=member][data-n="0"]');assert.equal(await page.inputValue('#avoid'),'selleri');
 await action('menus');await action('settings');await page.selectOption('#planMode','saving');
 await action('saveSettings');await saved('Indstillinger gemt');assert.equal(get().strategy.mode,'saving');
 await page.setViewportSize({width:1280,height:720});await page.click('#overlay .close');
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
 assert.deepEqual(errors,[]);
 console.log('PASS weekly attendance, draft approval, shopping, recurring profile entries, mobile layout and TV Back')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
