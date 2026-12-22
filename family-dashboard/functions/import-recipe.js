// Standalone helper. No shell inputs except the base64-encoded public link.
// Extract structured Recipe fields only. Never run page scripts or fetch media.
const https=require("https"),URLClass=require("url").URL;
const sites=["arla.dk","www.arla.dk","www.valdemarsro.dk","valdemarsro.dk","madensverden.dk","www.madensverden.dk"];
function allowed(link){
 const u=new URLClass(link);
 if(u.protocol!=="https:"||!sites.includes(u.hostname)||u.port||u.username||u.password||u.href.length>500||
   !/^\/[a-zA-Z0-9_/%.-]+$/.test(u.pathname))throw Error("Link");
 return u.origin+u.pathname
}
function clean(s){
 return String(s||"").replace(/<[^>]{0,500}>/g," ").replace(/&(?:amp|nbsp|quot|apos|#39);/g,x=>
  ({"&amp;":"&","&nbsp;":" ","&quot;":"\"","&apos;":"\u0027","&#39;":"\u0027"})[x]).replace(/\s+/g," ").trim()
}
function steps(s){
 if(Array.isArray(s))return s.map(steps).filter(Boolean).join("\n");
 if(s&&typeof s==="object")return steps(s.itemListElement||s.text||s.name);
 return clean(s)
}
function minutes(s){
 const m=/^PT(?:(\d+)H)?(?:(\d+)M)?/i.exec(s);
 return m?Number(m[1]||0)*60+Number(m[2]||0):0
}
function microdata(html){
 function first(key,tag){
  const pattern=new RegExp("<"+tag+"\\b[^>]*itemprop=\""+key+"\"[^>]*>([\\s\\S]*?)<\\/"+tag+"\\s*>","i");
  return (html.match(pattern)||[])[1]||""
 }
 const ingredients=[],pattern=/<li\b[^>]*itemprop="recipeIngredient"[^>]*>([\s\S]*?)<\/li\s*>/gi;
 let match;
 while((match=pattern.exec(html)))ingredients.push(clean(match[1]));
 const time=clean(first("totalTime","span"));
 const amount=clean(first("recipeYield","span")).match(/\d+/);
 const hours=time.match(/(\d+)\s*t/i),mins=time.match(/(\d+)\s*m/i);
 const result={name:clean(first("name","h2")),ingredients:ingredients.join("\n"),
  steps:steps(first("recipeInstructions","div").split(/<\/p\s*>/i)),servings:amount?Number(amount[0]):0,
  minutes:Math.max(minutes(clean(first("cookTime","span"))),(hours?Number(hours[1])*60:0)+(mins?Number(mins[1]):0))};
 if(result.name&&result.ingredients&&result.name.length<=90&&result.ingredients.length<=2000&&result.steps.length<=4000)return result;
 throw Error("Recipe")
}
function parse(html){
 const pattern=/<script\b[^>]*application\/ld(?:\+|&#x2b;|&#43;)json[^>]*>([\s\S]*?)<\/script\s*>/gi;
 let match;
 while((match=pattern.exec(html))){
  let data;
  try{data=JSON.parse(match[1].trim())}catch(e){continue}
  const objects=[].concat(data);
  for(const entry of objects){
   if(!entry||typeof entry!=="object")continue;
   if(entry["@graph"])objects.push(...[].concat(entry["@graph"]));
   if(![].concat(entry["@type"]).includes("Recipe")||!Array.isArray(entry.recipeIngredient))continue;
   const servings=/\d+/.exec(String(entry.recipeYield||""));
   const result={name:clean(entry.name),servings:servings?Number(servings[0]):0,
    minutes:Math.max(minutes(entry.totalTime),minutes(entry.prepTime)+minutes(entry.cookTime)),
    ingredients:entry.recipeIngredient.map(clean).join("\n"),steps:steps(entry.recipeInstructions)};
   if(result.name&&result.ingredients&&result.name.length<=90&&result.ingredients.length<=2000&&result.steps.length<=4000)return result
  }
 }
 return microdata(html)
}
function fetchRecipe(link,hops){
 const url=allowed(link);
 const req=https.get(url,{headers:{"User-Agent":"FamilieRecipeImport/1.0","Accept":"text/html","Accept-Encoding":"identity"}},res=>{
  try{
   if(res.statusCode>=300&&res.statusCode<400&&res.headers.location&&hops<3){
    res.destroy();fetchRecipe(new URLClass(res.headers.location,url).href,hops+1);return
   }
   if(res.statusCode!==200)throw Error("HTTP");
   let html="";
   res.setEncoding("utf8");
   res.on("data",chunk=>{html+=chunk;if(html.length>2500000){res.destroy();finish(null)}});
   res.on("error",()=>finish(null));
   res.on("end",()=>{try{finish(Object.assign(parse(html),{source:url}))}catch(e){finish(null)}})
  }catch(e){res.destroy();finish(null)}
 });
 req.on("error",()=>finish(null))
}
let done=false;
function finish(recipe){
 if(done)return;
 done=true;process.stdout.write(JSON.stringify({recipe}).replace(/[^\x20-\x7e]/g,c=>"\\u"+("0000"+c.charCodeAt(0).toString(16)).slice(-4)),()=>process.exit(0))
}
if(process.argv[1]==="family-import"){
 setTimeout(()=>finish(null),9000);
 try{fetchRecipe(Buffer.from(process.argv[2],"base64").toString("utf8"),0)}catch(e){finish(null)}
}
