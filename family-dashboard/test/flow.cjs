'use strict';
const assert = require('node:assert/strict');
const {build} = require('../build.cjs');
const site = require('../site.example.json');

const {nodes, html, sonos} = build();
assert.deepEqual(build(), {nodes, html, sonos});
const index = new Map(nodes.map(n => [n.id, n]));
assert.equal(index.size, nodes.length);
assert.equal(nodes.filter(n => n.type === 'tab').length, 1);
assert.equal(nodes.filter(n => n.type === 'exec').length, 4);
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
  'get /familie','get /familie/fotos','get /familie/kalender','get /familie/lys','get /familie/madplan',
  'get /familie/puls','get /familie/vejr','post /familie/aqara','post /familie/fotos','post /familie/indeklima','post /familie/lys','post /familie/madplan'
]);
for (const override of [{dataDir:'/tmp/../other'}, {dataDir:"/tmp/';echo"}, {display:'not-an-ip'},
  {blueTitle:'<a>'}, {motionRoom:'<a>'}, {server:'invalid:1880'}, {rooms:Array(7).fill('room')}, {weather:{...site.weather,label:'<script>'}},
  {people:site.people.map(p => ({...p, id:'same'}))}]) assert.throws(() => build({...site, ...override}));

const state = new Map();
const flow = {get:k=>state.get(k), set:(k,v)=>state.set(k,v)};
const node = {status:()=>{},send:outputs=>outputs[2]?run('tado° · 24 timer',outputs[2]):run('Indeklima · 24 timer',outputs[1])};
function run(name,msg) {
  return new Function('msg','node','flow',nodes.find(n=>n.name===name).func)(msg,node,flow);
}
const req = {headers:{host:site.server,'x-familie':'1','content-type':'application/json'},
  method:'POST',socket:{remoteAddress:'127.0.0.1'},query:{from:'2026-02-02'}};
const sendAqara=(ip,headers,payload)=>run('Seneste vejr',{req:{method:'POST',socket:{remoteAddress:ip},headers},payload});
const local={host:'127.0.0.1:1880','x-familie':'1'};
const aqara=(headers=req.headers,history='0')=>run('Seneste vejr',{req:{method:'GET',socket:{remoteAddress:site.display},headers,query:{aqara:'1',history}}});
assert.deepEqual(aqara().payload,{});
assert.equal(sendAqara(site.display,local,{}).statusCode,403);
assert.equal(sendAqara('127.0.0.1',{...local,origin:'http://example.invalid'},{}).statusCode,403);
assert.equal(sendAqara('127.0.0.1',local,{}).statusCode,400);
assert.equal(sendAqara('::ffff:127.0.0.1',local,{connected:true,climate:{online:true,temperature:0,humidity:101,extra:1},
  motion:{online:true,battery:0,occupied:false},smoke:{online:false,battery:77}}).statusCode,200);
assert.equal(aqara({...req.headers,origin:'https://example.invalid'}).statusCode,403);
assert.deepEqual(aqara().payload.climate,{online:true,temperature:0});
assert.deepEqual(aqara().payload.motion,{online:true,battery:0,occupied:false});
assert.deepEqual(aqara().payload.smoke,{online:false});
const ts=flow.get('aqara').at;
const restored=run('Indeklima · 24 timer',{payload:JSON.stringify([
 [ts-86401000,19,40],[ts-600000,20.5,50],[ts-500000,20,45,'extra'],[ts-400000,22,101],[ts+10000,23,55]
])});
assert.deepEqual(JSON.parse(restored.payload),[[ts-600000,20.5,50],[ts,0,null]]);
assert.equal(run('Indeklima · 24 timer',{sample:[ts,12,70]}),undefined);
assert(!('history' in aqara().payload));
assert.deepEqual(aqara(req.headers,'1').payload.history,JSON.parse(restored.payload));
flow.get('aqara').at-=36000;
assert.deepEqual(aqara().payload,{connected:false,room:'Spisestue'});
const room=msg=>run('Aqara · vælg rum',msg);
const change={room:'Køkken',previous:'Spisestue'};
room({payload:'{"room":"Spisestue"}'});
assert.equal(room({req:{...req,headers:{...req.headers,origin:'https://example.invalid'}},payload:change})[0].statusCode,403);
for(const value of ['','<b>','a'.repeat(25),'  Stue',42])
 assert.equal(room({req,payload:{...change,room:value}})[0].statusCode,400);
assert.equal(room({req,payload:{...change,target:22}})[0].statusCode,400);
const writeRoom=()=>room({req,payload:change});
const failed=writeRoom()[1];
assert.equal(writeRoom()[0].statusCode,503);
assert.equal(room({...failed,error:{}})[0].statusCode,500);
assert.equal(aqara().payload.room,'Spisestue');
const save=writeRoom()[1];
assert.equal(aqara().payload.room,'Spisestue');
assert.equal(room(save)[0].statusCode,200);
assert.equal(aqara().payload.room,'Køkken');
assert.equal(writeRoom()[0].statusCode,409);
room({payload:'{"room":"Bryggers"}'});
assert.equal(aqara().payload.room,'Bryggers');
assert.deepEqual(aqara(req.headers,'1').payload.history,JSON.parse(restored.payload));
const report={source:'tado',radiators:[{label:'0123',temperature:21.5,humidity:48,target:22,state:1,mode:1,unrelated:'ignored'},
 {label:'7654',temperature:null,humidity:101,state:9,mode:0}]};
assert.equal(sendAqara(site.display,local,report).statusCode,403);
assert.equal(sendAqara('127.0.0.1',local,{source:'tado',radiators:[{label:'<x>'}]}).statusCode,400);
assert.equal(sendAqara('127.0.0.1',local,report).statusCode,200);
assert(!aqara().payload.tado);
const heating=aqara(req.headers,'1').payload.tado;
assert(!('tadoHistory' in aqara().payload));
const oldTado=[heating.at-600000,[['0123',20,49]]];
const liveTado=[heating.at,[['0123',21.5,48],['7654',null,null]]];
const savedTado=run('tado° · 24 timer',{payload:JSON.stringify([
 oldTado,[heating.at-86500000,oldTado[1]],[heating.at-350000,[['0123',20,101]]],
 [heating.at-360000,[['0123',20,60,'extra']]],[heating.at+10000,oldTado[1]]
])});
assert.deepEqual(JSON.parse(savedTado.payload),[oldTado,liveTado]);
assert.equal(run('tado° · 24 timer',{sample:liveTado}),undefined);
assert.deepEqual(aqara(req.headers,'1').payload.tadoHistory,[oldTado,liveTado]);
assert.deepEqual(heating.radiators,[{label:'0123',temperature:21.5,humidity:48,target:22,heating:true,off:false},{label:'7654',off:true}]);
assert.equal(flow.get('aqara').at,ts-36000);
flow.get('tado').at-=91000;
assert.deepEqual(aqara(req.headers,'1').payload.tado,{unavailable:true});
assert.deepEqual(aqara(req.headers,'1').payload.tadoHistory,[oldTado,liveTado]);
{
// An existing three-column file remains readable when the second T1 arrives.
const pair={connected:true,climate:{online:true,temperature:21.5,humidity:50},
 climate2:{online:true,temperature:25.04,humidity:53.55,battery:100}};
sendAqara('127.0.0.1',local,pair);
const combined=aqara(req.headers,'1').payload;
assert.equal(combined.room2,'Fuglerum');
assert.deepEqual(combined.climate2,pair.climate2);
assert.deepEqual(combined.history2.map(a=>a.slice(1)),[[25.04,53.55]]);
assert.deepEqual(combined.history[0],[ts-600000,20.5,50]);
const disk=JSON.stringify(flow.get('climateHistory'));
run('Indeklima · 24 timer',{payload:disk});
assert.deepEqual(aqara(req.headers,'1').payload.history2,combined.history2);
const limits=[18,27,null,70],blank=[null,null,null,null];
const update={sensor:2,room:'Fuglerum',previous:'Fuglerum',limits,previousLimits:blank};
for(const bad of [{sensor:3},{limits:[1,1,null,null]},{limits:[1,2,3,101]},{limits:['20',30,null,null]},
 {limits:[1,2,3]},{room:'Bryggers'}])assert.equal(room({req,payload:{...update,...bad}})[0].statusCode,400);
const pending=room({req,payload:update})[1];
assert.equal(aqara().payload.limits2,undefined);
const savedSettings=pending.payload;
assert.equal(room(pending)[0].statusCode,200);
assert.equal(room({req,payload:update})[0].statusCode,409);
room({payload:savedSettings});
assert.deepEqual(aqara().payload.limits2,limits);
assert.equal(aqara().payload.room,'Bryggers');
const moveSecond=room({req,payload:{...update,room:'Køkken',previousLimits:limits,limits:blank}})[1];
assert.equal(room(moveSecond)[0].statusCode,200);
assert.equal(aqara().payload.room2,'Køkken');
assert.equal(aqara().payload.limits2,undefined);
assert.equal(aqara().payload.room,'Bryggers');
sendAqara('127.0.0.1',local,{...pair,climate2:{online:false,temperature:25}});
assert.deepEqual(aqara().payload.climate2,{online:false});
assert.deepEqual(aqara().payload.climate,pair.climate);
}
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
  query:{v:'overview82',tv},socket:{remoteAddress:ip},headers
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
