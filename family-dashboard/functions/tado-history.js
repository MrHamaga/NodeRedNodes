// One observation per five-minute interval. Store only timestamp, label, °C and % RH.
const now=Date.now(),start=now-86400000;
function valid(row){
 if(!Array.isArray(row)||row.length!==2||!Number.isSafeInteger(row[0])||row[0]<start||row[0]>now)return false;
 const list=row[1];
 if(!Array.isArray(list)||!list.length||list.length>64)return false;
 const seen=new Set();
 return list.every(item=>{
  if(!Array.isArray(item)||item.length!==3)return false;
  const [id,t,h]=item;
  if(typeof id!=="string"||!/^\d{1,5}$/.test(id)||seen.has(id))return false;
  seen.add(id);
  return (t===null||Number.isFinite(t)&&t>=-50&&t<=100)&&
   (h===null||Number.isFinite(h)&&h>=0&&h<=100);
 });
}
let rows=flow.get("tadoHistory");
if(!msg.sample){
 try{
  const saved=JSON.parse(msg.payload);
  rows=saved.filter(valid).sort((a,b)=>a[0]-b[0]).slice(-289);
 }catch(e){rows=[];node.warn("Kunne ikke læse tado°-historik")}
 flow.set("tadoHistory",rows);
 msg.sample=flow.get("tadoPending");
 flow.set("tadoPending",null);
}
if(!valid(msg.sample))return;
if(!rows){flow.set("tadoPending",msg.sample);return}
const at=msg.sample[0],last=rows[rows.length-1];
if(last&&last[0]<=now&&Math.floor(last[0]/300000)>=Math.floor(at/300000))return;
rows=rows.filter(row=>row[0]>=start&&row[0]<at);
rows.push(msg.sample);
flow.set("tadoHistory",rows);
return {payload:JSON.stringify(rows)};
