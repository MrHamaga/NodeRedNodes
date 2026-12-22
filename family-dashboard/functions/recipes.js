function recipeValid(r){
 const text=(s,n)=>typeof s==="string"&&s.length<=n&&!/[\x00-\x09\x0b-\x1f\x7f]/.test(s);
 const number=(n,max)=>Number.isInteger(n)&&n>=1&&n<=max;
 return r&&Number.isSafeInteger(r.id)&&r.id>0&&Number.isSafeInteger(r.rev)&&r.rev>=0&&
  text(r.name,90)&&r.name.trim()!==""&&!r.name.includes("\n")&&
  text(r.ingredients,2000)&&text(r.steps,4000)&&number(r.minutes,1440)&&number(r.servings,50)&&
  ["Let","Mellem","Krævende"].includes(r.level)&&typeof r.favorite==="boolean"&&
  (r.rating===0||number(r.rating,5))&&Number.isInteger(r.cook)&&r.cook>=-1&&r.cook<=3;
}
function recipeKey(name){return name.trim().replace(/\s+/g," ").toLowerCase()}
