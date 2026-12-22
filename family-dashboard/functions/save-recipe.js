if(flow.get("recipePending")!==msg._msgid)return;
flow.set("recipePending",0);
if(msg.error){
 flow.set("recipes",null);msg.statusCode=503;msg.payload={error:"Kunne ikke gemme opskriften på Pi"};return msg
}
const recipes=flow.get("recipes");
recipes[msg.recipe.id]=msg.recipe;flow.set("recipes",recipes);
msg.statusCode=200;msg.payload={recipe:msg.recipe};return msg;
