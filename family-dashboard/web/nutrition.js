// Adapted extract from Matvaretabellen 2026, Norwegian Food Safety Authority.
// https://www.matvaretabellen.no/en/api/ (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/).
// Food ID, Danish aliases, kcal and g protein per 100 g edible portion,
// working weights in grams and assumptions. No network calls at runtime.
const foodByName=new Map();
for(const [id,names,kcal,protein,units,note] of [
 ["05.016","penne|spaghetti|pasta",347,11.9,{},"tør pasta"],
 ["05.016","lasagneplader|lasagneplade",347,11.9,{"stk":18},"tør pasta"],
 ["05.130","kogt pasta|kogt spaghetti",133,4.2,{},""],
 ["06.038","hvidløg",106,7.9,{"fed":3},""],
 ["08.019","olivenolie",892,0.2,{"dl":90},""],
 ["08.235","olie|rapsolie",892,0.2,{"dl":90},"rapsolie"],
 ["06.070","hakkede tomater|flåede tomater|dåsetomater",21,0.8,{"dåse":400},""],
 ["06.081","passata",24,0.8,{"dl":100},"som blendede tomater"],
 ["01.297","mozzarella",213,15.6,{"stk":125},"i lage"],
 ["06.111","frisk basilikum|basilikum",23,3.2,{},""],
 ["12.022","salt",0,0,{"tsk":6},""],
 ["12.111","peber|sort peber",277,10.4,{"tsk":2},""],
 ["05.381","tortillas|tortilla|tortillaer|hvedetortillas|hvedetortillaer",260,8.5,{"stk":60},"hvede"],
 ["05.248","majstortillas|majstortillaer|majstortilla|majs tortillas|corn tortillas",305,4.8,{"stk":42},"majs"],
 ["06.132","sorte bønner",70,6.6,{"dåse":240},"drænet"],
 ["06.736","majs|sukkermajs",88,2.6,{"dåse":140},"drænet"],
 ["06.266","spidskommen",428,17.8,{"tsk":3},""],
 ["06.524","avocadoer|avocado",191,1.8,{"stk":140},"uden sten og skal"],
 ["06.603","lime|limefrugter",17,0.7,{"stk":30},"saft og frugtkød"],
 ["06.550","citron|citroner",23,1.1,{"stk":40},"saft og frugtkød"],
 ["01.087","cremefraiche|creme fraiche|cremefraiche 18%",189,3,{"dl":100},"18 %"],
 ["06.003","kartoffel|kartofler|små kartofler",72,1.7,{"stk":100},""],
 ["06.284","porrer|porre",29,1.5,{"stk":150},""],
 ["08.237","smør",753,1,{"dl":90},""],
 ["10.100","grøntsagsbouillon|bouillon",145,17,{"dl":2},"gram pulver i tilberedt bouillon"],
 ["01.175","fløde|madlavningsfløde",189,3,{"dl":100},"18 %"],
 ["01.015","piskefløde",353,2,{"dl":100},"37 %"],
 ["06.034","purløg",26,2.7,{},""],
 ["05.052","brød|franskbrød",254,8.1,{"skive":50},"hvidt brød"],
 ["05.501","brioche|briocheboller",435,10.9,{"stk":70},""],
 ["04.220","laks|laksefileter|laksefilet",223,19.9,{"stk":125},"rå laks"],
 ["06.748","broccoli",26,2.9,{"stk":300},""],
 ["01.011","yoghurt|yoghurt naturel",69,4,{"dl":100},"naturel"],
 ["06.120","dild",48,3.5,{},""],
 ["05.212","ris|hvide ris",343,7.8,{"dl":80},"tørre"],
 ["05.305","basmatiris",354,9.2,{"dl":80},"tørre"],
 ["05.306","jasminris",355,7.5,{"dl":80},"tørre"],
 ["05.289","kogte ris",111,2.5,{},""],
 ["06.128","kikærter",94,6.2,{"dåse":240},"drænet"],
 ["10.131","rød karrypasta|karrypasta",269,4.7,{"spsk":18},""],
 ["06.701","kokosmælk",209,2,{"dl":95,"dåse":380},""],
 ["06.048","peberfrugter|peberfrugt|rød peberfrugt",26,0.8,{"stk":140},""],
 ["06.064","spinat|frisk spinat",17,2.8,{},""],
 ["05.062","pizzadej",252,8.4,{"rulle":400},"som pizzabund uden fyld"],
 ["06.062","champignon|champignoner",17,2.3,{"stk":20},""],
 ["06.042","løg|rødløg",30,1,{"stk":100},""],
 ["06.163","oregano",246,9,{"tsk":1},""],
 ["03.205","kyllingebryst|kyllingefilet|kyllingebrystfilet|kyllingebrystfileter",111,23,{"stk":195},"rå filet uden skind"],
 ["06.758","æble|æbler",46,0,{"stk":125},""],
 ["06.158","karry",301,14.3,{"tsk":3,"spsk":9},""],
 ["06.027","ærter|frosne ærter",65,4.9,{},""],
 ["06.085","squash|courgette",17,1.3,{"stk":285},""],
 ["06.036","gulerødder|gulerod",25,0,{"stk":80},""],
 ["06.130","grønne linser",52,5.7,{"dåse":240},"fra dåse"],
 ["10.198","mornaysauce|mornaysovs",114,4.2,{"dl":100},"skøn ud fra hvid sauce"],
 ["01.302","revet ost|gouda|ost",377,25.3,{"skive":20},"gouda"],
 ["05.188","pitabrød",228,7.7,{"stk":75},""],
 ["06.817","færdig falafel|falafel",204,7.8,{},""],
 ["06.010","agurk|agurker",9,0.8,{"stk":325},""],
 ["06.754","tomat|tomater",12,0.4,{"stk":95},""],
 ["06.059","hjertesalat|icebergsalat",12,1,{"stk":150},"som iceberg"],
 ["04.327","torsk|torskefilet",79,17.7,{"stk":150},"rå"],
 ["06.067","spidskål",25,1.5,{"stk":600},"som sommerkål"],
 ["06.164","paprika",316,14.1,{"tsk":3},""],
 ["05.222","nudler|hvedenudler",347,11.2,{},"tørre hvedenudler"],
 ["10.126","soja|sojasauce|sojasovs",84,3,{"dl":115},""],
 ["03.397","hakket oksekød",197,19.4,{},"råt, 13 % fedt"],
 ["03.126","hakket oksekød 4-7%",123,20.7,{},"råt, 4,5 % fedt"],
 ["06.133","kidneybønner|røde kidneybønner",73,6.1,{"dåse":240},"drænet"],
 ["06.115","chili|rød chili",35,1.9,{"stk":7},""],
 ["03.348","hakket grisekød|hakket svinekød",162,19.9,{},"råt, 9 % fedt"],
 ["02.001","æg",149,13,{"stk":55},"uden skal"],
 ["05.003","havregryn",369,14.1,{"dl":40},""],
 ["06.184","røde linser",274,22.5,{"dl":85},"tørre"],
 ["13.033","vand",0,0,{"dl":100},""],
 ["01.292","mælk|letmælk",39,3.6,{"dl":100},"delvist skummet"],
 ["01.236","sødmælk",64,3.4,{"dl":100},""],
 ["01.028","hytteost",97,13,{"dl":100},""],
 ["05.496","mel|hvedemel",343,13.7,{"dl":55},""],
 ["09.002","sukker",400,0,{"dl":90},""],
 ["06.525","banan|bananer",88,1.1,{"stk":100},""]
]){
 for(const name of names.split("|"))foodByName.set(name,{id,kcal,protein,units,note})
}
// Explicit estimates for the unmeasured garnish lines in the starter book.
// Never extend these defaults to arbitrary unquantified ingredients.
const seasonings=new Map([
 ["frisk basilikum, salt og peber",["10 g frisk basilikum","2 g salt","1 g peber"]],
 ["purløg, salt, peber og brød",["5 g purløg","2 g salt","1 g peber","200 g brød"]],
 ["dild, salt og peber",["5 g dild","2 g salt","1 g peber"]],
 ["oregano og olivenolie",["1 g oregano","1 spsk olivenolie"]],
 ["olie, oregano og salt",["1 spsk olie","1 g oregano","2 g salt"]],
 ["citron og salt",["1 citron","2 g salt"]],
 ["paprika og salt",["1 tsk paprika","2 g salt"]],
 ["chili og salt",["1 chili","2 g salt"]],
 ["oregano og salt",["1 g oregano","2 g salt"]],
 ["salt og peber",["2 g salt","1 g peber"]],["salt",["2 g salt"]]
]);
function nutritionLines(ingredients){
 const lines=[];
 for(const text of ingredients.split("\n")){
  const raw=text.replace(/^[-•]\s*/,"").trim().toLowerCase().replace(/\s+/g," ");
  if(!raw)continue;
  const assumed=seasonings.get(raw);
  for(const name of assumed||[raw])lines.push({name,assumed:!!assumed})
 }
 return lines
}
function foodPortion(name){
 const each=name.match(/^(\d+)\s+(.+?)\s+(?:à|a|x|á)\s*(\d+(?:[.,]\d+)?)\s*g$/);
 const match=name.match(/^(\d+\/\d+|\d+(?:[.,]\d+)?|½|¼|¾)\s*(?:(kg|g|ml|cl|dl|l|spsk|tsk|stk|fed|dåser?|ruller?|skiver?)\.?\s+|\s+)(.+)$/);
 if(!each&&!match)return null;
 const food=foodByName.get(each?each[2]:match[3]);
 if(!food)return null;
 let grams;
 if(each)grams=Number(each[1])*Number(each[3].replace(",","."));
 else{
  const bits=match[1].split("/");
  const qty=({"½":0.5,"¼":0.25,"¾":0.75})[match[1]]||Number(bits[0].replace(",","."))/Number(bits[1]||1);
  const unit=(match[2]||"stk").replace(/^(dåse|rulle|skive)r$/,"$1");
  const scale={g:1,kg:1000,dl:1,l:10,cl:0.1,ml:0.01,spsk:0.15,tsk:0.05};
  const weight=unit==="g"||unit==="kg"?scale[unit]:food.units[unit]||food.units.dl*scale[unit];
  grams=qty*weight
 }
 if(!Number.isFinite(grams)||grams<=0||grams>1000000)return null;
 return {grams,kcal:food.kcal,protein:food.protein,note:food.note,id:food.id}
}
const mealNutrients=new WeakMap();
function nutritionFor(recipe,corn){
 const ingredients=recipe.ingredients||"";
 const previous=mealNutrients.get(recipe);
 const key=corn?"corn":"regular";
 const same=previous&&previous.text===ingredients&&previous.servings===recipe.servings&&previous.edits===recipe.nutritionEdits&&previous.side===recipe.breadSide;
 if(same&&previous[key])return previous[key];
 const edits=new Map((recipe.nutritionEdits||[]).map(x=>[x.name,x]));
 const parts=nutritionLines(ingredients).map(line=>{
  const name=corn?cornTortillas(line.name):line.name;
  const custom=edits.get(name);
  const values=custom?(custom.grams>0&&custom.grams<=1000000&&Number.isFinite(custom.kcal)&&custom.kcal<=1000&&
   Number.isFinite(custom.protein)&&custom.protein<=100?custom:null):foodPortion(name);
  return Object.assign({name,assumed:line.assumed,custom:!!custom},values||{})
 });
 let kcal=0,protein=0,missing=0,breadKcal=0,breadProtein=0;
 for(const part of parts){
  if(!part.grams){missing++;continue}
  const energy=part.kcal*part.grams/100,grams=part.protein*part.grams/100;
  kcal+=energy;protein+=grams;
  if(recipe.breadSide&&/brød|flute|baguette/.test(part.name)){
   breadKcal+=energy;breadProtein+=grams
  }
 }
 const complete=parts.length>0&&!missing&&Number.isInteger(recipe.servings)&&recipe.servings>0;
 const serving=complete?{kcal:Math.round(kcal/recipe.servings),protein:Math.round(protein*10/recipe.servings)/10}:null;
 if(serving&&breadKcal)serving.withoutBread={kcal:Math.round((kcal-breadKcal)/recipe.servings),protein:Math.round((protein-breadProtein)*10/recipe.servings)/10};
 const result={parts,serving,missing};
 const cache=same?previous:
  {text:ingredients,servings:recipe.servings,edits:recipe.nutritionEdits,side:recipe.breadSide};
 cache[key]=result;mealNutrients.set(recipe,cache);
 return result
}
function nutritionText(n){
 return n?"Ca. "+n.kcal+" kcal · "+String(n.protein).replace(".",",")+" g protein pr. portion":"Mangler næringsdata"
}
