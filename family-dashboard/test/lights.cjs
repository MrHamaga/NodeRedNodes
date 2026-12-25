'use strict';
const assert=require('node:assert/strict');
const {commands,status,slot}=require('../functions/hue.cjs');
const {build}=require('../build.cjs');
const {server}=require('../site.example.json');
const {nodes}=build();
const router=nodes.find(n=>n.name==='Tjek lysvalg').func;
assert(!router.includes('?.'),'The Pi runs the routing function on legacy Node-RED');
const route=new Function('msg',router);
const result=new Function('msg',nodes.find(n=>n.name==='Læs Hue-svar').func);
assert.equal(result({payload:Buffer.from('{"ok":true}')}).statusCode,200);
assert.equal(result({payload:'invalid'}).statusCode,503);
const req={method:'POST',socket:{remoteAddress:'::ffff:127.0.0.1'},headers:{host:server,'x-familie':'1','content-type':'application/json'}};
const payload={room:'both',action:'scene1'};
assert.equal(route({req,payload})[1].payload,'both scene1');
assert.equal(route({req:{...req,method:'GET'},payload})[1].payload,'status');
for(const p of [{room:'all'}, {action:'scene5'}, {action:['off']}, {action:'off; echo'}, {room:'dining\n'}]){
 assert.equal(route({req,payload:{...payload,...p}})[0].statusCode,400);
}
for(const override of [{origin:'https://example.org'},{host:'example.org'},{'x-familie':''}]){
 assert.equal(route({req:{...req,headers:{...req.headers,...override}},payload})[0].statusCode,403);
}
const config={dimmer:'switch',rooms:['a','b'].map(id=>({id,group:id+'1',scenes:[0,1,2,3,4].map(i=>id+'scene'+i)}))};
for(const [hour,index] of [[0,4],[6,4],[7,0],[10,1],[17,2],[20,3],[23,4]]){
 const date=new Date(Date.UTC(2026,0,1,hour-1));
 assert.equal(slot(date),index);
 assert.equal(slot(new Date(Date.UTC(2026,6,1,hour-2))),index);
 assert.deepEqual(commands(config,'both','on',date),['a','b'].map(id=>['/scene/'+id+'scene'+index,{recall:{action:'active'}}]));
 assert.deepEqual(commands(config,'dining','scene'+index,date),[['/scene/ascene'+index,{recall:{action:'active'}}]]);
}
assert.deepEqual(commands(config,'living','off'),[['/grouped_light/b1',{on:{on:false}}]]);
for(const action of ['up','down'])assert.deepEqual(commands(config,'dining',action),[['/grouped_light/a1',{dimming_delta:{action,brightness_delta:10}}]]);
const resources=config.rooms.flatMap(({id,group})=>[
 {type:'room',id,services:[{rtype:'grouped_light',rid:group}],children:[{rid:id},{rid:id+'offline'}]},
 {type:'light',owner:{rid:id},on:{on:id==='a'},dimming:{brightness:40}},
 {type:'light',owner:{rid:id+'offline'},on:{on:true},dimming:{brightness:90}},
 {type:'zigbee_connectivity',owner:{rid:id},status:'connected'}
]);
for(const light of resources.filter(x=>x.type==='light'))resources.push({type:'device',id:light.owner.rid});
assert.deepEqual(status(resources,config,new Date('2026-06-01T10:00Z')),{ok:true,connected:false,slot:1,rooms:[
 {total:2,online:1,lit:1,level:40},{total:2,online:1,lit:0,level:0}
]});
console.log('PASS Hue room limits, schedule, command shapes and reachable light status');
const {dining,applyColour}=require('../functions/hue.cjs');
const names=['danmark','redYellow','blueWhite','greenWhite','purple','warm','sunset'];
for(const name of names){
 const msg=room=>route({req,payload:{room,action:name}});
 assert.equal(msg('dining')[1].payload,'dining '+name);
 assert.equal(msg('both')[1].payload,'both '+name);
 assert.equal(msg('living')[0].statusCode,400);
}
const diningRoom=config.rooms[0];
diningRoom.accent='secondary';diningRoom.sunset='evening';
const room=resources[0];
for(const [id,features] of [['primary',{color:{}}],['secondary',{color:{},color_temperature:{}}],['white',{color_temperature:{}}]]){
 room.children.push({rid:id});
 resources.push({type:'device',id},{type:'light',id,owner:{rid:id},on:{on:true},dimming:{brightness:75},...features},
  {type:'zigbee_connectivity',owner:{rid:id},status:'connected'});
}
resources[1].id='ceiling';
resources.push(...['ascene3','evening'].map(id=>({type:'scene',id,group:{rid:'a'},actions:[{target:{rtype:'light',rid:'ceiling'}}],status:{active:'inactive'}})));
const palette=dining(resources,config);
for(const name of names.slice(0,5)){
 const plan=palette.plan(name);
 assert.deepEqual(plan.map(([p])=>p),['/light/ceiling','/light/primary','/light/secondary','/light/white']);
 for(const [path,action] of plan){
  const light=resources.find(l=>l.type==='light'&&path==='/light/'+l.id);
  if(action.color)light.color.xy=action.color.xy;
  if(action.color_temperature)light.color_temperature.mirek=action.color_temperature.mirek;
 }
 assert.equal(palette.active(),name);
}
assert.equal(palette.plan('warm')[0][0],'/scene/ascene3');
assert.equal(palette.plan('sunset')[0][0],'/scene/evening');
const yellow=palette.plan('redYellow');
assert.deepEqual(yellow[1][1].color.xy,{x:0.6412,y:0.3469});
assert.deepEqual(yellow[2][1].color.xy,{x:0.49,y:0.49});
assert(!yellow[0][1].color&&!yellow[3][1].color);
assert.throws(()=>palette.plan('unknown'));
resources.at(-1).group.rid='b';
assert.throws(()=>palette.plan('sunset'));
(async()=>{
 const request=async path=>{
  if(!path)return resources;
  if(path==='/light/primary')throw Error('offline');
 };
 await assert.rejects(applyColour(request,config,'living','danmark'));
 assert.deepEqual(await applyColour(request,config,'dining','redYellow'),{ok:true,accepted:[false],partial:true});
 const living=resources.find(x=>x.type==='light'&&x.owner.rid==='b');
 living.id='livingWhite';
 living.on.on=true;
 living.color_temperature={mirek_schema:{mirek_minimum:153,mirek_maximum:454}};
 resources.find(x=>x.id==='evening').group.rid='a';
 resources.push({type:'scene',id:'bscene3',group:{rid:'b'},actions:[{target:{rtype:'light',rid:'livingWhite'}}],status:{active:'inactive'}});
 const sent=[];
 const simulate=async(path,body)=>{
  if(!path)return resources;
  sent.push([path,body])
 };
 for(const name of names){
  sent.length=0;
  assert.deepEqual(await applyColour(simulate,config,'both',name),{ok:true,accepted:[true,true],partial:false});
  assert.deepEqual(sent.slice(0,-1),palette.plan(name));
  const [path,body]=sent.at(-1);
  if(name==='warm')assert.equal(path,'/scene/bscene3');
  else{
   assert.equal(path,'/light/livingWhite');
   assert(!body.color&&body.on.on&&body.color_temperature.mirek<=454);
   if(name==='redYellow')assert.equal(body.color_temperature.mirek,454);
  }
 }
 living.color_temperature.mirek=454;
 assert.equal(status(resources,config,new Date()).bothColour,'purple');
 living.on.on=false;
 assert.equal(status(resources,config,new Date()).bothColour,null);
 const connection=resources.find(x=>x.type==='zigbee_connectivity'&&x.owner.rid==='b');
 connection.status='connectivity_issue';
 assert.deepEqual(await applyColour(simulate,config,'both','sunset'),{ok:true,accepted:[true,false],partial:false});
 connection.status='connected';living.color={};
 await applyColour(simulate,config,'both','sunset');
 assert.deepEqual(sent.at(-1)[1].color.xy,{x:0.5359,y:0.3839});
 console.log('PASS seven Farvescener in dining and both, white and colour lamps, isolation and partial errors')
})().catch(err=>{console.error(err);process.exitCode=1});

const {inventory}=require('../functions/hue.cjs');
const get=devices=>route({req:{...req,method:'GET',query:{devices}}})[1].payload;
assert.equal(get('1'),'devices');
assert.equal(get('1; echo'),'status');
assert.equal(get(['1']),'status');
const devices=inventory([
 {type:'device',id:'a',metadata:{name:'Spisebord '},product_data:{serial:'private'}},
 {type:'device',id:'other',metadata:{name:'Sensor'}},
 {type:'device',id:'plug',product_data:{product_name:'Hue smart plug'}},
 {type:'device',id:'bridge',product_data:{product_name:'Hue Bridge'}},
 {type:'room',id:'a',metadata:{name:'Stue'},children:[{rid:'a'}]},
 {type:'light',id:'light-a',owner:{rid:'a'},on:{on:true},dimming:{brightness:23}},
 {type:'zigbee_connectivity',owner:{rid:'a'},status:'connected'},
 {type:'motion',owner:{rid:'other'},motion:{motion:true}},
 {type:'temperature',owner:{rid:'other'}},
 {type:'device_power',owner:{rid:'other'},power_state:{battery_level:20}},
 {type:'zigbee_connectivity',owner:{rid:'other'},status:'connected'},
 {type:'light',owner:{rid:'plug'},on:{on:true}},
 {type:'zigbee_connectivity',owner:{rid:'plug'},status:'disconnected'}
],config);
assert.equal(devices.length,4);
for(const item of devices){assert.match(item.key,/^[0-9a-f]{24}$/);delete item.key}
assert.deepEqual(devices.find(x=>x.kind==='motion'),{name:'Sensor',kind:'motion',eligible:false,writable:false,room:'',battery:20,online:true});
assert.deepEqual(devices.find(x=>x.kind==='light'),{name:'Spisebord',kind:'light',room:'Stue',online:true,on:true,control:'dining',
 eligible:true,writable:true,dimmable:true,white:false,color:false,identify:true,brightness:23});
assert.deepEqual(devices.find(x=>x.kind==='plug'),{name:'Hue smart plug',kind:'plug',eligible:false,writable:false,room:'',online:false});
assert.equal(devices.filter(d=>d.kind==='bridge').length,1);


const {applyRoom,applyDevice}=require('../functions/hue.cjs');
async function deviceChecks(){
 const bridge=[],sent=[];
 const send=async(path,body)=>{if(!path)return bridge;sent.push([path,body])};
 function fixture(id,name,details={}){
  const device={type:'device',id,metadata:{name},...details};
  const link={type:'zigbee_connectivity',owner:{rid:id},status:'connected'};
  const lamp={type:'light',id:id+'-service',owner:{rid:id},on:{on:false}};
  bridge.push(device,link,lamp);
  return {device,link,lamp}
 }
 const bulb=fixture('secret-bulb','Pære');
 const plug=fixture('secret-plug','Køkken',{product_data:{product_archetype:'plug'}});
 const router=fixture('secret-router','Hue Smart plug Router',{product_data:{model_id:'LOM001'}});
 const unknown=fixture('secret-new','Ny');
 const gamut={red:{x:0.65,y:0.32},green:{x:0.2,y:0.7},blue:{x:0.14,y:0.05}};
 Object.assign(bulb.lamp,{dimming:{brightness:52.4},color:{xy:{x:0.32,y:0.34},gamut},
  color_temperature:{mirek:301,mirek_valid:true,mirek_schema:{mirek_minimum:153,mirek_maximum:454}}});
 const privateConfig={rooms:[{id:'secret-room',group:'secret-group',scenes:['secret-scene']}]};
 const find=name=>inventory(bridge,privateConfig).find(x=>x.name===name);
 const lamp=find('Pære'),outlet=find('Køkken');
 assert.equal(lamp.writable,true);
 assert.equal(lamp.brightness,52);
 assert.equal(lamp.mirek,301);
 assert.equal(lamp.mirekMin,153);
 assert.equal(lamp.mirekMax,454);
 assert.match(lamp.hex,/^#[0-9a-f]{6}$/);
 assert(lamp.color&&lamp.white&&lamp.identify);
 assert(!outlet.writable&&!outlet.eligible);
 assert(!find('Ny').writable);
 assert.equal(find('Hue Smart plug Router').kind,'plug');
 assert(!JSON.stringify(inventory(bridge,privateConfig)).includes('secret'));
 const post=p=>route({req,payload:{device:lamp.key,...p}});
 const argv=p=>post(p)[1].payload;
 const invoke=p=>{
  const [mode,...args]=argv(p).split(' ');
  assert.equal(mode,'device');
  return applyDevice(send,privateConfig,...args)
 };
 const denied={ok:false,denied:true},accepted={ok:true,accepted:[true]};
 assert.equal(result({payload:JSON.stringify(denied)}).statusCode,403);
 assert.equal(argv({action:'timer',value:1440,confirm:true}),'device '+lamp.key+' timer 1440 confirmed');
 for(const [action,value] of [['timer',1],['dailyOn',0],['dailyOff',1439],['timer',-1],['dailyOff',-1]])
  assert.equal(argv({action,value}),'device '+lamp.key+' '+action+' '+value);
 for(const p of [{device:[lamp.key],action:'on'},{device:lamp.key+';id',action:'on'},
  {action:'off',value:'timer'},{action:'off',room:'both'},{action:'on',confirm:1},{action:'tick'},
  {action:'brightness',value:101},{action:'brightness',value:1.5},{action:'white',value:'153'},
  {action:'timer',value:1441},{action:'timer',value:0},{action:'dailyOn',value:-2},{action:'dailyOff',value:1440},
  {action:'color',value:'#ff2233;ls'},{action:'color',value:'#000000'},{action:'identify',confirm:true}])
  assert.equal(post(p)[0].statusCode,400);
 const confirm={device:outlet.key,action:'off',confirm:true};
 assert.deepEqual(await invoke(confirm),denied);
 privateConfig.allowedPlugs=[plug.device.id,unknown.device.id];
 assert(find('Køkken').writable);
 assert.deepEqual(await invoke({device:outlet.key,action:'off'}),denied);
 assert.deepEqual(await invoke({device:outlet.key,action:'identify'}),denied);
 assert.deepEqual(await invoke({device:outlet.key,action:'brightness',value:42}),denied);
 assert.deepEqual(await invoke({...confirm,device:find('Ny').key}),denied);
 assert.deepEqual(await invoke({...confirm,device:lamp.key}),denied);
 assert.deepEqual(await invoke({action:'white',value:455}),denied);
 assert.deepEqual(await invoke({device:'0'.repeat(24),action:'on'}),denied);
 const blocked=find('Hue Smart plug Router').key;
 privateConfig.allowedPlugs.push(router.device.id);
 assert.deepEqual(await invoke({...confirm,device:blocked}),denied);
 privateConfig.allowedPlugs.pop();
 router.device.metadata.name='Køkken';
 router.lamp.dimming={brightness:40};
 assert.deepEqual(await invoke({...confirm,device:blocked}),denied);
 assert.deepEqual(await invoke({device:blocked,action:'off'}),denied);
 assert.deepEqual(await applyDevice(send,privateConfig,blocked,'off','timer'),denied);
 plug.link.status='disconnected';
 assert(!find('Køkken').writable&&find('Køkken').eligible);
 assert.deepEqual(await invoke(confirm),denied);
 plug.link.status='connected';
 assert(!sent.length);
 assert.deepEqual(await invoke(confirm),accepted);
 assert.deepEqual(sent.pop(),['/light/secret-plug-service',{on:{on:false}}]);
 assert.deepEqual(await applyDevice(send,privateConfig,outlet.key,'on','timer'),accepted);
 assert.deepEqual(sent.pop(),['/light/secret-plug-service',{on:{on:true}}]);
 bulb.device.metadata.name='Omnavngivet';
 assert.equal(find('Omnavngivet').key,lamp.key);
 assert.deepEqual(await invoke({action:'identify'}),accepted);
 assert.deepEqual(sent.pop(),['/device/secret-bulb',{identify:{action:'identify'}}]);
 for(const [action,value,body] of [['on',undefined,{}],['brightness',37,{dimming:{brightness:37}}],
   ['white',454,{color_temperature:{mirek:454}}],['color','#FF0000',{color:{xy:gamut.red}}]]){
  assert.deepEqual(await invoke(value===undefined?{action}:{action,value}),accepted);
  assert.deepEqual(sent.pop(),['/light/secret-bulb-service',{on:{on:true},...body}])
 }
 const room={type:'room',id:'secret-room',children:[{rid:bulb.device.id}],services:[{rtype:'grouped_light',rid:'secret-group'}]};
 const scene={type:'scene',id:'secret-scene',group:{rid:room.id},actions:[{target:{rtype:'light',rid:bulb.lamp.id}}]};
 bridge.push(room,scene);
 const roomAction=action=>applyRoom(send,privateConfig,'dining',action);
 for(const action of ['off','up','down','scene0'])assert.deepEqual(await roomAction(action),accepted);
 sent.length=0;
 scene.actions.push({target:{rtype:'light',rid:plug.lamp.id}});
 assert.deepEqual(await roomAction('scene0'),denied);
 scene.actions.pop();
 room.children.push({rid:router.device.id});
 for(const action of ['off','up','down','scene0'])assert.deepEqual(await roomAction(action),denied);
 assert.equal(status(bridge,privateConfig,new Date()).rooms[0].total,1);
 bridge.splice(bridge.indexOf(router.lamp),1);
 assert.deepEqual(await roomAction('off'),denied);
 assert(!sent.length);
 const owner={rid:'secret-motion'};
 const t={temperature_report:{temperature:22.3,changed:'private'}},l={light_level:20001};
 bridge.push({type:'device',id:owner.rid,metadata:{name:'Bevægelse'}},
  {type:'zigbee_connectivity',owner,status:'connected'},{type:'motion',owner,motion:{motion:true}},
  {type:'temperature',owner,temperature:t},{type:'light_level',owner,light_level:l});
 const sensor=find('Bevægelse');
 assert.equal(sensor.temperature,22.3);
 assert.equal(sensor.lux,100);
 assert(!('motion' in sensor)&&!JSON.stringify(sensor).includes('private'));
 t.temperature_valid=false;l.light_level_valid=false;
 assert.equal(find('Bevægelse').temperature,undefined);
 assert.equal(find('Bevægelse').lux,undefined);
 console.log('PASS Hue device privacy, capabilities, validated commands, plug isolation, room checks and motion readings')
}
deviceChecks().catch(err=>{console.error(err);process.exitCode=1});
