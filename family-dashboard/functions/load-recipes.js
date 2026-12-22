// @recipes
try{
 if(msg.error&&msg.error.code!=="ENOENT")throw Error("Disk");
 const recipes={};
 const starters=/* @starters */;
 for(const item of starters){
  const recipe=Object.assign({rev:0,favorite:false,rating:0,cook:-1,servings:4},item);
  if(!recipeValid(recipe)||recipes[recipe.id]||recipe.id>=1000)throw Error("Starter");
  recipes[recipe.id]=recipe;
 }
 for(const row of String(msg.payload||"").split("\n")){
  if(!row.trim())continue;
  const recipe=JSON.parse(row);
  if(!recipeValid(recipe)||recipe.rev!==(recipes[recipe.id]||{rev:0}).rev+1)throw Error("Revision");
  recipes[recipe.id]=recipe;
 }
 flow.set("recipes",recipes);flow.set("recipePending",0);
 node.status({fill:"green",shape:"dot",text:"Opskrifter klar"});
}catch(e){
 flow.set("recipes",null);
 node.status({fill:"red",shape:"ring",text:"Tjek opskriftsfilen"});
}
