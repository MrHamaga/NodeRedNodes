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
      const color=token=>{
       probe.style.color=style.getPropertyValue('--'+token);
       if(!probe.style.color)throw Error('Missing color '+token);
       return getComputedStyle(probe).color;
      };
      const bg=color(role),fg=color(role==='card-action'?'card-on-action':'ink');
      if(style.backgroundColor!==bg||style.backgroundImage!=='none'||style.color!==fg)
       failures.push([name,selector,style.backgroundColor,style.color,bg,fg]);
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
