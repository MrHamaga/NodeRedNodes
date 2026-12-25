'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PW_MODULE||'playwright');
const {html}=require('../build.cjs').build({...require('../site.example.json'),knownHue:['b'.repeat(24),'c'.repeat(24)]});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PW_EXE});
 try{
  const page=await browser.newPage({viewport:{width:320,height:568}});
  const writes=[],errors=[],a='a'.repeat(24),b='b'.repeat(24),c='c'.repeat(24);
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push(e.stack));
  const lamp={key:a,kind:'light',name:'Ny lampe',room:'Rum',online:true,eligible:true,writable:true,on:true,
   dimmable:true,brightness:22,white:true,mirekMin:153,mirekMax:500,color:true,identify:true};
  const plug={key:b,kind:'plug',name:'Stik',room:'Rum',online:true,on:false,eligible:true,writable:true};
  const locked={...plug,key:c,name:'Router',eligible:false,writable:false};
  const devices=[plug,locked];
  const directory={rev:0,items:[]};
  let offline=false;
  await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url()),p=url.pathname;
   if(req.method()!=='GET'){
    const data=req.postDataJSON();writes.push(data);
    if(p.endsWith('/indeklima')){
     if(data.directory){
      assert.equal(data.rev,directory.rev);
      directory.rev++;directory.items=directory.items.filter(v=>v.id!==data.directory.id);
      if(!data.remove)directory.items.push(data.directory)
     }
     return r.fulfill({json:{directory,room:'Stue',room2:'Kontor'}})
    }
    return r.fulfill({json:{ok:true,accepted:[true]}})
   }
   if(p==='/familie')return r.fulfill({body:html,contentType:'text/html'});
   if(p.endsWith('/puls'))return r.fulfill({body:'ok'});
   if(p.endsWith('/vejr')&&url.searchParams.has('aqara')){
    const now=Date.now();
    return r.fulfill({json:{at:now,now,age:0,connected:true,room:'Stue',room2:'Kontor',directory,
     climate:{online:true,temperature:18},climate2:{online:true,temperature:24,humidity:43},
     limits2:[12,23,null,null],history:[[now-60000,12,30]],history2:[[now-60000,21,51]]}})
   }
   if(p.endsWith('/vejr'))return r.fulfill({status:503,body:''});
   if(p.endsWith('/lys')&&url.searchParams.get('devices')==='1')return r.fulfill({json:offline?{ok:false}:{ok:true,devices}});
   if(p.endsWith('/lys'))return r.fulfill({json:{ok:true,rooms:[{lit:1,total:1,online:1},{lit:0,total:1,online:1}]}});
   return r.fulfill({json:{days:{},events:[],items:{},groups:[{key:'test',state:'playing',stop:true,rooms:[{name:'Rum 2',volume:12,mute:false}]}]}})
  });
  const click=s=>page.locator(s).first().click(),cmd=k=>'[data-device-command="'+k+'"]',inspect=id=>'[data-detail="'+id+'"]';
  const refresh=()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  const back=()=>page.keyboard.press('Escape');
  const fit=async()=>assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#deviceDetail,#deviceControls,.deviceEditor,.deviceTools,.deviceSummary,.deviceEdit,.devicePanel,.deviceGraph')]
    .filter(e=>e.clientWidth&&e.clientWidth<e.scrollWidth-1).map(e=>[e.id,e.className,e.clientWidth,e.scrollWidth])),[]);
  await page.goto('http://127.0.0.1/familie');
  await click('#smartOpen');await click('#devicesOpen');
  await page.waitForSelector(inspect('hue:'+b));
  devices.push(lamp);
  await click('#deviceScan');
  await click('#deviceDiscovery button:has-text("Ny lampe")');
  await fit();
  assert(await page.isDisabled(cmd('white')));
  assert.deepEqual(writes,[]);
  await click(cmd('identify'));
  await page.waitForSelector('.deviceEditor[aria-busy=false]');
  assert.deepEqual(writes.pop(),{action:'identify',device:a});
  const edit=page.locator('#deviceControls .deviceEdit');
  await edit.locator('input').nth(0).fill('Vindue');
  await edit.locator('input').nth(1).fill('Værelse');
  await edit.getByRole('button',{name:'Gem',exact:true}).click();
  await page.waitForSelector('#deviceName:has-text("Vindue")');
  assert.equal(writes.pop().directory.id,'hue:'+a);
  await back();
  assert.equal(await page.locator('.deviceBadge').count(),0);
  await click(inspect('hue:'+a));
  await page.locator('#deviceControls input[type=range]').first().fill('38');
  await click(cmd('brightness'));
  await page.waitForSelector('.deviceEditor[aria-busy=false]');
  assert.deepEqual(writes.pop(),{action:'brightness',device:a,value:38});
  for(const [width,height] of [[320,568],[390,844],[800,480],[1024,600],[1920,1080]]){
   await page.setViewportSize({width,height});await fit();
   if(process.env.PREVIEW&&[390,1024].includes(width))await page.screenshot({path:'dist/detail-'+width+'.png'})
  }
  await back();
  await page.setViewportSize({width:320,height:568});
  await click(inspect('hue:'+c));assert.equal(await page.locator(cmd('power')).count(),0);
  await back();
  offline=true;await refresh();
  await page.waitForSelector('.deviceNotice:has-text("Ingen kontakt")');
  await click(inspect('hue:'+b));assert(await page.isDisabled(cmd('power')));
  offline=false;await refresh();await page.waitForSelector(cmd('power')+':enabled');await fit();
  await click(cmd('power'));await back();assert(await page.isVisible('#deviceDetail'));
  await click(cmd('power'));plug.name='Nyt stik';await refresh();
  await page.waitForSelector('.deviceConfirm',{state:'hidden'});
  assert.deepEqual(writes,[]);
  await click(cmd('timer'));await click(cmd('confirm'));
  await page.waitForSelector('.deviceEditor[aria-busy=false]');
  assert.deepEqual(writes.pop(),{action:'timer',device:b,value:30,confirm:true});
  await back();await click(inspect('climate2'));
  assert.match(await page.innerText('.deviceGraph'),/21.*24/);
  await click(cmd('limits'));await fit();
  assert.equal(await page.locator('.deviceBounds input').first().inputValue(),'12');
  await page.locator('.deviceBounds input').first().fill('14');
  await click(cmd('saveLimits'));await page.waitForSelector('text=Grænser gemt');
  assert.equal(writes.pop().sensor,2);
  await back();await click(inspect('sonos:Rum 2'));
  await click('[data-speaker=stop]');await back();assert(await page.isVisible('#deviceDetail'));await fit();
  await back();
  await click('#deviceDiscovery button:has-text("Tilføj enhed")');
  await page.locator('#deviceDiscovery input').first().fill('Loft');
  await click('#deviceDiscovery button:has-text("Tilføj manuelt")');
  await click('[data-detail^="manual:"]');
  assert.equal(await page.locator('#deviceControls [data-device-command]').count(),0);
  assert(writes.pop().directory.id.startsWith('manual:'));
  await click('#deviceControls button:has-text("Navn og rum")');
  await click('#deviceControls button:has-text("Fjern fra listen")');
  await click('#deviceControls button:has-text("Fjern enhed")');
  await page.waitForSelector('#deviceList');
  assert(writes.pop().remove);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('PASS detail controls, discovery, identification, shared names, manual devices, permissions, outages, confirmations, chart and thresholds')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
