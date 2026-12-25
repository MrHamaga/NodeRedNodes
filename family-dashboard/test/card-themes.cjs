'use strict';
const assert=require('node:assert/strict');

// Check the rendered elements in the existing UI fixtures. Switch back before
// yielding so the fixture's clock, storage and navigation stay untouched.
module.exports=async function checkCardThemes(page,selectors){
 const errors=await page.evaluate(selectors=>{
  const root=document.documentElement;
  const attrs=['data-theme','data-layout','data-night'];
  const saved=attrs.map(name=>root.getAttribute(name));
  const failures=[];
  const probe=document.createElement('span');
  document.body.append(probe);
  try{
   for(const name of ['gray','jul','blue','winamp','modern','sund','night']){
    root.dataset.theme=name==='night'?'sund':name;
    root.dataset.layout=['night','sund','jul'].includes(name)?'gray':name==='modern'?'winamp':name;
    root.toggleAttribute('data-night',name==='night');
    for(const [selector,role] of Object.entries(selectors)){
     const elements=document.querySelectorAll(selector);
     if(!elements.length)failures.push('Missing '+selector);
     for(const el of elements){
      const style=getComputedStyle(el);
      const ink=role==='card-action'?'card-on-action':role==='card-button'?'card-button-ink':'ink';
      probe.style.cssText='';
      probe.style.background=style.getPropertyValue('--'+role);
      probe.style.color=style.getPropertyValue('--'+ink);
      if(!probe.style.background||!probe.style.color)throw Error('Missing palette for '+role);
      const expected=getComputedStyle(probe);
      for(const key of ['backgroundColor','backgroundImage','color']){
       if(style[key]!==expected[key])failures.push([name,selector,key,style[key],expected[key]]);
      }
     }
    }
   }
  }finally{
   probe.remove();
   attrs.forEach((name,i)=>saved[i]===null?root.removeAttribute(name):root.setAttribute(name,saved[i]));
  }
  return failures;
 },selectors);
 assert.deepEqual(errors,[]);
};
