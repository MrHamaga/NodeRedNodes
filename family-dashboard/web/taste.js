// Shared by the browser's day suggestions and the Pi's weekly planner.
function tasteMatch(recipe,home,preferences){
 const words=[recipe.name,recipe.ingredients,recipe.category,recipe.main,recipe.cuisine].filter(Boolean).join("\n").toLowerCase();
 const result={fans:[],dislikes:[],avoid:[]};
 (preferences||[]).forEach((pref,i)=>{
  if(home[i]==="2")return;
  const matches=s=>s.split(",").some(term=>term.trim()&&words.includes(term.trim().toLowerCase()));
  if(matches(pref.avoid))result.avoid.push(i);
  else if(home[i]==="1"){
   if(matches(pref.dislikes))result.dislikes.push(i);
   else if(matches(pref.likes))result.fans.push(i)
  }
 });
 return result
}
