const assert=require("node:assert/strict");
const pw=require(process.env.PW_MODULE||"playwright");
const selected=require('./fixtures.cjs'),{html}=require('../build.cjs').build();
(async()=>{
 const browser=await pw.chromium.launch();
 try{
 for(const [width,height] of [[1024,600],[390,844],[800,480]]){
  const page=await browser.newPage({viewport:{width,height}});
  page.setDefaultTimeout(4500);
  const errors=[],commands=[];
  page.on("pageerror",e=>errors.push(e.message));
  const cfg={mode:"pause",rev:"a",station:"p6",plan:{},zones:[],extra:{back:"",enabled:true,skip:"",artists:[],favs:["s45455"],lists:[[["Demo","a".repeat(22)],...selected],[],[],[]]}};
  const sonos={today:"2026-12-20",tomorrow:"2026-12-21",missing:[],groups:["A","B"].map(key=>({key,state:"stopped",rooms:[{name:key,volume:8,mute:false}]}))};
  await page.route("**/*",route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.pathname==="/familie")return route.fulfill({contentType:"text/html; charset=utf-8",body:html});
   if(url.pathname==="/SmartSettings"){
    const isRadio=url.searchParams.has("radio");
    if(request.method()==="POST"){
      if(isRadio)Object.assign(cfg,request.postDataJSON());
      else{commands.push(request.postDataJSON());return route.fulfill({json:{note:"Ok"}})}
    }
    return route.fulfill({json:isRadio?cfg:sonos});
   }
   if(url.pathname.endsWith("puls"))return route.fulfill({body:"ok"});
   if(url.pathname.endsWith("fotos"))return route.fulfill({json:{items:{}}});
   if(url.pathname.endsWith("kalender"))return route.fulfill({json:{mode:"titles",events:[]}});
   return route.fulfill({status:503,body:""});
  });
  const click=s=>page.locator(s).click();
  async function checkLayout(){
    assert(await page.locator('#sound').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
  }
  await page.goto("http://mock.local/familie");
  await click("#radioOpen");await click("#sMusic");await checkLayout();
  assert.equal(await page.locator("#sLists button").count(),6);
  await page.selectOption("#sTarget","B");
  if(process.env.PREVIEW)await page.screenshot({path:"dist/music-"+width+".png"});
  await click("#sLists button:last-child");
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
  await page.locator("#sLinks .sEntry:visible input").last().fill("https://open.spotify.com/playlist/"+selected[1][1]+"?si=abc");
  await click("#sEditPeople button:first-child");
  if(process.env.PREVIEW)await page.screenshot({path:"dist/edit-"+width+".png"});
  await click("#sSave");await page.waitForSelector("#sRooms:visible");
  assert.deepEqual(cfg.extra.lists.map(l=>l.length),[6,2,0,0]);
  await click("#sMusic");assert.equal(await page.locator("#sLists button").count(),6);
  await click("#sPeople button:nth-child(2)");assert.equal(await page.locator("#sLists button").count(),2);
  await click("#sManage");await page.locator("#sLinks .sEntry:visible button").first().click();await click("#sSave");
  await page.waitForSelector("#sRooms:visible");
  assert.equal(cfg.extra.lists[1].length,1);assert.deepEqual(cfg.extra.lists[0].slice(1),selected);
  assert.deepEqual(errors,[]);await page.close();console.log(width,"PASS");
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
