'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');

// Run against the same Node-RED functions and fixed Sunday as test/weekly.cjs.
module.exports=async function checkControls(page){
 const url='http://127.0.0.1/familie';
 const tap=selector=>page.locator(selector).first().tap();
 const week=act=>'[data-week="'+act+'"]';
 const wait=selector=>page.waitForSelector(selector);
 const screen=(width,height)=>page.setViewportSize({width,height});
 const press=(...keys)=>page.evaluate(keys=>{
  for(const key of keys)familieTv.key(key);
  const el=familieTv.selected;
  return el.id||el.dataset.week||el.dataset.book||el.dataset.do||el.tagName
 },keys);
 const visible=async()=>assert(await page.evaluate(()=>{
  const el=familieTv.selected,r=el.getBoundingClientRect();
  const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  return el.contains(hit)&&!el.closest('details:not([open]) > :not(summary)')&&
   (el.classList.contains('tvSelected')||!!el.closest('.tvSelected'))
 }),'Selected control must be visible above the footer');
 for(const [w,h] of [[390,844],[360,740],[1024,600],[800,480]]){
  await screen(w,h);await page.goto(url);await wait('#weeklyPrompt');
  if(w<741)assert(await page.evaluate(()=>{
   const bottom=document.querySelector('.member:last-child .replies').getBoundingClientRect().bottom;
   const week=document.querySelector('#week').getBoundingClientRect();
   return bottom<=innerHeight&&week.top>=bottom-1&&week.bottom<=innerHeight+1
  }));
  await tap('#weeklyPrompt');await wait('.replyCell');
  const cell=page.locator('.replyCell').nth(4),monday=page.locator('.replyCell').first();
  const before=await cell.boundingBox();
  assert.equal(await cell.getAttribute('data-reply'),'0');
  for(let turn=0;turn<2;turn++){
   await page.touchscreen.tap(before.x+before.width/2,before.y+before.height/2);
   assert.deepEqual(await cell.boundingBox(),before)
  }
  assert.equal(await cell.getAttribute('data-reply'),'2');
  assert.equal(await monday.getAttribute('data-reply'),'1');
  await tap('#overlay .close');await tap('#keepDraft');
  assert.equal(await cell.getAttribute('data-reply'),'2');
  await tap('#overlay .close');await tap('#dropDraft');
  await tap('#meal');await page.fill('#menu','Kladde');await tap('#overlay .close');await tap('#keepDraft');
  assert.equal(await page.inputValue('#menu'),'Kladde');
  await tap('#recipes');await tap('.recipeRow');await tap('.nutritionBox summary');
  assert(await page.isVisible('.nutritionBox[open]'));
  await tap('[data-book=edit]');await page.fill('#dishname','Test');await tap('#backBook');
  await tap('#keepDraft');assert.equal(await page.inputValue('#dishname'),'Test');
  await tap('#backBook');await tap('#dropDraft');await wait('.recipePage');
  await tap('#overlay .close[aria-label=Tilbage]');await wait('.recipeRow');
  await tap('#overlay .close[aria-label=Tilbage]');
  assert.equal(await page.inputValue('#menu'),'Kladde');
  await tap('#overlay .close[aria-label=Luk]');await tap('#dropDraft');await wait('#meal');
  await tap('#weeklyPrompt');await wait('.replyCell');await tap(week('shop'));
  await tap(week('addStaple'));await tap(week('shopCancel'));await wait('.shopHead');
  await tap(week('pantry'));await tap(week('addStaple'));await tap(week('shopCancel'));await wait('#weekActions [data-week=shop]')
 }
 console.log('PASS touch: stable attendance, protected day and recipe drafts, shopping return paths');
 const remote=fs.readFileSync(process.env.TV_REMOTE||'tv/app/assets/remote.js','utf8');
 for(const [w,h] of [[960,540],[1280,720],[1920,1080]]){
  await screen(w,h);await page.goto(url);await wait('#weeklyPrompt');await page.evaluate(remote);
  await page.click('#weeklyPrompt');await wait('.replyCell');
  assert.equal(await press(),'answers');
  assert.equal(await press('Right','Right'),'shop');
  await press('OK');await wait('.shopHead');
  for(let i=0;i<16;i++){
   await press('Down');await visible();
   if(await page.evaluate(()=>!!familieTv.selected.closest('#weekFooter')))break
  }
  assert(await page.evaluate(()=>!!familieTv.selected.closest('#weekFooter')));
  await page.click(week('addStaple'));
  assert.equal(await press(),'stapleName');await visible();
  await press('Back');await wait('.shopHead');
  await page.click(week('answers'));await page.click('.replyCell');
  for(let i=0;i<10;i++){
   await press('Down');await visible();
   if(await page.evaluate(()=>!!familieTv.selected.closest('#weekFooter')))break
  }
  for(let i=0;i<3&&await press()!=='saveAnswers';i++)await press('Right');
  assert.equal(await press(),'saveAnswers');await visible();
  await press('Back');assert.equal(await press(),'keepDraft');await press('Right','OK');
  assert(await page.isHidden('#overlay'));
  await page.click('#meal');await page.click('#recipes');await wait('.recipeRow');
  assert.equal(await press(),'recipeSearch');await visible();
  assert.equal(await press('Down','Down'),'detail');
  await press('OK');assert.equal(await press(),'SUMMARY');
  await press('OK');assert(await page.isVisible('.nutritionBox[open]'));
  await press('Down','Down');await visible();
  assert(await page.evaluate(()=>{const s=document.querySelector('#overlay .sheet');return s.scrollTop>0||s.scrollHeight<=s.clientHeight+1}));
  await page.click('[data-book=edit]');
  assert.equal(await press(),'dishname');
  const visited=[];
  for(let i=0;i<22;i++){
   visited.push(await press('Down'));await visible();
   if(visited.includes('nutritionPreview'))break
  }
  assert(visited.includes('dishingredients')||visited.includes('dishsteps'),visited.join(','));
  assert.equal(visited.at(-1),'nutritionPreview');
  assert.equal(await press('Down','Right'),'saveRecipe');
  await press('Back');await wait('.recipePage');await press('Back');await wait('#recipeSearch');
  await press('Back');await wait('#mealEdit');
  console.log('PASS remote: '+w+'px, forms, Back, nutrition, scrolling and sticky actions')
 }
 await screen(1024,600)
};
