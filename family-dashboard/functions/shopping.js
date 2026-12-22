function shoppingKey(name){
 const plurals={løg:"løg",citroner:"citron",limefrugter:"lime",agurker:"agurk",tomater:"tomat",
  gulerødder:"gulerod",porrer:"porre",peberfrugter:"peberfrugt",æbler:"æble",avocadoer:"avocado"};
 const key=recipeKey(name);
 return Object.prototype.hasOwnProperty.call(plurals,key)?plurals[key]:key
}
// Aggregate before rounding. Keep different package types separate, and never
// guess a quantity for an ingredient written as free text.
function shoppingList(rows,checked,extras=[]){
 const groups=new Map();
 const units={kg:["g",1000],g:["g",1],l:["ml",1000],dl:["ml",100],cl:["ml",10],ml:["ml",1],
  tsk:["tsk",1],spsk:["spsk",1],fed:["fed",1],stk:["",1],dåse:["dåse",1],dåser:["dåse",1],
  rulle:["rulle",1],ruller:["rulle",1],pakke:["pakke",1],pakker:["pakke",1]};
 function add(line,factor,i,staple){
  let name=line.trim().replace(/\s+/g," "),unit="",amount=null;
  if(!name)return;
  const number=name.match(/^(\d+(?:[.,]\d+)?|\d+\/\d+|½|¼|¾)\s*([a-zæøå]+\.?)?\s+(.+)$/i);
  if(number){
   const parts=number[1].split("/");
   const n=({"½":0.5,"¼":0.25,"¾":0.75})[number[1]]||Number(parts[0].replace(",","."))/Number(parts[1]||1);
   const token=(number[2]||"").replace(/\.$/,"").toLowerCase();
   const pair=Object.prototype.hasOwnProperty.call(units,token)?units[token]:null;
   if(n>0&&n<=100000&&(!token||pair||/^\S+\s/.test(name))){
    amount=n*factor*(pair?pair[1]:1);
    unit=pair?pair[0]:"";
    name=pair?number[3]:name.slice(number[1].length).trim()
   }
  }
  if(staple){
   const pair=units[staple.unit];
   name=staple.name;amount=staple.quantity*pair[1];unit=pair[0]
  }
  const key=shoppingKey(name);
  const id=JSON.stringify([key,amount===null?null:unit]);
  if(!groups.has(id))groups.set(id,{name,unit,amount:amount===null?null:0,days:[]});
  const item=groups.get(id);
  if(amount!==null)item.amount+=amount;
  if(staple){item.staple=staple;item.pack=amount}
  else if(!item.days.includes(i))item.days.push(i)
 }
 rows.forEach((day,i)=>{
  if(!day.recipe||!day.portions||day.skip)return;
  const ingredients=day.corn?cornTortillas(day.recipe.ingredients):day.recipe.ingredients;
  for(const raw of ingredients.split("\n")){
   const line=raw.trim().replace(/^[-•]\s*/,"");
   const simple=/^[a-zæøå ]+(?:,\s*[a-zæøå ]+)* og [a-zæøå ]+$/i.test(line)&&
    /(?:salt|peber|olie)/i.test(line);
   for(const ingredient of simple?line.split(/,\s*|\s+og\s+/i):[line]){
    add(ingredient,day.portions/day.recipe.servings,i)
   }
  }
 });
 for(const staple of extras)add(staple.name,1,null,staple);
 const items=[];
 groups.forEach((item,key)=>{
  let n=item.amount,u=item.unit;
  const id=JSON.stringify([key,n===null?null:Math.round(n*100000)]);
  if(n!==null){
   if(!u||["dåse","rulle","pakke","fed"].includes(u))n=Math.ceil(n-1e-8);
   if(u==="g"&&n>=1000){n/=1000;u="kg"}
   if(u==="ml"&&n>=1000){n/=1000;u="l"}
   if(["dåse","rulle","pakke"].includes(u)&&n!==1)u+="r";
   if(!u)u="stk.";
  }
  const qty=n===null?"":String(Math.max(0.01,Math.round(n*100)/100)).replace(".",",")+" "+u;
  const line={id,name:item.name,unit:item.unit,amount:item.amount,qty,days:item.days,done:checked.includes(id)};
  if(item.staple){
   line.staple=item.staple.id;
   line.section=item.staple.section;
   if(item.staple.price!==null)line.estimate=Math.ceil(item.amount/item.pack-1e-8)*item.staple.price
  }
  items.push(line)
 });
 return items.sort((a,b)=>a.name.localeCompare(b.name,"da"))
}
