"use strict";
// Only the Pi reads the pairing file and the private room and scene IDs.
const fs=require("node:fs"),https=require("node:https"),tls=require("node:tls");
const assert=require("node:assert/strict");
const starts=[7,10,17,20,23];
function slot(date){
 const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Copenhagen",hour:"2-digit",hourCycle:"h23"}).format(date));
 const i=starts.findLastIndex(h=>hour>=h);
 return i<0?4:i
}
function bridge(config,key){
 assert(/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(config.fingerprint));
 const agent=new https.Agent({keepAlive:true});
 // Authenticate the pinned bridge before giving the socket to HTTP.
 agent.createConnection=(_,done)=>{
  const socket=tls.connect({host:config.host,port:443,rejectUnauthorized:false});
  const fail=err=>done(err);
  socket.once("error",fail);
  socket.setTimeout(3000,()=>socket.destroy(Error("timeout")));
  socket.once("secureConnect",()=>{
   if(socket.getPeerCertificate().fingerprint256!==config.fingerprint)return socket.destroy(Error("bridge changed"));
   socket.removeListener("error",fail);
   done(null,socket)
  })
 };
 return (path="",body)=>new Promise((resolve,reject)=>{
  const req=https.request({agent,host:config.host,path:"/clip/v2/resource"+path,method:body?"PUT":"GET",
   headers:{"hue-application-key":key,"Content-Type":"application/json"},signal:AbortSignal.timeout(4500)},res=>{
   let text="";
   res.setEncoding("utf8").on("data",s=>text+=s).on("error",reject).on("end",()=>{
    try{
     const result=JSON.parse(text);
     assert.equal(res.statusCode,200);
     assert(!result.errors.length&&result.data.length);
     resolve(result.data)
    }catch(e){reject(e)}
   })
  });
  req.on("error",reject);
  req.end(body&&JSON.stringify(body))
 })
}
// Resolve membership and capabilities on every request. Only the two
// configured rooms can participate in a combined preset.
const palettes={
 danmark:[[0.6412,0.3469],432],
 redYellow:[[0.6412,0.3469],[0.49,0.49]],
 blueWhite:[[0.1688,0.0436],435],
 greenWhite:[[0.409,0.518],432],
 purple:[[0.282,0.115],[0.367,0.173]]
};
function colourRoom(resources,config,index){
 const {id,accent,sunset,scenes}=config.rooms[index];
 const living=index===1;
 const room=resources.find(x=>x.type==="room"&&x.id===id);
 const lamps=roomLights(resources,room).filter(l=>safeLamp(resources,l));
 const live=lamps.filter(x=>resources.some(z=>z.type==="zigbee_connectivity"&&z.owner.rid===x.owner.rid&&z.status==="connected"));
 const presets={warm:scenes[3]};
 if(!living)presets.sunset=sunset;
 const scene=name=>resources.find(x=>x.type==="scene"&&x.id===presets[name]&&x.group.rid===id);
 function plan(name){
  if(Object.hasOwn(presets,name)){
   const saved=scene(name);
   assert(saved&&safeRoom(resources,room,saved));
   return [["/scene/"+saved.id,{recall:{action:"active"}}]]
  }
  // Stue has no saved sunset. Match the orange and gold in Savanna sunset.
  const pair=living&&name==="sunset"?[[0.5359,0.3839],455]:palettes[name];
  assert(Array.isArray(pair)&&(living||accent));
  const [base,contrast]=pair;
  if(!living&&!live.some(l=>l.color))return [];
  return live.map(l=>{
   const value=(!living&&l.id===accent)||(living&&name==="redYellow")?contrast:base;
   const body={on:{on:true},dimming:{brightness:22}};
   if(l.color&&Array.isArray(value)){
    body.color={xy:{x:value[0],y:value[1]}};
    body.dimming.brightness=name==="purple"||name==="sunset"?80:100
   }else if(l.color_temperature){
    const desired=typeof contrast==="number"?contrast:490;
    const limits=l.color_temperature.mirek_schema;
    body.color_temperature={mirek:Math.min(limits?.mirek_maximum||500,Math.max(limits?.mirek_minimum||153,desired))};
    body.dimming.brightness=typeof contrast==="number"?56:24
   }
   return ["/light/"+l.id,body]
  })
 }
 function matches(name){
  if(Object.hasOwn(presets,name)){
   const active=scene(name)?.status?.active;
   return active==="static"||active==="dynamic_palette"
  }
  if(!living&&(!live.some(l=>l.color&&l.id===accent)||!live.some(l=>l.color&&l.id!==accent)))return false;
  const targets=plan(name);
  return targets.length>0&&targets.every(([path,body])=>{
   const lamp=live.find(l=>path==="/light/"+l.id);
   if(!lamp.on.on)return false;
   if(body.color){
    const xy=lamp.color.xy;
    return xy&&Math.hypot(xy.x-body.color.xy.x,xy.y-body.color.xy.y)<0.02
   }
   if(body.color_temperature)return Math.abs(lamp.color_temperature.mirek-body.color_temperature.mirek)<=4;
   return true
  })
 }
 return {plan,matches}
}
function dining(resources,config){
 const {plan,matches}=colourRoom(resources,config,0);
 const active=()=>["warm","sunset",...Object.keys(palettes)].find(matches)||null;
 return {plan,active}
}
async function applyColour(request,config,room,action){
 assert(room==="dining"||room==="both");
 const resources=await request();
 const plans=[colourRoom(resources,config,0).plan(action)];
 if(room==="both")plans.push(colourRoom(resources,config,1).plan(action));
 // Pace writes across both rooms and retain the result for each room.
 let sequence=0;
 const results=await Promise.all(plans.map(targets=>Promise.allSettled(targets.map(async args=>{
  const delay=sequence++*130;
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
  return request(...args)
 }))));
 const counts=results.map(group=>group.filter(x=>x.status==="fulfilled").length);
 return {ok:true,accepted:results.map((group,i)=>group.length>0&&counts[i]===group.length),
  partial:results.some((group,i)=>counts[i]>0&&counts[i]<group.length)}
}
// Hue wide RGB, D65. Brightness is independent of xy chromaticity.
function toXY(hex,gamut){
 const [r,g,b]=hex.match(/../g).map(pair=>{
  const c=parseInt(pair,16)/255;
  return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4
 });
 const X=0.664511*r+0.154324*g+0.162028*b;
 const Y=0.283881*r+0.668433*g+0.047685*b;
 const Z=0.000088*r+0.07231*g+0.986039*b;
 const point={x:X/(X+Y+Z),y:Y/(X+Y+Z)};
 if(!gamut)return point;
 // Project colours outside the lamp gamut onto the nearest edge.
 const corners=[gamut.red,gamut.green,gamut.blue];
 let inside=true,nearest,distance=Infinity;
 for(let i=0;i<3;i++){
  const a=corners[i],b=corners[(i+1)%3],c=corners[(i+2)%3];
  const dx=b.x-a.x,dy=b.y-a.y;
  const cross=p=>dx*(p.y-a.y)-dy*(p.x-a.x);
  if(cross(point)*cross(c)<0)inside=false;
  const t=Math.min(1,Math.max(0,((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy)));
  const x=a.x+t*dx,y=a.y+t*dy,d=Math.hypot(x-point.x,y-point.y);
  if(d<distance){nearest={x,y};distance=d}
 }
 return inside?point:nearest
}
function fromXY({x,y}){
 const z=1-x-y;
 const rgb=[1.656492*x-0.354851*y-0.255038*z,-0.707196*x+1.655397*y+0.036152*z,
  0.051713*x-0.121364*y+1.01153*z];
 const max=Math.max(...rgb);
 return "#"+rgb.map(v=>{
  const c=Math.max(v/max,0);
  const channel=c<=0.0031308?12.92*c:1.055*c**(1/2.4)-0.055;
  return Math.round(channel*255).toString(16).padStart(2,"0")
 }).join("")
}
const {createHash}=require("node:crypto");
const deviceKey=id=>createHash("sha256").update(id).digest("hex").slice(0,24);
const label=s=>typeof s==="string"?s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,80):"";
function isPlug(device,lamp){
 const product=device.product_data;
 return /^LOM/i.test(product?.model_id)||/\b(plug|socket|outlet)\b/i.test(product?.product_name)||
  [device.metadata?.archetype,product?.product_archetype,lamp?.metadata?.archetype].includes("plug")
}
function protectedDevice(device,lamp){
 return [device.metadata?.name,lamp?.metadata?.name].some(s=>/router/i.test(s))
}
// Plain on/off light services could be unclassified outlets. Only a
// positively identified dimmable lamp can use lamp or group commands.
function safeLamp(resources,lamp){
 const device=resources.find(x=>x.type==="device"&&x.id===lamp.owner?.rid);
 return device&&Number.isFinite(lamp.dimming?.brightness)&&!isPlug(device,lamp)&&!protectedDevice(device,lamp)
}
function roomLights(resources,room){
 return resources.filter(x=>x.type==="light"&&room.children.some(c=>c.rid===x.owner?.rid))
}
function safeRoom(resources,room,scene){
 if(!room)return false;
 for(const child of room.children){
  const device=resources.find(x=>x.type==="device"&&x.id===child.rid);
  if(!device||isPlug(device)||protectedDevice(device))return false;
  if(device.services?.some(s=>s.rtype==="light"&&!resources.some(l=>
    l.type==="light"&&l.id===s.rid&&l.owner?.rid===device.id)))return false
 }
 const lights=roomLights(resources,room);
 if(!lights.length||!lights.every(l=>safeLamp(resources,l)))return false;
 if(!scene)return true;
 return scene.group?.rid===room.id&&Array.isArray(scene.actions)&&scene.actions.length>0&&
  scene.actions.every(({target})=>target?.rtype==="light"&&lights.some(l=>l.id===target.rid))
}
function sensorReadings(item,service){
 const temperature=service("temperature"),light=service("light_level");
 const t=temperature?.temperature,l=light?.light??light?.light_level;
 const degrees=t?.temperature_report?.temperature??t?.temperature;
 const level=l?.light_level_report?.light_level??l?.light_level;
 if(Number.isFinite(Date.parse(l?.light_level_report?.changed)))item.lightAt=Date.parse(l.light_level_report.changed);
 if(Number.isFinite(Date.parse(t?.temperature_report?.changed)))item.temperatureAt=Date.parse(t.temperature_report.changed);
 if(temperature?.enabled!==false&&t?.temperature_valid!==false&&Number.isFinite(degrees))item.temperature=degrees;
 if(light?.enabled!==false&&l?.light_level_valid!==false&&Number.isInteger(level)&&level>=0&&level<65535)
  item.lux=level===0?0:Math.round(10**((level-1)/10000)*10)/10
}
function lampFeatures(item,lamp){
 const ct=lamp.color_temperature,schema=ct?.mirek_schema;
 item.dimmable=Number.isFinite(lamp.dimming?.brightness);
 item.white=!!ct;
 item.color=!!lamp.color;
 item.identify=item.eligible;
 if(ct){
  item.mirekMin=schema?.mirek_minimum??153;
  item.mirekMax=schema?.mirek_maximum??500
 }
 if(!item.online)return;
 if(item.dimmable)item.brightness=Math.max(1,Math.min(100,Math.round(lamp.dimming.brightness)));
 if(ct?.mirek_valid!==false&&Number.isInteger(ct?.mirek))item.mirek=ct.mirek;
 const xy=lamp.color?.xy;
 if(Number.isFinite(xy?.x)&&Number.isFinite(xy?.y))item.hex=fromXY(xy)
}
// Only item is public. Re-evaluate the exact physical target and plug
// allowlist on every write, including scheduled commands.
function deviceEntries(resources,config){
 const rooms=resources.filter(x=>x.type==="room");
 return resources.filter(x=>x.type==="device").map(device=>{
  const services=resources.filter(x=>x.owner?.rid===device.id);
  const service=type=>services.find(x=>x.type===type);
  const room=rooms.find(x=>x.children?.some(c=>c.rid===device.id));
  const index=config.rooms.findIndex(x=>x.id===room?.id);
  const model=label(device.product_data?.product_name);
  const lamp=service("light"),power=service("device_power")?.power_state;
  const connection=service("zigbee_connectivity")?.status;
  const kind=service("bridge")||/^Hue Bridge/i.test(model)?"bridge":
   isPlug(device,lamp)?"plug":lamp?"light":service("motion")?"motion":service("button")?"switch":"other";
  const item={key:deviceKey(device.id),kind,name:label(device.metadata?.name)||model||"Hue",room:label(room?.metadata?.name)};
  if(kind==="bridge")item.online=true;
  else if(connection)item.online=connection==="connected";
  if(item.online&&typeof lamp?.on?.on==="boolean")item.on=lamp.on.on;
  if(item.online&&Number.isInteger(power?.battery_level)&&power.battery_level>=0&&power.battery_level<=100)
   item.battery=power.battery_level;
  item.eligible=!!lamp?.id&&services.filter(x=>x.type==="light").length===1&&!protectedDevice(device,lamp)&&
   (kind==="light"?safeLamp(resources,lamp):kind==="plug"&&Array.isArray(config.allowedPlugs)&&config.allowedPlugs.includes(device.id));
  item.writable=item.eligible&&typeof item.on==="boolean";
  if(kind==="light"){
   if(index>=0&&index<2)item.control=index===0?"dining":"living";
   lampFeatures(item,lamp)
  }
  if(kind==="motion"&&item.online)sensorReadings(item,service);
  return {item,device,lamp}
 })
}
function inventory(resources,config){
 return deviceEntries(resources,config).map(entry=>entry.item)
  .sort((a,b)=>a.room.localeCompare(b.room,"da")||a.name.localeCompare(b.name,"da",{numeric:true}))
}
async function applyDevice(request,config,key,action,value){
 const denied={ok:false,denied:true};
 const entries=deviceEntries(await request(),config).filter(x=>x.item.key===key);
 if(entries.length!==1||!entries[0].item.writable)return denied;
 const {item,device,lamp}=entries[0];
 let path="/light/"+lamp.id;
 const body={on:{on:true}};
 if(action==="on"||action==="off"){
  // Only a private timer tick can pass the timer token.
  if(value!=="timer"&&value!==(item.kind==="plug"?"confirmed":undefined))return denied;
  body.on.on=action==="on"
 }else if(item.kind!=="light")return denied;
 else if(action==="identify"&&item.identify&&value===undefined){
  path="/device/"+device.id;
  delete body.on;
  body.identify={action:"identify"}
 }else if(action==="brightness"&&item.dimmable&&typeof value==="string"&&/^(?:[1-9]\d?|100)$/.test(value)){
  body.dimming={brightness:Number(value)}
 }else if(action==="white"&&item.white&&typeof value==="string"&&/^\d{3,4}$/.test(value)&&
          Number(value)>=item.mirekMin&&Number(value)<=item.mirekMax){
  body.color_temperature={mirek:Number(value)}
 }else if(action==="color"&&item.color&&typeof value==="string"&&/^[0-9a-f]{6}$/.test(value)&&value!=="000000"){
  body.color={xy:toXY(value,lamp.color.gamut)}
 }else return denied;
 await request(path,body);
 return {ok:true,accepted:[true]}
}
function status(resources,config,date){
 const connected=id=>resources.some(x=>x.type==="zigbee_connectivity"&&x.owner.rid===id&&x.status==="connected");
 const rooms=config.rooms.map(({id,group})=>{
  const room=resources.find(x=>x.type==="room"&&x.id===id);
  assert(room.services.some(x=>x.rtype==="grouped_light"&&x.rid===group));
  const lights=roomLights(resources,room).filter(l=>safeLamp(resources,l));
  const online=lights.filter(x=>connected(x.owner.rid)),lit=online.filter(x=>x.on.on);
  const level=lit.length?Math.round(lit.reduce((sum,x)=>sum+x.dimming.brightness,0)/lit.length):0;
  return {total:lights.length,online:online.length,lit:lit.length,level}
 });
 const result={ok:true,rooms,slot:slot(date),connected:connected(config.dimmer)};
 if(config.rooms[0].accent&&config.rooms[0].sunset){
  result.colour=dining(resources,config).active();
  result.bothColour=result.colour&&colourRoom(resources,config,1).matches(result.colour)?result.colour:null
 }
 return result
}
const roomNumbers={dining:[0],living:[1],both:[0,1]};
function commands(config,room,action,date){
 const targets=roomNumbers[room];
 assert(Array.isArray(targets));
 return targets.map(i=>{
  const {group,scenes}=config.rooms[i];
  const path="/grouped_light/"+group;
  if(action==="off")return [path,{on:{on:false}}];
  if(action==="up"||action==="down")return [path,{dimming_delta:{action,brightness_delta:10}}];
  assert(action==="on"||/^scene[0-4]$/.test(action));
  const scene=scenes[action==="on"?slot(date):Number(action.slice(-1))];
  assert(scene);
  return ["/scene/"+scene,{recall:{action:"active"}}]
 })
}
async function applyRoom(request,config,room,action,date){
 const resources=await request();
 const targets=commands(config,room,action,date);
 for(const [index,[path]] of targets.entries()){
  const {id,group}=config.rooms[roomNumbers[room][index]];
  const current=resources.find(x=>x.type==="room"&&x.id===id);
  const scene=resources.find(x=>x.type==="scene"&&path==="/scene/"+x.id);
  if(!safeRoom(resources,current,scene)||(!scene&&
    (path!=="/grouped_light/"+group||!current.services.some(s=>s.rtype==="grouped_light"&&s.rid===group))))
   return {ok:false,denied:true}
 }
 const results=await Promise.allSettled(targets.map(args=>request(...args)));
 return {ok:true,accepted:results.map(r=>r.status==="fulfilled")}
}
// @deviceTimers
async function run(dir,room,action,command,value,confirmation){
 const config=JSON.parse(fs.readFileSync(dir+"/familie-hue.json"));
 const key=JSON.parse(fs.readFileSync(dir+"/hue.config"))[config.bridge];
 assert(key);
 const request=bridge(config,key);
 if(room==="devices")return {ok:true,devices:inventory(await request(),config),
  timers:typeof readDeviceTimers==="function"?readDeviceTimers(dir):{}};
 if(room==="tick")return tickDevices(dir,request,config);
 if(room==="device"){
  if(["timer","dailyOn","dailyOff"].includes(command))
   return manageTimer(dir,request,config,action,command,Number(value),confirmation==="confirmed");
  return applyDevice(request,config,action,command,value)
 }
 if(room==="status")return status(await request(),config,new Date());
 if(Object.hasOwn(palettes,action)||action==="warm"||action==="sunset")return applyColour(request,config,room,action);
 return applyRoom(request,config,room,action,new Date())
}
module.exports={commands,status,slot,dining,applyColour,inventory,applyRoom,applyDevice,run};
if(process.argv[1]==="family-hue")run(...process.argv.slice(2)).then(data=>console.log(JSON.stringify(data)),()=>console.log("{}"));
