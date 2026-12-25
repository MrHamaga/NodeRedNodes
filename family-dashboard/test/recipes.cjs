'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const {nodes,html}=require('../build.cjs').build();
const site=require('../site.example.json');
const date='2026-09-10';
const meals=[JSON.stringify({date:'2026-09-09',rev:1,menu:'Pita med falafel',home:'0111',cook:'alex'})],recipes=[];
const state=new Map();
const run=(name,msg)=>new Function('msg','node','flow',nodes.find(n=>n.name===name).func)(msg,{status(){}},state);
function restart(){
 state.clear();
 run('Indlæs madplan',{payload:meals.join('\n')});
 run('Indlæs opskrifter',{payload:recipes.join('\n')});
 assert.ok(state.get('ready')&&state.get('recipes'))
}
let serial=0;
function api(payload,query={},fail=false){
 const req={method:payload?'POST':'GET',headers:{host:site.server,'x-familie':'1','content-type':'application/json'},
   socket:{remoteAddress:'127.0.0.1'},query};
 const [response,meal,recipe]=run('Tjek dag og version',{req,_msgid:String(++serial),payload});
 if(response)return response;
 const write=meal||recipe;
 if(fail)write.error={code:'DISK'};else (meal?meals:recipes).push(write.payload);
 return run(meal?'Bekræft gemt':'Bekræft opskrift',write)
}
const book=()=>api(null,{from:date,book:'1'}).payload.recipes;
const day=()=>api(null,{from:date}).payload.days[date];
restart();
const tools=new Function('require','process',fs.readFileSync('functions/import-recipe.js','utf8')+';return {allowed,parse}')(require,{argv:[]});
for(const link of ['http://www.arla.dk/x','https://arla.dk.other.test/x','https://127.0.0.1/x','https://www.arla.dk@other.test/x']){
 assert.throws(()=>tools.allowed(link));assert.equal(api({action:'importRecipe',link}).statusCode,400);
}
assert.equal(tools.allowed('https://www.arla.dk/x/?track=1'),'https://www.arla.dk/x/');
const sample={"@type":"Recipe",name:"Rød grød",recipeYield:"4 portioner",totalTime:"PT1H10M",recipeIngredient:["1 dl ris"],recipeInstructions:[{text:"Kog ris"}]};
const parsed=tools.parse('<script type="application/ld&#x2B;json">'+JSON.stringify({"@graph":[sample]})+'</script>');
assert.equal(parsed.minutes,70);assert.equal(parsed.steps,'Kog ris');
const micro=tools.parse('<h2 itemprop="name">Grød</h2><span itemprop="totalTime">PT10M</span><span itemprop="cookTime">PT45M</span><li itemprop="recipeIngredient">Ris</li><div itemprop="recipeInstructions"><p>Kog.</p></div>');
assert.equal(micro.minutes,45);
assert.equal(book().length,15);
assert.equal(book().find(r=>r.id===9).last,'2026-09-09');
const edit={...book()[0],action:'recipe',favorite:true};
assert.equal(api({...edit,minutes:-1}).statusCode,400);
for(const invalid of [{source:'javascript:abc'},{photo:'broken'},{batch:'yes'},{nutritionEdits:[{name:'æg',grams:55,kcal:150,protein:125}]},{protein:'1'},{light:1},{price:'??'},{category:'test'}])
 assert.equal(api({...edit,...invalid}).statusCode,400);
assert.equal(api({...edit,id:0}).statusCode,409);
assert.equal(api(edit,{},true).statusCode,503);
assert.equal(api(null,{from:date,book:'1'}).statusCode,503);
restart();
assert.equal(api(edit).statusCode,200);
assert.equal(api(edit).statusCode,409);
const start={action:'poll',date,rev:0,ids:[1,2,3]};
assert.equal(api({...start,ids:[1,1]}).statusCode,400);
assert.equal(api({...start,ids:[1,999]}).statusCode,400);
assert.equal(api(start).statusCode,200);
assert.equal(api(start).statusCode,409);
const vote={action:'vote',date,pollId:1,person:0,choice:0};
assert.equal(api({...vote,choice:3}).statusCode,400);
assert.equal(api({...vote,person:4}).statusCode,400);
assert.equal(api({...vote,pollId:10}).statusCode,409);
assert.equal(api(vote,{},true).statusCode,503);
assert.deepEqual(state.get('dinners')[date].poll.votes,[-1,-1,-1,-1]);
restart();
assert.equal(api(vote).statusCode,200);
assert.equal(api({...vote,person:1,choice:2}).statusCode,200);
assert.equal(api({...vote,person:0,choice:1}).statusCode,200);
restart();
assert.deepEqual(day().poll.votes,[1,2,-1,-1]);
assert.equal(api({...day(),home:'1012',cook:'sam',poll:null}).statusCode,200);
assert.deepEqual(day().poll.votes,[1,2,-1,-1]);
assert.equal(api({date,action:'cancelPoll',rev:day().rev,pollId:1}).statusCode,200);
assert.equal(api(vote).statusCode,409);
assert.equal(api({...start,rev:day().rev}).statusCode,200);
assert.equal(api(vote).statusCode,409);
assert.equal(api({date,action:'cancelPoll',rev:day().rev,pollId:day().poll.id}).statusCode,200);
console.log('PASS saved recipes, invalid requests, write failures, ballot identity, replay and concurrent votes');

(async()=>{
 const browser=await chromium.launch();
 const errors=[];
 try{
 async function client(width,height){
  const page=await browser.newPage({viewport:{width,height},timezoneId:'Europe/Copenhagen'});
  page.setDefaultTimeout(5000);
  page.on('pageerror',err=>errors.push(String(err)));
  await page.clock.setFixedTime(new Date(date+'T16:30:00+02:00'));
  await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url()),p=url.pathname;
   if(p==='/familie')return r.fulfill({contentType:'text/html',body:html});
   if(p.endsWith('puls'))return r.fulfill({body:'ok'});
   if(p.endsWith('fotos'))return r.fulfill({json:{items:{}}});
   if(p.endsWith('kalender'))return r.fulfill({json:{mode:'off'}});
   if(p.endsWith('madplan')){
    if(req.method()==='POST'&&req.postDataJSON().action==='importRecipe')return r.fulfill({json:{recipe:parsed}});
    const res=api(req.method()==='POST'?req.postDataJSON():null,Object.fromEntries(url.searchParams));
    return r.fulfill({json:res.payload,status:res.statusCode})
   }
   return r.fulfill({status:404,body:''})
  });
  await page.goto('http://127.0.0.1/familie');
  await page.waitForSelector('#tomorrow:enabled');
  return page
 }
 const phone=await client(390,844),hub=await client(1024,600);
 const click=(page,act)=>page.locator('[data-book="'+act+'"]').first().click();
 const preview=async(page,label)=>{
  assert.ok(await page.evaluate(()=>{const s=document.querySelector('#overlay .sheet');return s.scrollWidth<=s.clientWidth+1}));
  if(process.env.PREVIEW)await page.screenshot({path:'dist/'+label+'.png'})
 };
 await phone.click('#meal');await phone.fill('#menu','Kladde');
 await phone.click('#recipes');await click(phone,'import');
 await phone.fill('#recipeLink','https://www.arla.dk/x/');await click(phone,'fetch');
 await phone.waitForSelector('#dishname');assert.equal(await phone.inputValue('#dishname'),parsed.name);
 assert.equal(book().length,15);
 await phone.click('#backBook');await click(phone,'new');
 await phone.selectOption('#dishcategory','1');await phone.fill('#dishmain','Æg');
 await phone.fill('#dishcuisine','Dansk');await phone.selectOption('#dishbatch','1');
 await phone.selectOption('#dishprice','1');
 await phone.selectOption('#dishprotein','1');await phone.selectOption('#dishlight','1');
 const image=await phone.evaluate(()=>document.createElement('canvas').toDataURL('image/png').split(',')[1]);
 await phone.setInputFiles('#dishphoto',{name:'dish.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
 await phone.waitForSelector('#dishPreview img');await preview(phone,'form-phone');
 await phone.fill('#dishname','Pandekager & is');
 await phone.fill('#dishingredients','2 æg\n2 dl mælk\nMel');
 await phone.fill('#dishservings','2');
 assert.match(await phone.innerText('#nutritionPreview'),/Mangler/);
 await phone.click('#nutritionPreview');
 const line=phone.locator('.nutrientEdit').filter({hasText:'mel'});
 for(const [i,x] of ['100','340','11,5'].entries())await line.locator('input').nth(i).fill(x);
 assert.match(await phone.innerText('#nutritionPreview'),/291 kcal · 16,5 g protein/);
 await require('./card-themes.cjs')(phone,{'.nutritionBox':'card-surface'});
 await preview(phone,'nutrition-phone');
 await phone.fill('#dishsteps','<b>Vend</b> på panden');
 await phone.selectOption('#dishfavorite','1');
 await phone.selectOption('#dishrating','5');
 await click(phone,'saveRecipe');
 await phone.waitForSelector('.recipePage');
 assert.match(await phone.innerText('.recipePage'),/<b>Vend<\/b>/);
 await click(phone,'edit');await phone.fill('#dishminutes','19');await click(phone,'saveRecipe');
 await phone.waitForSelector('.recipePage');restart();
 assert.equal(book().find(r=>r.name==='Pandekager & is').minutes,19);
 const added=book().find(r=>r.name==='Pandekager & is');
 assert.deepEqual(added.nutrition,{kcal:291,protein:16.5});
 assert(added.protein&&added.light&&added.batch&&added.photo.startsWith('/9j/')&&added.main==='Æg'&&added.cuisine==='Dansk');
 await phone.click('#backBook');await phone.selectOption('#recipeFilter','Gode til rester');
 assert.match(await phone.innerText('#recipeRows'),/Pandekager/);
 await phone.selectOption('#recipeFilter','');await phone.fill('#recipeSearch','mælk');
 assert.equal(await phone.locator('.recipeRow').count(),3);
 assert.match(await phone.innerText('#recipeRows'),/Pandekager/);
 await phone.click('#backBook');
 assert.equal(await phone.inputValue('#menu'),'Kladde');
 await phone.fill('#menu','');await phone.click('#ideas');
 await phone.waitForSelector('.dishes');
 await require('./card-themes.cjs')(phone,{'#book':'paper','.dishes article':'card-surface','#bookTabs [aria-pressed=true]':'card-action'});
 assert.match(await phone.innerText('.dishes'),/Pandekager/);
 await preview(phone,'recipe-phone');
 const before=await phone.innerText('.dishes');await click(phone,'more');
 assert.notEqual(await phone.innerText('.dishes'),before);
 await click(phone,'poll');await click(phone,'start');
 await phone.waitForSelector('#ballot');
 await hub.evaluate(()=>readPlan());
 await hub.waitForSelector('#meal .label:text("Stem om")');
 await hub.click('#meal');await hub.waitForSelector('#ballot');
 await hub.locator('#voters button').nth(1).click();
 await hub.locator('[data-book=vote]').nth(1).click();
 await hub.waitForSelector('#bookMessage:text("Stemmen")');
 await phone.locator('#voters button').first().click();
 await click(phone,'vote');await phone.waitForSelector('#bookMessage:text("Stemmen")');
 assert.equal(await phone.locator('[data-book=winner]').count(),2);
 assert.equal(day().menu,'');
 await hub.evaluate(()=>readPlan());await hub.waitForSelector('.bookIntro:text("lige")');
 await preview(hub,'recipe-hub');
 await hub.locator('#voters button').nth(1).click();await click(hub,'vote');
 await hub.waitForFunction(()=>document.querySelectorAll('[data-book=winner]').length===1);
 const name=day().poll.options[0].name;
 await click(hub,'winner');assert.equal(await hub.inputValue('#menu'),name);
 assert.equal(day().menu,'');await hub.click('#save');await hub.waitForSelector('#overlay',{state:'hidden'});
 restart();assert.equal(day().menu,name);assert.equal(day().cook,'sam');assert.equal(day().home,'1012');
 assert.equal(day().poll,undefined);
 await hub.click('#tomorrow');await hub.click('#ideas');await hub.waitForSelector('.dishes');
 await preview(hub,'recipe-ideas');
 await hub.setViewportSize({width:800,height:480});await preview(hub,'recipe-small');
 await hub.evaluate(fs.readFileSync(process.env.TV_REMOTE||'tv/app/assets/remote.js','utf8'));
 await hub.evaluate(()=>familieTv.key('Back'));
 assert(await hub.isVisible('#mealEdit'));
 assert.deepEqual(errors,[]);
 console.log('PASS two-screen recipe editing, suggestions, search, shared voting, ties, menu confirmation, responsive views and TV Back')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
