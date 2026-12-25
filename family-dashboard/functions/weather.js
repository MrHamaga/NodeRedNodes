const r=msg.req,h=r.headers,ip=(r.socket.remoteAddress||"").replace(/^::ffff:/,"");
function reply(status,data){msg.statusCode=status;msg.payload=data;return msg}
if(r.method==="POST"){
 if(ip!=="127.0.0.1"||h.host!=="127.0.0.1:1880"||h.origin||h["x-familie"]!=="1")
  return reply(403,{error:"Kun lokal styring"});
 const data=msg.payload;
 if(data&&data.source==="tado"){
  if(!Array.isArray(data.radiators)||!data.radiators.length||data.radiators.length>64)
   return reply(400,{error:"Ugyldige radiatorer"});
  const radiators=[];
  for(const item of data.radiators){
   if(!item||typeof item.label!=="string"||!/^\d{1,5}$/.test(item.label))
    return reply(400,{error:"Ugyldig radiator"});
   const row={label:item.label};
   for(const field of ["temperature","target","humidity"]){
    const value=item[field];
    if(Number.isFinite(value)&&value>=(field==="temperature"?-50:0)&&value<=100)row[field]=value;
   }
   if(item.state===0||item.state===1)row.heating=item.state===1;
   if(item.mode===0||item.mode===1||item.mode===3)row.off=item.mode===0;
   radiators.push(row);
  }
  const at=Date.now();
  flow.set("tado",{at,radiators});
  const sample=radiators.map(r=>[r.label,Number.isFinite(r.temperature)?r.temperature:null,Number.isFinite(r.humidity)?r.humidity:null]);
  if(sample.some(row=>row[1]!==null||row[2]!==null))node.send([null,null,{sample:[at,sample]}]);
  return reply(200,{ok:true});
 }
 if(!data||typeof data.connected!=="boolean")return reply(400,{error:"Ugyldige data"});
 const current={at:Date.now(),connected:data.connected};
 if(current.connected){
  if(Array.isArray(data.extra)){
   current.extra=[];
   for(const d of data.extra.slice(0,64)){
    if(!d||typeof d.key!=="string"||!/^[a-f0-9]{24}$/.test(d.key)||typeof d.name!=="string"||!d.name.trim()||
     !["climate","motion","switch","smoke","unknown"].includes(d.kind))continue;
    const item={key:d.key,name:d.name.slice(0,80),kind:d.kind,online:d.online===true};
    if(item.online){
     if(Number.isInteger(d.battery)&&d.battery>=0&&d.battery<=100)item.battery=d.battery;
     if(item.kind==="motion"&&typeof d.occupied==="boolean")item.occupied=d.occupied;
     if(item.kind==="climate"){
      if(Number.isFinite(d.temperature)&&d.temperature>=-273.15&&d.temperature<=327.67)item.temperature=d.temperature;
      if(Number.isFinite(d.humidity)&&d.humidity>=0&&d.humidity<=100)item.humidity=d.humidity
     }
    }
    current.extra.push(item)
   }
  }
  const keys=["climate","motion","smoke","button"];
  if(data.climate2){keys.push("climate2");flow.set("secondSensor",true)}
  for(const key of keys){
   const source=data[key]||{},device=current[key]={online:source.online===true};
   if(!device.online)continue;
   const {battery,temperature,humidity,occupied}=source;
   if(Number.isInteger(battery)&&battery>=0&&battery<=100)device.battery=battery;
   if(key==="climate"||key==="climate2"){
    if(Number.isFinite(temperature)&&temperature>=-273.15&&temperature<=327.67)device.temperature=temperature;
    if(Number.isFinite(humidity)&&humidity>=0&&humidity<=100)device.humidity=humidity;
   }
   if(key==="motion"&&typeof occupied==="boolean")device.occupied=occupied;
  }
 }
 flow.set("aqara",current);
 const values=device=>[device&&device.temperature,device&&device.humidity].map(n=>Number.isFinite(n)?n:null);
 const readings=values(current.climate);
 if(current.climate2)readings.push(...values(current.climate2));
 if(readings.some(Number.isFinite))node.send([null,{sample:[current.at,...readings]}]);
 return reply(200,{ok:true});
}
if(!/^__NETWORK__\d{1,3}$/.test(ip)||h.host!=="__HOST__"||h["x-familie"]!=="1"||
 (h.origin&&h.origin!=="http://__HOST__"))return reply(403,{error:"Kun på hjemmenetværket"});
if(r.query&&r.query.aqara==="1"){
 const data=flow.get("aqara");
 const now=Date.now(),age=data?now-data.at:Infinity;
 const result=!data?{}:age>=0&&age<35000&&data.connected?Object.assign({age},data):{connected:false};
 if(data||flow.get("aqaraRoom"))result.room=flow.get("aqaraRoom")||"Spisestue";
 const settings=flow.get("sensorSettings")||{};
 if(settings.limits)result.limits=settings.limits;
 if(flow.get("secondSensor")||settings.room2){
  result.room2=settings.room2||"Fuglerum";
  if(settings.limits2)result.limits2=settings.limits2;
 }
 if(r.query.history==="1"){
  result.now=now;
  if(settings.directory)result.directory=settings.directory;
  const tado=flow.get("tado");
  if(tado){
   const elapsed=now-tado.at;
   result.tado=elapsed>=0&&elapsed<90000?
    {at:tado.at,validFor:90000-elapsed,radiators:tado.radiators}:{unavailable:true};
  }
  result.tadoHistory=(flow.get("tadoHistory")||[]).filter(a=>a[0]>=now-86400000&&a[0]<=now);
  const rows=(flow.get("climateHistory")||[]).filter(a=>a[0]>=now-86400000&&a[0]<=now);
  result.history=rows.map(a=>a.slice(0,3));
  if(result.room2)result.history2=rows.filter(a=>a.length===5).map(a=>[a[0],a[3],a[4]]);
 }
 return reply(200,result);
}
let w=flow.get("weather");return reply(w?200:503,w||{error:"Intet vejr endnu"});
