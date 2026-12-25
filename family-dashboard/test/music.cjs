const assert=require("node:assert/strict");
const pw=require(process.env.PW_MODULE||"playwright");
const selected=require('./fixtures.cjs'),{html}=require('../build.cjs').build();
const {rooms}=require('../site.example.json');
async function checkConnection(page,sonos){
 const held=[],url="**/SmartSettings?sonos=1";
 await page.route(url,r=>{held.push(r)});
 const status=async state=>page.waitForSelector('#sStatus[data-state='+state+']');
 const release=async result=>{
   assert(held.length,"Expected a pending Sonos read");
   await held.shift().fulfill(result);
 };
 const offline={status:503,json:{error:"Offline"}};
 await page.goto("http://mock.local/familie");
 await page.click("#radioOpen");
 await status("loading");
 assert.match(await page.innerText("#sStatus"),/Forbinder/);
 assert.match(await page.innerText("#sGrid"),/Henter rum/);
 // A response from the previous session must not unlock this panel.
 await release({json:sonos});
 assert(await page.isDisabled("#sStop"));
 await release(offline);await status("offline");
 assert.match(await page.innerText("#sStatus"),/Ingen forbindelse/);
 await page.click("#sRetry");await status("loading");
 await release({json:sonos});await status("online");
 await page.click("#sClose");
 await page.click("#radioOpen");await status("loading");
 const cached=async()=>{
   assert.match(await page.innerText("#sStatus"),/Sidst opdateret/);
   assert.match(await page.innerText("#sGrid"),/Weekend/);
   assert.equal(await page.locator("#sGrid output").last().innerText(),"15");
   assert.equal(await page.locator("#sGrid :enabled,#sStop:enabled,#sStart:enabled,#sMusic:enabled").count(),0);
 };
 await cached();
 await release(offline);await release(offline);await status("offline");
 await cached();
 await page.click("#sRetry");await status("loading");await cached();
 sonos.groups[2].rooms[1].volume=17;
 await release({json:sonos});await status("online");
 assert.equal(await page.locator("#sGrid output").last().innerText(),"17");
 await page.click("#sMusic");
 await page.evaluate(()=>document.dispatchEvent(new Event("familyDevices")));
 await status("loading");
 await release(offline);await status("offline");
 assert(await page.isDisabled("#sLists button:first-child"));
 assert(await page.isDisabled("#sTarget"));
 await page.unroute(url);
 sonos.groups[2].rooms[1].volume=15;
 await page.click("#sRetry");await status("online");
 assert(await page.isEnabled("#sLists button:first-child"));
 await page.click("#sClose");
 // A settings outage is independent of the room status.
 await page.route("**/SmartSettings?radio=1",r=>r.fulfill(offline),{times:1});
 await page.click("#radioOpen");await status("online");
 await page.waitForSelector("#sRetry");
 assert.match(await page.innerText("#sHint"),/Kunne ikke hente indstillinger/);
 assert(await page.isEnabled("#sStop")&&await page.isDisabled("#sMusic"));
 await page.click("#sRetry");await page.waitForSelector("#sMusic:enabled");
 await page.click("#sClose");
 // Closing the child must not fire Hjem's return handler early.
 await page.click("#smartOpen");await page.click("#houseSound");await page.click("#sPrefs");
 await page.click("#sRadio");await page.click("#radioCancel");
 assert(await page.isVisible("#sConfig")&&await page.isHidden("#smartHome"));
 await page.click("#sClose");await page.waitForSelector("#houseSound");
 await page.click("#houseClose");
}
(async()=>{
 const browser=await pw.chromium.launch();
 try{
 for(const theme of ['sund','winamp','modern','blue','gray','jul'])
 for(const [width,height] of [[1024,600],[390,844],[800,480]]){
  const page=await browser.newPage({viewport:{width,height}});
  page.setDefaultTimeout(4500);
  const errors=[],commands=[];
  page.on("pageerror",e=>errors.push(e.message));
  const plan=Object.fromEntries(rooms.map(room=>[room,{start:"07:00",stop:"08:00",volume:8}]));
  const cfg={mode:"pause",rev:"a",station:"p6",plan,zones:rooms.slice(0,2),extra:{back:"",enabled:true,skip:"",artists:[],favs:["s45455"],lists:[[["Demo","a".repeat(22)],...selected],[],[],[]]}};
  const sonos={today:"2026-12-20",tomorrow:"2026-12-21",missing:[],groups:["A","B"].map(key=>({key,state:"stopped",rooms:[{name:key,volume:8,mute:false}]}))};
  sonos.groups[0].state="playing";sonos.groups[0].title="Other music";
  const pair={key:"pair",state:"playing",title:"Weekend",artist:"Demo",pause:true,next:true,position:3,
    rooms:[{name:"Rum 1",volume:11},{name:"Rum 2",volume:15}]};
  sonos.groups.push(pair);
  const art=await page.screenshot({type:"jpeg",clip:{x:0,y:0,width:48,height:48}});
  const covers=[];pair.cover="first";
  await page.route("**/*",route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.pathname==="/familie")return route.fulfill({contentType:"text/html; charset=utf-8",body:html});
   if(url.pathname==="/SmartSettings"){
    if(url.searchParams.has("cover")){
      const key=url.searchParams.get("cover");
      covers.push(key);
      if(request.headers()["x-familie"]!=="1"||key==="missing")return route.fulfill({status:404,body:""});
      return route.fulfill({contentType:"image/jpeg",body:art});
    }
    const isRadio=url.searchParams.has("radio");
    if(request.method()==="POST"){
      if(isRadio)Object.assign(cfg,request.postDataJSON());
      else{
       const cmd=request.postDataJSON();commands.push(cmd);
       if(cmd.action==="pause")Object.assign(pair,{state:"paused",play:true,pause:false,next:false});
       if(cmd.action==="play")Object.assign(pair,{state:"playing",play:false,pause:true,next:true});
       if(cmd.action==="next")Object.assign(pair,{title:"New song",position:4,cover:"second"});
       if(cmd.action==="groupVolume")pair.rooms.forEach(r=>r.volume+=cmd.value);
       return route.fulfill({json:{note:"Ok"}})
      }
    }
    return route.fulfill({json:isRadio?cfg:sonos});
   }
   if(url.pathname.endsWith("puls"))return route.fulfill({body:"ok"});
   if(url.pathname.endsWith("fotos"))return route.fulfill({json:{items:{}}});
   if(url.pathname.endsWith("kalender"))return route.fulfill({json:{mode:"titles",events:[]}});
   return route.fulfill({status:503,body:""});
  });
  const click=s=>page.locator(s).click();
  const night=theme==="sund"&&width!==800;
  if(theme==="sund")await page.clock.setFixedTime(new Date(night?"2026-12-20T22:00Z":"2026-12-20T11:00Z"));
  const background=s=>page.locator(s).first().evaluate(el=>getComputedStyle(el).backgroundColor);
  async function checkNight(selector,token){
    if(!night)return;
    const errors=await page.evaluate(([selector,token])=>{
      const probe=document.createElement("span");
      document.body.append(probe);
      probe.style.color="var(--"+token+")";
      const expected=getComputedStyle(probe).color;
      probe.remove();
      return selector.split(",").filter(s=>{
        const elements=document.querySelectorAll(s);
        return !elements.length||[...elements].some(el=>getComputedStyle(el).backgroundColor!==expected);
      });
    },[selector,token]);
    assert.deepEqual(errors,[],selector+" should use --"+token);
  }
  async function checkLayout(){
    assert(await page.locator('#sound').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
  }
  await page.addInitScript(theme=>localStorage.setItem('familie.theme',theme),theme);
  if(night&&width===390){
    await checkConnection(page,sonos);
    covers.length=0;
  }
  await page.goto("http://mock.local/familie");
  await page.waitForSelector("#nowPlaying");
  await page.waitForSelector("#playingCover");
  assert(await page.isHidden("#playingInfo svg"));
  const firstCover=await page.getAttribute("#playingCover","src");
  assert.equal(await page.innerText("#playingNames"),"Rum 2 + Rum 1");
  assert.equal(await page.textContent("#playingRoom"),"Spiller nu · Rum 2 + Rum 1");
  assert.equal(await page.innerText("#playingTrack"),"Demo · Weekend");
  assert.equal(await page.innerText("#playingLevel"),"13");
  const tap=async id=>{
    await click("#"+id);
    await page.waitForSelector("#nowPlaying:not([aria-busy])");
    assert(await page.isHidden("#sonosPanel"));assert(await page.isHidden("#lightbox"));
  };
  await tap("quickToggle");
  assert.equal(await page.getAttribute("#quickToggle","aria-label"),"Afspil");
  assert(await page.isDisabled("#quickNext"));
  assert.match(await page.textContent("#playingRoom"),/^Pause/);
  await tap("quickToggle");await tap("quickNext");
  assert.equal(await page.innerText("#playingTrack"),"Demo · New song");
  await tap("quieter");assert.equal(await page.innerText("#playingLevel"),"11");
  await tap("louder");assert.equal(await page.innerText("#playingLevel"),"13");
  await page.waitForSelector("#playingCover");
  assert.notEqual(await page.getAttribute("#playingCover","src"),firstCover);
  assert.deepEqual(covers,["first","second"]);
  assert.deepEqual(commands.map(c=>c.action),["pause","play","next","groupVolume","groupVolume"]);
  assert(commands.every(c=>c.key==="pair"&&c.room==="Rum 1"));
  assert.equal(commands[2].position,3);
  assert.deepEqual(commands[3].previous,{"Rum 1":11,"Rum 2":15});
  commands.length=0;
  for(const w of [width,320,360,480,741,1024,1280]){
   await page.setViewportSize({width:w,height});
   const ok=await page.evaluate(()=>{
    const strip=document.querySelector('#nowPlaying'),bounds=strip.getBoundingClientRect();
    return strip.scrollWidth<=strip.clientWidth+1&&[...strip.querySelectorAll("button")].every(b=>{
      const box=b.getBoundingClientRect();
      return box.left>=bounds.left-1&&box.right<=bounds.right+1&&box.width>=44&&
       box.top>=bounds.top&&box.bottom<=bounds.bottom&&(b.id==="playingInfo"||box.height>=44);
    });
   });
   assert(ok,'inline controls fit at '+w);
  }
  await page.setViewportSize({width,height});
  pair.title="Next song";pair.cover="missing";
  await click("#plantab");await click("#daytab");
  await page.waitForFunction(()=>document.querySelector("#playingTrack").textContent==="Demo · Next song");
  await page.waitForSelector("#playingCover",{state:"hidden"});
  if(width===1024)assert(await page.isVisible(['winamp','modern'].includes(theme)?'#spectrum':'#playingInfo svg'));
  pair.cover=null;
  pair.title="Weekend";
  await click("#playingInfo");await page.waitForSelector("#sGrid .live");
  if(theme==="blue")assert.notEqual(await background(".sCard.live"),await background(".sCard:not(.live)"));
  await checkNight("#sound","paper");
  await checkNight("#sHome","card-action");
  await click("#sMusic");await checkLayout();
  await checkNight("#sTarget","charcoal");
  await checkNight("#sPeople button[aria-pressed=true]","card-action");
  assert.equal(await page.inputValue("#sTarget"),"pair");
  assert.equal(await page.innerText("#sPlaying"),"Spiller nu · Demo · Weekend");
  assert.equal(await page.locator("#sLists button").count(),6);
  await page.selectOption("#sTarget","B");
  await click("#sHome");await click("#sMusic");
  assert.equal(await page.inputValue("#sTarget"),"B");
  assert(await page.isHidden("#sPlaying"));
  if(process.env.PREVIEW)await page.screenshot({path:"dist/"+theme+"-music-"+width+".png"});
  await click("#sLists button:last-child");
  await checkNight("#sConfirm","white");
  assert.match(await page.innerText("#sQuestion"),/Erstat køen i B .*Weekend/);
  await click("#sNo");assert.equal(commands.length,0);
  await click("#sLists button:nth-child(4)");await click("#sYes");
  await page.waitForFunction(()=>document.querySelector("#sNote").textContent==="Ok");
  assert.deepEqual(commands,[{key:"B",room:"B",action:"list",value:0,id:selected[2][1]}]);
  await click("#sPeople button:nth-child(2)");await click("#sManage");
  await checkLayout();
  for(let i=0;i<2;i++){
   await click("#sLinks .sManage:visible");
   const row=page.locator("#sLinks .sEntry:visible").last();
   await row.locator("input").first().fill("Test "+i);
   await row.locator("input").last().fill("spotify:playlist:"+selected[0][1]);
  }
  await click("#sSave");assert.match(await page.innerText("#sFormError"),/allerede/);
  await checkNight("#sBack,#sArtists,.sEntry input","charcoal");
  await page.locator("#sLinks .sEntry:visible input").last().fill("https://open.spotify.com/playlist/"+selected[1][1]+"?si=abc");
  await click("#sEditPeople button:first-child");
  if(process.env.PREVIEW)await page.screenshot({path:"dist/"+theme+"-edit-"+width+".png"});
  await click("#sSave");await page.waitForSelector("#sRooms:visible");
  assert.deepEqual(cfg.extra.lists.map(l=>l.length),[6,2,0,0]);
  await click("#sMusic");assert.equal(await page.locator("#sLists button").count(),6);
  await click("#sPeople button:nth-child(2)");assert.equal(await page.locator("#sLists button").count(),2);
  await click("#sManage");await page.locator("#sLinks .sEntry:visible button").first().click();await click("#sSave");
  await page.waitForSelector("#sRooms:visible");
  assert.equal(cfg.extra.lists[1].length,1);assert.deepEqual(cfg.extra.lists[0].slice(1),selected);
  await click("#sRadio");await page.waitForSelector("#radioSave:enabled");
  await checkNight("#radioSheet","paper");
  await checkNight("#radioPause","card-action");
  await checkNight("#radioGrid .chosen,#radioStations .chosen","tile");
  await checkNight("#moreStation,#radioGrid .entry input","charcoal");
  const paused=await background("#radioPause");
  await click("#radioPause");
  assert.notEqual(await background("#radioPause"),paused);
  assert.equal(await page.getAttribute("#radioClose","aria-label"),"Tilbage til Sonos");
  assert(await page.evaluate(()=>!document.getElementById("sonosPanel").hidden&&document.getElementById("sonosPanel").inert));
  await click("#radioClose");
  assert(await page.isVisible("#sRooms"));
  assert(await page.locator("#sRadio").evaluate(el=>el===document.activeElement));
  if(night&&width===390){
    await click("#sMusic");await click("#sRadio");await page.keyboard.press("Escape");
    assert(await page.isVisible("#sPlay"));
    await click("#sRadio");await click("#radioPause");await click("#radioSave");
    await page.waitForSelector("#sPlay");
    await click("#sHome");await page.waitForSelector("#sStart:enabled");
  }
  await click("#sClose");pair.rooms.reverse();
  await click("#radioOpen");await click("#sMusic");
  assert.equal(await page.inputValue("#sTarget"),"pair");
  assert.equal(await page.locator("#sTarget option:checked").innerText(),"Rum 2 + Rum 1");
  pair.rooms.push({name:"Rum 3"});pair.state="paused";
  await click("#sClose");
  await page.getByText("Other music",{exact:true}).first().waitFor();
  assert(await page.isDisabled("#quickNext"));assert(await page.isDisabled("#quickToggle"));
  await click("#radioOpen");await click("#sMusic");
  assert.equal(await page.inputValue("#sTarget"),"");
  await click("#sLists button:first-child");
  assert.equal(await page.innerText("#sNote"),"Vælg først et rum.");
  assert.equal(commands.length,1);
  sonos.groups[0].state="stopped";
  await click("#sClose");await page.waitForSelector("#nowPlaying",{state:"hidden"});
  assert.deepEqual(errors,[]);await page.close();console.log(theme,width,"PASS");
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
