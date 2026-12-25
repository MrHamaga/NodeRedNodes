'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const pw=require(process.env.PW_MODULE||'playwright');
const site=require('../../site.example.json');
const expected=process.env.TV_PROFILE_NAMES?.split(',')||site.people.slice(0,2).map(p=>p.name);
let {html,nodes}=require('../../build.cjs').build(site);
let policy=nodes.find(n=>n.headers?.['Content-Security-Policy']).headers['Content-Security-Policy'];
const remote=fs.readFileSync(process.env.TV_REMOTE_JS||require.resolve('../app/assets/remote.js'),'utf8');
const source={GeneratedAt:'2026-12-21',PersonalUpcomingMatches:[{Dato:'2099-01-03',HomeTeam:'Hjemme',AwayTeam:'Ude',CalendarLinks:'private'}],
 LatestMatches:[{Dato:'2026-12-20',Hjemme:'Hvidovre',Ude:'AB',Result:{Display:'3–1'},DistanceKm:9.75}],
 Standings:{competitions:['Pulje A','Pulje B'].map(name=>({name,teams:Array.from({length:12},(_,i)=>({position:i+1,name:'Hold '+(i+1),played:3,goalDifference:2,points:5}))}))}};
const project=require('../football.cjs');
assert(!JSON.stringify(project(source)).includes('private'));
const real=process.env.TV_FOOTBALL_SOURCE;
const data=project(real?JSON.parse(fs.readFileSync(real,'utf8')):source);
const route=require('../football-route.cjs')('unused','example.invalid','192.0.2.3');
for(const extra of [{tls:false},{method:'POST'},{headers:{host:'example.invalid'}},{socket:{remoteAddress:'192.0.2.4'}},
 {headers:{host:'example.invalid','x-familie':'1',origin:'https://other.invalid'}}]){
 let status;
 route({method:'GET',headers:{host:'example.invalid','x-familie':'1'},socket:{remoteAddress:'192.0.2.3'},...extra},
  {writeHead(n){status=n},end(){}},extra.tls!==false);
 assert.equal(status,403)
}
(async()=>{
 let origin='https://127.0.0.1:8444';
 // Optional trusted deployment. Read the HTML once, intercept all browser traffic below.
 if(process.env.TV_TEST_ORIGIN){
  origin=process.env.TV_TEST_ORIGIN;
  const ca=new (require('node:crypto').X509Certificate)(fs.readFileSync(process.env.TV_CA)).toString();
  html=await new Promise((resolve,reject)=>{
   const req=require('node:https').get(origin+'/familie',{ca},res=>{
    if(res.statusCode!==200)return reject(Error('Dashboard HTTP '+res.statusCode));
    policy=res.headers['content-security-policy'];
    let body='';res.setEncoding('utf8');res.on('data',s=>body+=s);res.on('end',()=>resolve(body))
   });
   req.on('error',reject);req.setTimeout(8000,()=>req.destroy(Error('timeout')))
  });
  assert(html.includes('function tvProfiles(remote)')&&policy);
 }
 const browser=await pw.chromium.launch({executablePath:process.env.PW_EXE});
 try{
  for(const width of [960,1280,1920]){
   const page=await browser.newPage({viewport:{width,height:width*9/16},timezoneId:'Europe/Copenhagen'});
   page.setDefaultTimeout(4500);
   const errors=[];let calls=0,fail=false,posts=0;
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/*',r=>{
    const p=new URL(r.request().url()).pathname;
    if(r.request().method()==='POST')posts++;
    if(p==='/familie')return r.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':policy},body:html});
    if(p.endsWith('puls'))return r.fulfill({body:'ok'});
    if(p.endsWith('fodbold')){calls++;return r.fulfill(fail?{status:503,body:''}:{json:data})}
    if(p.endsWith('player.js'))return r.fulfill({contentType:'application/javascript',body:
     'window.Hls=class{static isSupported(){return true} static Events={}; on(){} loadSource(){} attachMedia(v){v.onplaying()} destroy(){}}'});
    if(p.endsWith('vejr'))return r.fulfill({status:404,body:''});
    return r.fulfill({json:{days:{},events:[],items:[],groups:[]}})
   });
   const start=async()=>{
    await page.goto(origin+'/familie');
    await page.evaluate(()=>{
     window.Worker=class{constructor(){window.detector=this}terminate(){}};
     Object.defineProperties(document.querySelector('#birdPanel video'),{videoWidth:{value:1920},videoHeight:{value:1080}})
    });
    assert.equal(await page.evaluate(remote),true)
   };
   const key=async(...keys)=>{for(const k of keys)await page.evaluate(k=>familieTv.key(k),k)};
   const visible=s=>page.locator(s).isVisible();
   const shot=async n=>{if(width===960&&process.env.TV_PREVIEW)await page.screenshot({path:'dist/'+n+'.png'})};
   await start();
   assert.equal(calls,0);
   assert(await visible('#home'));
   await key('OK','Right');assert(await visible('#tvProfiles'));
   if(!process.env.TV_TEST_ORIGIN||process.env.TV_PROFILE_NAMES)
    assert.deepEqual(await page.locator('#tvProfiles strong').allTextContents(),['Familie',...expected]);
   await shot('profiles');
   await key('Back');assert(!await visible('#tvProfiles'));
   await key('OK','Right','OK');
   await page.waitForSelector('.tvMatches');await shot('football');
   assert((await page.locator('.tvStandings').innerText()).includes(data.leagues[0].name));
   assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#tvFootball section')].filter(e=>e.scrollHeight>e.clientHeight+1).map(e=>[e.className,e.scrollHeight,e.clientHeight])),[]);
   await key('Right','Down');
   assert((await page.locator('.tvStandings').innerText()).includes(data.leagues[1].teams[7].team));
   await start();await page.waitForSelector('.tvMatches');
   await key('OK','Back');assert(await visible('#tvFootball'));
   await key('OK','Right','OK');
   await page.waitForFunction(()=>window.detector);
   await page.evaluate(()=>window.detector.onmessage({data:{birds:[{x:.5,y:.5,w:.1,h:.12}]}}));
   assert(await page.locator('#birdFollow').isHidden());
   assert.equal(await page.locator('#birdScale button:nth-child(2)').textContent(),'1×');
   assert(await page.locator('#birdPanel video').evaluate(e=>e.muted));
   await start();assert(await visible('#birdPanel'));
   await key('Back','OK','Right','OK');assert(!await visible('#birdPanel'));assert(!await visible('#tvProfiles'));
   await start();assert(!await visible('#tvFootball'));assert(!await visible('#birdPanel'));
   fail=true;
   await key('OK','Right','OK');await page.getByText(/Prøv igen/).filter({visible:true}).first().waitFor();
   await key('Back');assert(!await visible('#tvFootball'));
   const total=calls;
   await page.reload();await page.evaluate(()=>enablePhotoFrame());
   assert.equal(await page.locator('#tvProfiles').count(),0);
   assert.equal(calls,total);assert.equal(posts,0);
   assert.deepEqual(errors,[]);
   console.log('PASS profile selection, return, storage, football, muted wide start and non-TV isolation at',width);
   await page.close()
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
