'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {nodes}=require('../build.cjs').build();
const cmd=nodes.find(n=>n.id.endsWith('0063')).command;
const now=Date.now;
let time=Date.UTC(2026,1,16,13,20);
const clock={now:()=>time};
const files=new Map();
const mem={
 readFileSync:p=>{if(files.has(p))return files.get(p);throw Object.assign(Error(),{code:'ENOENT'})},
 writeFileSync:(p,s)=>files.set(p,s),renameSync:(p,q)=>{files.set(q,files.get(p));files.delete(p)},
 openSync:p=>{assert(!files.has(p));files.set(p,true);return 1},closeSync:()=>{},unlinkSync:p=>files.delete(p)
};
const {tickDevices,manageTimer,readDeviceTimers,inventory,nextDaily}=new Function('require','process','module','Date',
 cmd.slice(9,cmd.lastIndexOf("'"))+';return {tickDevices,manageTimer,readDeviceTimers,inventory,nextDaily}')(
  key=>key==='node:fs'?mem:require(key),{argv:[],pid:99},{},clock);
const send=[],cfg={rooms:[],allowedPlugs:[]},resources=[];
for(let i=0;i<7;i++){
 const id='id'+i,plug=i<6;
 if(i<5)cfg.allowedPlugs.push(id);
 resources.push({type:'device',id,metadata:{name:'Device '+i,archetype:plug?'plug':'bulb'}},
  {type:'light',id:'light'+i,owner:{rid:id},on:{on:true},dimming:plug?null:{brightness:75}},
  {type:'zigbee_connectivity',owner:{rid:id},status:'connected'})
}
const request=async(p,b)=>{if(!p)return resources;send.push([p,b.on.on])};
const keys=inventory(resources,cfg).map(d=>d.key);
const schedule=(i,action,value,confirm=true)=>manageTimer('demo',request,cfg,keys[i],action,value,confirm);
const tick=()=>tickDevices('demo',request,cfg);
(async()=>{
 assert((await schedule(5,'timer',1)).denied);
 assert((await schedule(0,'timer',1,false)).denied);
 assert((await schedule(6,'dailyOn',650,false)).denied);
 for(let i=0;i<5;i++)assert((await schedule(i,'dailyOff',861)).ok);
 assert((await schedule(6,'timer',1,false)).ok);
 assert((await schedule(0,'dailyOn',861)).denied);
 await tick();assert.equal(send.length,0);
 time+=60000;await tick();await tick();
 assert.equal(send.length,6);
 assert(send.every(([,on])=>!on));
 assert.equal(new Set(send.map(([id])=>id)).size,6);
 cfg.allowedPlugs.shift();await tick();
 assert(!readDeviceTimers('demo')[keys[0]]);
 cfg.allowedPlugs.shift();
 assert((await schedule(1,'dailyOff',-1)).ok);
 assert((await schedule(6,'timer',1,false)).ok);
 time+=180000;await tick();
 assert.equal(send.length,6);
 assert(readDeviceTimers('demo')[keys[6]].failed);
 assert.equal(nextDaily(150,Date.UTC(2026,2,28,13)),Date.UTC(2026,2,30,0,30));
 const state=new Map(),flow={get:k=>state.get(k),set:(k,v)=>state.set(k,v)};
 const run=(id,msg)=>new Function('msg','node','flow',nodes.find(n=>n.id.endsWith(id)).func)(msg,{send:()=>{}},flow);
 const req={method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:1880','x-familie':'1','content-type':'application/json'}};
 const entry={id:'hue:'+keys[0],name:'Skrivebord',room:'Stue'};
 run('0073',{payload:JSON.stringify({room:'Bryggers',limits:[0,23,20,90]})});
 const post=(directory,rev=0)=>run('0073',{req,payload:{directory,rev}});
 for(const item of [{...entry,name:'<x>'},{...entry,id:'__proto__'},{...entry,eligible:true}])assert.equal(post(item)[0].statusCode,400);
 const saved=post(entry)[1],persisted=saved.payload;
 assert.equal(run('0073',saved)[0].statusCode,200);
 assert.equal(post(entry)[0].statusCode,409);
 run('0073',{payload:persisted});
 assert.deepEqual(state.get('sensorSettings').directory.items,[entry]);
 assert.deepEqual(state.get('sensorSettings').limits,[0,23,20,90]);
 const weather=nodes.find(n=>n.name==='Seneste vejr');
 const message={req,payload:{connected:true,extra:[{key:keys[1],name:'Temp T1',kind:'climate',private:'none',online:true,temperature:23}]}};
 new Function('msg','node','flow',weather.func)(message,{send:()=>{}},flow);
 assert.deepEqual(state.get('aqara').extra,[{key:keys[1],name:'Temp T1',kind:'climate',online:true,temperature:23}]);
 console.log('PASS simultaneous timers, revocation, offline cancellation, stale jobs, DST, shared directory validation and new Aqara devices')
})().catch(err=>{console.error(err);process.exitCode=1});
