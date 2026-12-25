'use strict';
const fs=require('node:fs');
const {setTimeout:wait}=require('node:timers/promises');
const {HttpClient}=require('hap-controller');
const {discover,file}=require('./pair.cjs');

// HomeKit Thermostat service and readable characteristics. Never publish accessory IDs.
const uuid=n=>n.padStart(8,'0')+'-0000-1000-8000-0026BB765291';
const types=new Map([['11','temperature'],['10','humidity'],['35','target'],['F','state'],['33','mode']]
 .map(([n,k])=>[uuid(n),k]));

function thermostats(accessories){
 const devices=[];
 for(const a of accessories){
  const info=a.services.find(s=>s.type.toUpperCase()===uuid('3E'));
  const serial=info?.characteristics.find(c=>c.type.toUpperCase()===uuid('30'))?.value;
  const label=String(serial||'').match(/\d{4}$/)?.[0]||String(a.aid);
  for(const s of a.services){
   if(s.type.toUpperCase()!==uuid('4A'))continue;
   const fields={};
   for(const c of s.characteristics){
    const key=types.get(c.type.toUpperCase());
    if(key)fields[key]=a.aid+'.'+c.iid;
   }
   if(fields.temperature)devices.push({label,fields});
  }
 }
 return devices;
}
function readings(devices,characteristics){
 const values=new Map();
 for(const c of characteristics){
  if((c.status===0||c.status===undefined)&&Number.isFinite(c.value))values.set(c.aid+'.'+c.iid,c.value);
 }
 return devices.map(({label,fields})=>{
  const result={label};
  for(const [key,id] of Object.entries(fields)){
   if(values.has(id))result[key]=values.get(id);
  }
  return result;
 });
}
async function publish(radiators){
 const res=await fetch('http://127.0.0.1:1880/familie/aqara',{
  method:'POST',headers:{'X-Familie':'1','Content-Type':'application/json'},
  body:JSON.stringify({source:'tado',radiators}),redirect:'error',signal:AbortSignal.timeout(4500)
 });
 await res.body?.cancel();
 if(!res.ok)throw Error('Dashboard unavailable');
}
async function run(){
 const {id,keys}=JSON.parse(fs.readFileSync(file,'utf8'));
 const bridge=await discover(s=>s.id===id&&!s.availableToPair);
 const client=new HttpClient(id,bridge.address,bridge.port,keys,{usePersistentConnections:true});
 let devices,ids;
 for(let count=0;;count++){
  // The bridge can expose additional thermostats as they check in after pairing.
  if(count%10===0){
   devices=thermostats((await client.getAccessories()).accessories);
   if(!devices.length)throw Error('No thermostats');
   ids=devices.flatMap(d=>Object.values(d.fields));
  }
  const {characteristics}=await client.getCharacteristics(ids);
  await publish(readings(devices,characteristics));
  watchdog.refresh();
  await wait(30000);
 }
}
let watchdog;
if(require.main===module){
 // A stalled HomeKit socket must not leave the reader permanently stuck.
 watchdog=setTimeout(()=>process.exit(2),55000);
 run().catch(()=>{
  console.error('Unable to refresh tado° readings. Waiting for restart.');
  process.exit(1);
 });
}
module.exports={thermostats,readings};
