'use strict';
// Optional real runtime check. Only the example site is used.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const assert = require('node:assert/strict');
const {setTimeout: wait} = require('node:timers/promises');
const RED = require(require.resolve('node-red',{paths:[path.resolve(__dirname,'../dist/runtime')]}));
const {build} = require('../build.cjs');
const site = require('../site.example.json');
const root = fs.mkdtempSync(path.resolve(__dirname, '../dist/import-'));
const write = (name, value) => fs.writeFileSync(path.join(root, name), value);
const server = http.createServer((req,res) => {
  if (req.url !== '/forecast') return RED.httpNode(req,res);
  const time = Math.floor(Date.now()/1000);
  const hourly = {time:Array.from({length:24}, (_,i) => time + i*3600)};
  for (const key of ['temperature_2m','weather_code','wind_speed_10m','precipitation_probability','precipitation','is_day']) {
    hourly[key] = Array(24).fill(1);
  }
  res.setHeader('content-type','application/json');
  res.end(JSON.stringify({current:{time,temperature_2m:9}, hourly}));
});

async function main() {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const host = '127.0.0.1:' + server.address().port;
  const {nodes,html} = build({...site,sensorRooms:['Bryggers','Køkken','Bad (K)'],server:host,display:'127.0.0.1'});
  const data = root.replaceAll('\\','/');
  for (const n of nodes) {
    if(n.type==='inject'&&['weekly-clock','market-clock'].includes(n.topic)){n.once=false;n.repeat=''}
    if (n.type === 'http request') n.url = 'http://' + host + '/forecast';
    if(n.type==='exec'&&n.id.endsWith('0057')){n.command='node --version';continue}
    if(n.type==='exec'&&n.id.endsWith('0063')){
      write('hue.cjs',n.command.slice(9,n.command.lastIndexOf("'")).replaceAll('process.argv[1]','process.argv[2]').replace('process.argv.slice(2)','process.argv.slice(3)'));
      n.command='node "' + data + '/hue.cjs" family-hue "' + data + '"';
      continue
    }
    if (n.type === 'exec' && n.addpay) {
      const fixture=JSON.stringify({'@type':'Recipe',name:'Æblesuppe',recipeIngredient:['2 æbler'],recipeInstructions:'Kog.'});
      const mock='https.get=(url,options,callback)=>{const s=require("stream").Readable.from(['+JSON.stringify('<script type="application/ld+json">'+fixture+'</script>')+']);s.statusCode=200;callback(s);return s};';
      write('importer.cjs',n.command.slice(9,n.command.lastIndexOf("'")).replace('if(process.argv[1]',mock+'if(process.argv[1]').replace('process.argv[1]','process.argv[2]').replace('process.argv[2],"base64"','process.argv[3],"base64"'));
      n.command = 'node "' + data + '/importer.cjs" family-import';
    } else if (n.type === 'exec') {
      write('photos.cjs', n.command.slice(9,-1).replace(site.dataDir,data));
      n.command = 'node "' + data + '/photos.cjs"';
    }
    for (const key of ['filename','func']) if (n[key]) n[key] = n[key].replaceAll(site.dataDir,data);
  }
  const date = '2026-02-02';
  write('familie-kalender-v1.json', JSON.stringify({version:1,mode:'titles',at:new Date().toISOString(),
    events:[[0,date,'2026-02-03','Example']],from:date,until:'2035-01-08'}));
  write('familie-madplan-v1.jsonl','');
  write('familie-opskrifter-v1.jsonl','');
  write('familie-uge-v1.jsonl','');
  const climate=[[Date.now()-600000,21.5,48.2]];
  write('familie-indeklima-v1.json',JSON.stringify(climate));
  const radiatorHistory=[[Date.now()-400000,[['1234',20.5,50]]]];
  write('familie-tado-historik-v1.json',JSON.stringify(radiatorHistory));
  write('familie-aqara-rum-v1.json',JSON.stringify({room:'Bryggers'}));
  write('flows.json', JSON.stringify(nodes));
  RED.init(server,{userDir:root,flowFile:'flows.json',httpAdminRoot:false,disableEditor:true,
    functionExternalModules:false,logging:{console:{level:'warn'}},diagnostics:{enabled:false}});
  await RED.start();
  try {
    async function request(route,body) {
      return fetch('http://' + host + '/familie' + route, {
        method:body?'POST':'GET',body:body && JSON.stringify(body),signal:AbortSignal.timeout(3000),
        headers:{'X-Familie':'1','Content-Type':'application/json'}
      });
    }
    for (let i=0;i<35;i++) {
      if ((await request('/vejr')).ok) break;
      await wait(300);
    }
    assert.equal((await (await request('')).text()).trim(),html.trim());
    assert.equal(await (await request('/puls?v=mix4')).text(),'reload');
    assert.equal(await (await request('/puls?v=foto5')).text(),'reload');
    assert.equal(await (await request('/puls?v=play6')).text(),'reload');
    assert.equal(await (await request('/puls?v=art7')).text(),'reload');
    assert.equal(await (await request('/puls?v=theme8')).text(),'reload');
    assert.equal(await (await request('/puls?v=blue9')).text(),'reload');
    assert.equal(await (await request('/puls?v=gray10')).text(),'reload');
    assert.equal(await (await request('/puls?v=hub11')).text(),'reload');
    assert.equal(await (await request('/puls?v=gray12')).text(),'reload');
    assert.equal(await (await request('/puls?v=jul13')).text(),'reload');
    assert.equal(await (await request('/puls?v=season14')).text(),'reload');
    assert.equal(await (await request('/puls?v=motion15')).text(),'reload');
    assert.equal(await (await request('/puls?v=days16')).text(),'reload');
    assert.equal(await (await request('/puls?v=chef18')).text(),'reload');
    assert.equal(await (await request('/puls?v=frame19')).text(),'reload');
    assert.equal(await (await request('/puls?v=slides20')).text(),'reload');
    assert.equal(await (await request('/puls?v=tvframe21')).text(),'reload');
    assert.equal(await (await request('/puls?v=lyrics22')).text(),'reload');
    assert.equal(await (await request('/puls?v=wheel23')).text(),'reload');
    assert.equal(await (await request('/puls?v=volume24')).text(),'reload');
    assert.equal(await (await request('/puls?v=volume24b')).text(),'reload');
    assert.equal(await (await request('/puls?v=recipes25')).text(),'reload');
    assert.equal((await request('/lys')).status,503);
    assert.equal((await request('/lys',{room:'all',action:'on'})).status,400);
    assert.equal(await (await request('/puls?v=controls33')).text(),'reload');
    assert.equal(await (await request('/puls?v=lights34')).text(),'reload');
    assert.equal(await (await request('/puls?v=meals35')).text(),'reload');
    assert.deepEqual(await (await request('/vejr?aqara=1')).json(),{room:'Bryggers'});
    const saveRoom=await request('/indeklima',{previous:'Bryggers',room:'Køkken'});
    assert.equal(saveRoom.status,200);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'familie-aqara-rum-v1.json'))),{room:'Køkken'});
    assert.equal((await (await request('/vejr?aqara=1')).json()).room,'Køkken');
    assert.equal((await request('/indeklima',{previous:'Køkken',room:'Not configured'})).status,400);
    assert.equal((await request('/indeklima',{previous:'Køkken',room:'Bad (K)'})).status,200);
    assert.equal((await (await request('/vejr?aqara=1')).json()).room,'Bad (K)');
    const snapshot=await (await request('/vejr?aqara=1&history=1')).json();
    assert.deepEqual(snapshot.history,climate);
    assert.deepEqual(snapshot.tadoHistory,radiatorHistory);
    assert.equal((await request('/aqara',{connected:true})).status,403);
    assert.equal((await request('/lys',{room:'living',action:'redYellow'})).status,400);
    assert.equal((await request('/lys',{room:'both',action:'redYellow'})).status,503);
    assert.equal(await (await request('/puls?v=colours36')).text(),'reload');
    assert.equal(await (await request('/puls?v=aqara37')).text(),'reload');
    assert.equal(await (await request('/puls?v=both38')).text(),'reload');
    assert.equal(await (await request('/puls?v=aqara39')).text(),'reload');
    assert.equal(await (await request('/puls?v=palette40')).text(),'reload');
    assert.equal(await (await request('/puls?v=humidity41')).text(),'reload');
    assert.equal(await (await request('/puls?v=climate42')).text(),'reload');
    assert.equal(await (await request('/puls?v=tado43')).text(),'reload');
    assert.equal(await (await request('/puls?v=bird44')).text(),'reload');
    assert.equal(await (await request('/puls?v=rooms45')).text(),'reload');
    assert.equal(await (await request('/puls?v=bird46')).text(),'reload');
    assert.equal(await (await request('/puls?v=climate47')).text(),'reload');
    assert.equal(await (await request('/puls?v=bird48')).text(),'reload');
    assert.equal(await (await request('/puls?v=compare49')).text(),'reload');
    assert.equal(await (await request('/puls?v=ranges50')).text(),'reload');
    assert.equal(await (await request('/puls?v=sound51')).text(),'reload');
    assert.equal(await (await request('/puls?v=sund52')).text(),'reload');
    assert.equal(await (await request('/puls?v=hjem53')).text(),'reload');
    assert.equal(await (await request('/puls?v=hold54')).text(),'reload');
    assert.equal(await (await request('/puls?v=skins55')).text(),'reload');
    assert.equal(await (await request('/puls?v=amp56')).text(),'reload');
    assert.equal(await (await request('/puls?v=garden77')).text(),'reload');
    assert.equal(await (await request('/puls?v=devices78')).text(),'reload');
    const heartbeat=await request('/puls?v=overview82');
    assert.equal(await heartbeat.text(),'ok');
    assert.equal(heartbeat.headers.get('x-familie-display'),'hub');
    assert.equal((await (await request('/vejr')).json()).current.temperature_2m,9);
    assert.deepEqual((await (await request('/fotos')).json()).items,{});
    assert.equal((await (await request('/kalender')).json()).events[0][3],'Example');
    const id = site.people[0].id;
    const bytes = Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(120),Buffer.from([255,217])]);
    const photo = await (await request('/fotos',{action:'add',id,rev:0,jpeg:bytes.toString('base64')})).json();
    assert.equal(photo.items[id].size,bytes.length);
    assert.deepEqual(Buffer.from(await (await request('/fotos?id='+id)).arrayBuffer()),bytes);
    const removed = await request('/fotos',{action:'remove',id,rev:photo.items[id].v});
    assert.deepEqual((await removed.json()).items,{});
    assert.equal((await request('/fotos?id='+id)).status,404);
    const meal = {date,home:'1200',cook:site.people[0].id,menu:'Suppe',rev:0};
    assert.equal((await request('/madplan',meal)).status,200);
    assert.equal((await request('/madplan',meal)).status,409);
    assert.equal((await (await request('/madplan?from='+date)).json()).days[date].rev,1);
    const book=async()=> (await request('/madplan?book=1&from='+date)).json();
    const imported=await request('/madplan',{action:'importRecipe',link:'https://www.arla.dk/opskrifter/test/'});
    assert.equal(imported.status,200);
    assert.equal((await imported.json()).recipe.name,'Æblesuppe');
    const starters=(await book()).recipes;
    assert.equal(starters.length,15);
    const recipe={...starters[0],id:0,name:'Æblegrød',action:'recipe'};
    const added=await (await request('/madplan',recipe)).json();
    assert.equal(added.recipe.name,recipe.name);
    assert.equal((await book()).recipes.length,16);
    const poll=await (await request('/madplan',{date:'2026-02-03',action:'poll',rev:0,ids:[1,added.recipe.id]})).json();
    assert.equal(poll.day.poll.options[1].name,recipe.name);
    const vote=await (await request('/madplan',{date:'2026-02-03',action:'vote',pollId:poll.day.poll.id,person:0,choice:1})).json();
    assert.deepEqual(vote.day.poll.votes,[1,-1,-1,-1]);
    assert.equal(JSON.parse(fs.readFileSync(path.join(root,'familie-opskrifter-v1.jsonl'),'utf8')).name,recipe.name);
    const from='2035-01-01';
    const week=async()=> (await request('/madplan?weekly=1&from='+from)).json();
    const change=(op,data)=>request('/madplan',{action:'week',from,op,...data});
    const activity={name:'Motion',start:'',end:'',day:0,skip:true};
    assert.equal((await change('routine',{person:0,rev:0,items:[activity]})).status,200);
    const edits=[0,1].map(day=>({day,person:0,before:'0',value:'1'}));
    assert.equal((await change('answers',{edits})).status,200);
    assert.equal((await change('generate',{revs:(await week()).rows.map(r=>r.rev)})).status,200);
    const model=await week();
    assert.equal(model.rows[0].chef,'');assert.equal(model.rows[1].chef,id);
    assert.equal(model.rows.filter(r=>r.proposal).length,7);
    assert.equal((await change('check',{id:model.items[0].id,done:true})).status,200);
    assert((await week()).items[0].done);
    for(const file of ['familie-madplan-v1.jsonl','familie-uge-v1.jsonl']){
      const entries=fs.readFileSync(path.join(root,file),'utf8').trim().split('\n').map(line=>JSON.parse(line));
      assert.equal(entries.length,file.includes('madplan')?12:2);
    }
    const pantryRev=(await week()).shopping.pantryRev;
    const staple={rev:pantryRev,id:0,name:'Køkkenrulle',quantity:1,unit:'pakke',price:2250,section:'',repeat:true};
    assert.equal((await change('staple',staple)).status,200);
    assert.equal((await change('staple',staple)).status,409);
    const shopping=await week();
    assert.equal(shopping.items.find(x=>x.staple).section,'Husholdning');
    assert.equal(shopping.shopping.budget.total,2250);
    assert.equal((await change('budget',{rev:shopping.shopping.rev,limit:99000})).status,200);
    assert.equal((await week()).shopping.budget.limit,99000);
    const attendance=async()=> (await request('/madplan?attendance=1')).json();
    const before=await attendance();
    assert.deepEqual(before.names,site.people.map(x=>x.name));
    const home=before.home==='1212'?'2121':'1212';
    const confirmation={action:'attendance',date:before.date,before:before.home,rev:before.rev,home};
    const reply=await request('/madplan',confirmation);
    assert.equal(reply.status,200);
    assert.equal((await reply.json()).day.home,home);
    assert.equal((await request('/madplan',confirmation)).status,409);
    assert.equal((await attendance()).home,home);
    const last=fs.readFileSync(path.join(root,'familie-madplan-v1.jsonl'),'utf8').trim().split('\n').pop();
    assert.equal(JSON.parse(last).home,home);
    const planning=async()=> (await (await request('/madplan?attendance=1&planning=1')).json()).next;
    const nextWeek=await planning();
    const weeklyEdits=nextWeek.days.flatMap((day,d)=>day.out?[]:[0,1,2,3].filter(i=>day.home[i]==='0')
      .map(person=>({person,day:d,before:'0',value:'2'})));
    assert(weeklyEdits.length>0);
    const patch={action:'weeklyAttendance',from:nextWeek.from,edits:weeklyEdits};
    assert.deepEqual(await (await request('/madplan',patch)).json(),{saved:true});
    const updated=await planning();
    assert(weeklyEdits.every(e=>updated.days[e.day].home[e.person]==='2'));
    assert.equal((await request('/madplan',patch)).status,409);
    console.log('PASS imported example, daily and weekly dinner confirmation and stale replay');
  } finally { await RED.stop(); }
}
main().then(()=>{server.close();process.exit(0)}, e=>{console.error(e);server.close();process.exit(1)});
