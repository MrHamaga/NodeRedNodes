// Each physical sensor keeps its room and optional low/high thresholds across restarts.
// Aliases are display metadata only. They never select a command target.
const directoryKey=s=>typeof s==="string"&&/^(?:hue:[a-f0-9]{24}|m100:[a-f0-9]{24}|manual:[a-f0-9]{24}|heat:[0-9]{1,5}|sonos:[^\x00-\x1f<>]{1,80}|climate2?|motion|smoke|button|garden|bird|tv|nest|aqaraBridge|hueBridge|tadoBridge|server)$/.test(s);
const field=s=>typeof s==="string"&&s===s.trim()&&s.length<=48&&!/[<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s);
function directoryItem(v){
 return v&&directoryKey(v.id)&&field(v.name)&&field(v.room)&&
  (v.id.startsWith("manual:")?v.name&&["hub","camera","sensor","heat","light","switch","sound","screen"].includes(v.group):v.group===undefined)&&
  Object.keys(v).every(k=>["id","name","room","group"].includes(k))
}
function directorySettings(v){
 return v&&Number.isSafeInteger(v.rev)&&v.rev>=0&&Array.isArray(v.items)&&v.items.length<=300&&v.items.every(directoryItem)
}
const empty=[null,null,null,null];
const validLimits=a=>Array.isArray(a)&&a.length===4&&
 a.every((v,i)=>v===null||Number.isFinite(v)&&v>=(i<2?-50:0)&&v<=100)&&
 [0,2].every(i=>a[i]===null||a[i+1]===null||a[i]<a[i+1]);
function apply(settings){
 flow.set("aqaraRoom",settings.room);
 flow.set("sensorSettings",settings);
}
const valid=s=>typeof s==="string"&&/^[A-Za-z0-9À-ÖØ-öø-ÿĀ-ž][A-Za-z0-9À-ÖØ-öø-ÿĀ-ž .()'-]{0,23}$/.test(s)&&s===s.trim();
function reply(status,data){msg.statusCode=status;msg.payload=data;return [msg,null]}
if(!msg.req){
 let saved;
 try{saved=JSON.parse(msg.payload)}catch(e){}
 if(saved&&valid(saved.room)){
  const settings={room:saved.room};
  if(valid(saved.room2))settings.room2=saved.room2;
  for(const key of ["limits","limits2"])if(validLimits(saved[key]))settings[key]=saved[key];
  if(directorySettings(saved.directory))settings.directory=saved.directory;
  apply(settings);
 }
 else if(msg.error||msg.payload)node.warn("Kunne ikke læse Aqara-rum");
 flow.set("roomReady",true);
 return;
}
if(msg.roomWrite){
 flow.set("roomWriting",false);
 if(msg.error)return reply(500,{error:"Kunne ikke gemme rum"});
 apply(msg.roomWrite);
 return reply(200,msg.roomWrite);
}
const r=msg.req,h=r.headers,ip=(r.socket.remoteAddress||"").replace(/^::ffff:/,"");
if(!/^__NETWORK__\d{1,3}$/.test(ip)||h.host!=="__HOST__"||h["x-familie"]!=="1"||
 (h.origin&&h.origin!=="http://__HOST__"))return reply(403,{error:"Kun på hjemmenetværket"});
const data=msg.payload;
if(data&&data.directory&&r.method==="POST"&&/^application\/json(?:;|$)/i.test(h["content-type"]||"")){
 if(!flow.get("roomReady")||flow.get("roomWriting"))return reply(503,{error:"Prøv igen om lidt"});
 const settings=Object.assign({room:"Spisestue"},flow.get("sensorSettings"));
 const prev=settings.directory||{rev:0,items:[]};
 const entry=data.directory;
 if(data.rev!==prev.rev)return reply(409,{error:"Enhedslisten er ændret",directory:prev});
 if(!directoryItem(entry)||data.remove&&entry.id.indexOf("manual:")!==0)return reply(400,{error:"Kontrollér navn og rum"});
 const items=prev.items.filter(v=>v.id!==entry.id);
 if(!data.remove)items.push(entry);
 if(items.length>300)return reply(400,{error:"Enhedslisten er fuld"});
 settings.directory={rev:prev.rev+1,items:items};
 flow.set("roomWriting",true);
 msg.roomWrite=settings;
 msg.payload=JSON.stringify(settings);
 return [null,msg]
}
if(r.method!=="POST"||!/^application\/json(?:;|$)/i.test(h["content-type"]||"")||
 !data||!valid(data.room)||!__SENSORROOMS__.includes(data.room)||
 Object.keys(data).some(k=>!["room","previous","sensor","limits","previousLimits"].includes(k))||
 (data.sensor!==undefined&&data.sensor!==1&&data.sensor!==2))
 return reply(400,{error:"Vælg et rum på listen"});
if(!flow.get("roomReady")||flow.get("roomWriting"))return reply(503,{error:"Prøv igen om lidt"});
const settings=Object.assign({room:"Spisestue"},flow.get("sensorSettings"));
if(flow.get("secondSensor")&&!settings.room2)settings.room2="Fuglerum";
const second=data.sensor===2,key=second?"room2":"room",limits=second?"limits2":"limits";
if(!settings[key])return reply(400,{error:"Ukendt sensor"});
if(data.limits!==undefined&&(!validLimits(data.limits)||!validLimits(data.previousLimits)))
 return reply(400,{error:"Tjek grænserne. Min. skal være lavere end maks."});
if(data.previous!==settings[key]||data.limits!==undefined&&
 JSON.stringify(data.previousLimits)!==JSON.stringify(settings[limits]||empty))
 return reply(409,{error:"Indstillingerne er ændret på en anden skærm",room:settings[key]});
if(data.room===settings[second?"room":"room2"])
 return reply(400,{error:"Der er allerede en Aqara-sensor i rummet"});
const before=JSON.stringify(settings);
settings[key]=data.room;
if(data.limits!==undefined){
 if(data.limits.every(v=>v===null))delete settings[limits];
 else settings[limits]=data.limits;
}
if(JSON.stringify(settings)===before)return reply(200,settings);
flow.set("roomWriting",true);
msg.roomWrite=settings;
msg.payload=JSON.stringify(settings);
return [null,msg];
