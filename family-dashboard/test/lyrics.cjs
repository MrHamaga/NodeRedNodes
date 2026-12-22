'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require(process.env.PW_MODULE||'playwright');
const {html}=require('../build.cjs').build();
const remote=fs.readFileSync(require.resolve('../tv/app/assets/remote.js'),'utf8');

async function check(browser,width,height,tv){
 const page=await browser.newPage({viewport:{width,height},hasTouch:!tv});
 page.setDefaultTimeout(5000);
 const errors=[],lookups=[],commands=[];
 page.on('pageerror',e=>errors.push(e.message));
 const g={key:"song",state:"playing",title:"Aftenlys",artist:"Demo",lyricsId:"first",cover:"art",
   duration:234,elapsed:12,position:8,pause:true,next:true,rooms:[{name:"Rum 3",volume:14}]};
 const other={...g,key:"other",state:"stopped",rooms:[{name:"Rum 1"},{name:"Rum 2"}],lyricsId:"other"};
 const art=await page.evaluate(()=>{
   const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
   ctx.fillStyle="#235a85";ctx.fillRect(0,0,300,150);
   ctx.fillStyle="#ab4b43";ctx.fillRect(150,0,150,150);
   return canvas.toDataURL().split(",")[1];
 });
 let release;
 const delayed=new Promise(resolve=>{release=resolve});
 await page.route("**/*",async route=>{
   const req=route.request(),{pathname,searchParams:q,origin}=new URL(req.url());
   assert.equal(origin,"https://demo.local");
   const json=data=>route.fulfill({json:data});
   if(pathname==="/familie")return route.fulfill({contentType:"text/html; charset=utf-8",body:html});
   if(pathname.endsWith("/puls"))return route.fulfill({body:"ok",headers:tv?{}:{"X-Familie-Display":"hub"}});
   if(pathname.endsWith("/madplan"))return json({days:{}});
   if(pathname.endsWith("/fotos"))return json({items:{}});
   if(pathname!=="/SmartSettings")return route.fulfill({status:404,body:""});
   if(q.has("cover"))return route.fulfill({contentType:"image/png",body:Buffer.from(art,"base64")});
   if(q.has("lyrics")){
     assert.equal(req.headers()["x-familie"],"1");
     const id=q.get("lyrics");lookups.push(id);
     if(id==="late")await delayed;
     if(id==="plain")return json({plain:"En lang tekst\n".repeat(45)+"<img>"});
     if(id==="none")return json({});
     if(id==="offline")return route.fulfill({status:502,body:"{}"});
     return json({synced:"[00:02.30] Første linje\n[00:08.00] Stjerner over byen\n[00:12.10] Lyset falder ind\n[00:14.00] Vi går hjem igen\n[00:19.00][00:30.00] Under samme himmel\n[00:40.00] Sidste linje"});
   }
   if(req.method()==="POST"){
     const cmd=req.postDataJSON();commands.push(cmd);
     if(cmd.action==="pause")Object.assign(g,{state:"paused",play:true,pause:false,elapsed:14});
     if(cmd.action==="play")Object.assign(g,{state:"playing",play:false,pause:true});
     if(cmd.action==="next")Object.assign(g,{title:"Næste",lyricsId:"plain",position:9});
     if(cmd.action==="groupVolume")g.rooms[0].volume+=cmd.value;
     return json({note:"Ok"});
   }
   return json({groups:[other,g],serverTime:10500});
 });
 g.sampledAt=10000;
 await page.addInitScript(()=>localStorage.setItem("familie.theme","jul"));
 await page.goto("https://demo.local/familie");
 await page.waitForSelector("#playingCover");
 const key=async(...steps)=>page.evaluate(steps=>{
   steps.forEach(s=>familieTv.key(s));return familieTv.selected.id;
 },steps);
 if(tv){
   await page.evaluate(remote);
   const path=await page.evaluate(()=>{
     const todo=new Map([[familieTv.selected,[]]]);
     for(const steps of todo.values())for(const direction of ["Down","Left","Right","Up"]){
       document.getElementById("plantab").click();familieTv.key("Back");
       const path=steps.concat(direction);path.forEach(s=>familieTv.key(s));
       if(familieTv.selected.id==="lyricsOpen")return path;
       if(!todo.has(familieTv.selected))todo.set(familieTv.selected,path);
     }
   });
   assert(path,"Sangtekst reachable via D-pad");assert.equal(await key("OK"),"sClose");
 }else await page.tap("#lyricsOpen");
 const current=page.locator("#lyricLines p[aria-current]");
 await current.waitFor();
 assert.equal(await current.textContent(),"Lyset falder ind");
 assert.match(await page.locator("#lyrics").evaluate(el=>el.style.getPropertyValue("--art")),/blob:/);
 await page.waitForFunction(()=>{
   const p=document.querySelector("#lyricLines [aria-current]").getBoundingClientRect();
   const r=document.getElementById("lyricLines").getBoundingClientRect();
   return Math.abs(p.top+p.bottom-r.top-r.bottom)<4;
 });
 if(process.env.PREVIEW)await page.screenshot({path:"dist/lyrics-"+width+".png"});
 await page.waitForFunction(()=>document.querySelector("#lyricLines [aria-current]")?.textContent==="Vi går hjem igen");
 other.state="playing";
 const button=async id=>{await page.click("#"+id);await page.waitForSelector("#nowPlaying:not([aria-busy])")};
 await button("quickToggle");
 assert.equal(await page.getAttribute("#quickToggle","aria-label"),"Afspil");
 assert.equal(await page.textContent("#lyricTime"),"0:14 / 3:54");
 await button("louder");assert.equal(await page.textContent("#playingLevel"),"16");
 await button("quickToggle");
 assert.deepEqual(lookups,["first"]);
 const refresh=async()=>page.evaluate(()=>document.getElementById("home").dispatchEvent(new Event("showhome")));
 g.elapsed=31;await refresh();
 await page.waitForFunction(()=>document.querySelector("#lyricLines [aria-current]")?.textContent==="Under samme himmel");
 g.lyricsId="late";await refresh();await page.getByText("Henter sangtekst…").waitFor();
 await button("quickNext");await page.waitForSelector("#lyricPages");
 release();
 assert.equal(commands.at(-1).position,8);
 assert(commands.every(cmd=>cmd.key==="song"));
 assert.equal(await page.locator("#lyricLines img").count(),0);
 if(tv){
   await key("Down","Down","OK");
 }else await page.tap("#lyricPages button:last-child");
 assert(await page.locator("#lyricLines").evaluate(el=>el.scrollTop>0));
 g.lyricsId="none";await refresh();await page.getByText("Ingen sangtekst til dette nummer").waitFor();
 g.lyricsId="offline";await refresh();await page.getByText(/Kunne ikke hente sangteksten/).waitFor();
 if(tv)assert.equal(await key("Back"),"lyricsOpen");
 else await page.tap("#sClose");
 assert(await page.isHidden("#sonosPanel"));
 assert(await page.isVisible("#nowPlaying #quickToggle"));
 assert.deepEqual(lookups,["first","late","plain","none","offline"]);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log("PASS Sangtekst",tv?"TV":"Hub",width);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PW_EXE});
 try{
   await check(browser,1024,600,false);
   await check(browser,1280,720,true);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
