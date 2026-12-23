function recipeValid(r){
 const text=(s,n)=>typeof s==="string"&&s.length<=n&&!/[\x00-\x09\x0b-\x1f\x7f]/.test(s);
 const number=(n,max)=>Number.isInteger(n)&&n>=1&&n<=max;
 const line=(s,n)=>text(s,n)&&!s.includes("\n");
 const optional=(key,valid)=>r[key]===undefined||valid(r[key]);
 return r&&Number.isSafeInteger(r.id)&&r.id>0&&Number.isSafeInteger(r.rev)&&r.rev>=0&&
  text(r.name,90)&&r.name.trim()!==""&&!r.name.includes("\n")&&
  text(r.ingredients,2000)&&text(r.steps,4000)&&number(r.minutes,1440)&&number(r.servings,50)&&
  ["Let","Mellem","Krævende"].includes(r.level)&&typeof r.favorite==="boolean"&&
  (r.rating===0||number(r.rating,5))&&Number.isInteger(r.cook)&&r.cook>=-1&&r.cook<=3&&
  optional("category",s=>["Andet","Vegetar","Fisk","Fjerkræ","Oksekød","Gris"].includes(s))&&
  optional("price",s=>["Ukendt","Billig","Mellem","Dyr"].includes(s))&&
  ["main","cuisine"].every(k=>optional(k,s=>line(s,50)))&&
  ["batch","freeze","prep","protein","light","breadSide"].every(k=>optional(k,v=>typeof v==="boolean"))&&
  optional("nutritionEdits",rows=>Array.isArray(rows)&&rows.length<=100&&new Set(rows.map(x=>x&&x.name)).size===rows.length&&
   rows.every(x=>x&&line(x.name,2000)&&x.name.trim()&&Object.keys(x).length===4&&
    Number.isFinite(x.grams)&&x.grams>0&&x.grams<=1000000&&
    Number.isFinite(x.kcal)&&x.kcal>=0&&x.kcal<=1000&&Number.isFinite(x.protein)&&x.protein>=0&&x.protein<=100))&&
  optional("source",s=>line(s,500)&&(!s||/^https:\/\/[a-z0-9.-]+\/[^\s<>"']*$/i.test(s)))&&
  optional("photo",s=>typeof s==="string"&&(!s||s.length<=50000&&/^\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(s)));
}
// Rebuild old names from recipe revisions for meals saved before IDs.
function rememberNames(item,previous){
 const names=new Set(previous&&previous.oldNames);
 if(previous)names.add(recipeKey(previous.name));
 names.delete(recipeKey(item.name));
 if(names.size)item.oldNames=Array.from(names);
 else delete item.oldNames
}
function recipeKey(name){return name.trim().replace(/\s+/g," ").toLowerCase()}
