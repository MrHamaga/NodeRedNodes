// Shared by the browser's day suggestions and the Pi's weekly planner.
// Adjust the dinner and its shopping lines, never the saved recipe or pantry.
function cornTortillas(text){
 return text.replace(/\b(?:(?:hvede|fuldkorns?(?:hvede)?|wheat|flour)[- ]?)?tortilla(?:er|s)?\b(?!\s+(?:af majs|chips))/gi,
  (word,index,source)=>/(?:majs|corn)[- ]$/i.test(source.slice(0,index))?word:"majstortillas")
}
function preferCorn(home,prefs){
 return prefs.some((pref,i)=>pref.wheat&&home[i]!=="2")
}
// Wheat is a preference. These are clues for ranking, not allergen checks.
function wheatFit(recipe){
 const original=[recipe.name,recipe.main,recipe.ingredients].filter(Boolean).join("\n").toLowerCase();
 const text=cornTortillas(original);
 const brioche=text.includes("brioche");
 const rest=text.replace(/brioche(?:[- ]?(?:burger[- ]?)?(?:brød\w*|bolle(?:r|rne|n)?|buns?|rolls?|bread))?s?/g," ")
  .replace(/boller i karry|uden brød|uden bolle|breadless|boghvede\w*|(?:glutenfri\w*|majs|linse|ris)[- ]?(?:brød|pasta|nudler|spaghetti|pizza|penne|wraps?)\b/g," ");
 const bread=/brød|flutes?\b|baguette|ciabatta|focaccia|bagel|toast|pita\b|rundstykke|(?:fransk|burger|grov|hvede|sandwich)bolle|naan\b|\b(?:bolle|boller|buns?|loaf|bread)\b/.test(rest)||
  !brioche&&/sandwich|burgers?\b|hotdog/.test(rest);
 const wheat=/hvede|durum|spelt|pizzadej|pizzabund|lasagneplader|couscous|bulgur|\b(?:pizza|pasta|spaghetti|penne|lasagne|wraps?|wheat|noodles|nudler|bagels?)\b/.test(rest);
 return {side:bread&&recipe.breadSide,penalty:bread&&!recipe.breadSide?40:wheat?20:0,
  corn:text!==original||/majstortilla|corn tortilla/.test(text)}
}
function tasteMatch(recipe,home,preferences){
 const words=[recipe.name,recipe.ingredients,recipe.category,recipe.main,recipe.cuisine].filter(Boolean).join("\n").toLowerCase();
 const result={fans:[],dislikes:[],avoid:[],skipBread:[],priority:0,reasons:[]};
 const serving=nutritionFor(recipe,preferCorn(home,preferences||[])).serving;
 result.nutrition=serving;
 let fit;
 (preferences||[]).forEach((pref,i)=>{
  if(home[i]==="2")return;
  const matches=s=>(s||"").split(",").some(term=>term.trim()&&words.includes(term.trim().toLowerCase()));
  if(matches(pref.avoid)){result.avoid.push(i);return}
  if(home[i]==="1"){
   if(matches(pref.dislikes))result.dislikes.push(i);
   else if(matches(pref.likes))result.fans.push(i)
  }
  const weight=home[i]==="1"?1:0.5;
  if(pref.wheat){
   if(!fit)fit=wheatFit(recipe);
   if(fit.side)result.skipBread.push(i);
   result.priority-=fit.penalty*weight
  }
  // Smooth bounded ranking weights, not daily targets. Missing data gives
  // no nutrition bonus. Tags remain available for filtering the collection.
  const n=serving&&pref.wheat&&fit.side?serving.withoutBread:serving;
  if(!n)return;
  if(pref.focus==="protein")result.priority+=weight*24*n.protein/(30+n.protein);
  if(pref.focus==="light")result.priority+=weight*24*500/(500+n.kcal);
 });
 if(fit&&fit.corn)result.reasons.push("Brug majstortillas");
 if(fit&&fit.penalty)result.reasons.push("Typisk med hvede");
 return result
}
