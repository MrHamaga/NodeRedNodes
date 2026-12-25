'use strict';
const assert = require('node:assert/strict');
const {build} = require('../build.cjs');
const site = require('../site.example.json');

const {nodes, html, sonos} = build();
assert.deepEqual(build(), {nodes, html, sonos});
const index = new Map(nodes.map(n => [n.id, n]));
assert.equal(index.size, nodes.length);
assert.equal(nodes.filter(n => n.type === 'tab').length, 1);
assert.equal(nodes.filter(n => n.type === 'exec').length, 3);
for (const n of nodes) {
  if (n.type !== 'tab') assert.equal(index.get(n.z).type, 'tab');
  for (const id of [...(n.wires || []).flat(), ...(n.scope || [])]) assert(index.has(id), 'Missing connection ' + id);
  if (n.type === 'function') new Function('msg', 'node', 'flow', 'global', n.func);
  if (n.type === 'template') assert.equal(n.template, html);
  if (n.type === 'exec') new Function(n.command.slice(9,n.command.lastIndexOf("'")));
}
for (const src of Object.values(sonos)) new Function('msg','node','flow','global','context',src);
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]);
const all = JSON.stringify({nodes,sonos});
assert(!/__[A-Z0-9]+__|@@|BEGIN .*PRIVATE KEY|\/playlist\/[A-Za-z0-9]{22}/.test(all));
assert.deepEqual(nodes.filter(n => n.type === 'http in').map(n => n.method + ' ' + n.url).sort(), [
  'get /familie','get /familie/fotos','get /familie/kalender','get /familie/madplan',
  'get /familie/puls','get /familie/vejr','post /familie/fotos','post /familie/madplan'
]);
for (const override of [{dataDir:'/tmp/../other'}, {dataDir:"/tmp/';echo"}, {display:'not-an-ip'},
  {blueTitle:'<a>'}, {server:'invalid:1880'}, {rooms:Array(7).fill('room')}, {weather:{...site.weather,label:'<script>'}},
  {people:site.people.map(p => ({...p, id:'same'}))}]) assert.throws(() => build({...site, ...override}));

const state = new Map();
const flow = {get:k=>state.get(k), set:(k,v)=>state.set(k,v)};
const node = {status:()=>{}};
function run(name,msg) {
  return new Function('msg','node','flow',nodes.find(n=>n.name===name).func)(msg,node,flow);
}
const req = {headers:{host:site.server,'x-familie':'1','content-type':'application/json'},
  method:'POST',socket:{remoteAddress:'127.0.0.1'},query:{from:'2026-02-02'}};
run('Indlæs madplan',{payload:''});
const meal = {date:req.query.from,home:'1200',menu:'Suppe',cook:site.people[0].id,rev:0};
const write = () => run('Tjek dag og version',{req,_msgid:'test',payload:meal});
const pending = write()[1];
assert.equal(JSON.parse(pending.payload).rev,1);
assert.equal(run('Bekræft gemt',pending).statusCode,200);
assert.equal(write()[0].statusCode,409);
req.method='GET';
assert.equal(run('Tjek dag og version',{req})[0].payload.days[meal.date].menu,'Suppe');
const prior=run('Tjek dag og version',{req:{...req,query:{from:'2026-02-03'}}})[0].payload;
assert.deepEqual(prior.previous,['','','','','','',meal.cook]);
assert.deepEqual(prior.days,{});
const pulse=(ip,headers={},tv='1')=>run('Tjek forbindelse',{req:{
  query:{v:'dividers62',tv},socket:{remoteAddress:ip},headers
}}).payload;
const button={host:'127.0.0.1:1880','x-familie-button':'wheel'};
assert.equal(pulse('192.0.2.1',button),'ok');
assert.equal(pulse('127.0.0.1',{...button,origin:'http://example.invalid'}),'ok');
assert.equal(pulse('127.0.0.1',button),'queued');
assert.equal(pulse(site.display),'ok');
assert.equal(pulse('192.0.2.1',{},''),'ok');
assert.equal(pulse('192.0.2.1'),'wheel');
assert.equal(pulse('192.0.2.1'),'ok');
const hold={...button,'x-familie-button':'birdcam'};
assert.equal(pulse('192.0.2.1',hold),'ok');
assert.equal(pulse('127.0.0.1',{...hold,host:'example.invalid'}),'ok');
assert.equal(pulse('127.0.0.1',{...hold,origin:'https://example.invalid'}),'ok');
assert.equal(pulse('127.0.0.1',{...hold,'x-familie-button':'other'}),'ok');
assert.equal(pulse('192.0.2.1'),'ok');
assert.equal(pulse('127.0.0.1',button),'queued');
assert.equal(pulse('::ffff:127.0.0.1',hold),'queued');
assert.equal(pulse(site.display),'ok');
assert.equal(pulse('192.0.2.1',{},''),'ok');
assert.equal(pulse('192.0.2.1'),'birdcam');
assert.equal(pulse('192.0.2.1'),'ok');
flow.set('tvRequest',{action:'birdcam',until:Date.now()-1});
assert.equal(pulse('192.0.2.1'),'ok');
run('Kontrollér aftaler',{payload:JSON.stringify({version:1,mode:'time',from:meal.date,
  until:'2026-02-09',at:'2026-02-02T00:00:00Z',events:[[0,meal.date,'2026-02-03','Example']]})});
assert.equal(run('Familiens kalender',{req}).payload.events[0][3],'');
req.headers.origin='http://example.invalid';
assert.equal(run('Familiens kalender',{req}).statusCode,403);
assert.equal(run('Tjek dag og version',{req})[0].statusCode,403);
assert.equal(run('Tjek foto og lokal adgang',{req})[0].statusCode,403);
console.log('PASS wiring, routes, configuration, meal writes, calendar privacy and origin checks');
