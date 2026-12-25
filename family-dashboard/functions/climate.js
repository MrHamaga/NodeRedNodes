// Keep [Pi timestamp, °C, % RH] plus an optional second °C, % RH pair. Never persist motion or device status.
const now=Date.now(),start=now-86400000,interval=300000;
let rows=flow.get("climateHistory");
if(!msg.sample){
 // A controller update can arrive while the startup read is in flight.
 const pending=flow.get("climatePending");
 flow.set("climatePending",null);
 try{
  rows=msg.error||!msg.payload?[]:JSON.parse(msg.payload);
  if(!Array.isArray(rows))throw Error();
  const temperature=n=>n===null||Number.isFinite(n)&&n>=-273.15&&n<=327.67;
  const humidity=n=>n===null||Number.isFinite(n)&&n>=0&&n<=100;
  rows=rows.filter(a=>Array.isArray(a)&&Number.isSafeInteger(a[0])&&a[0]>=start&&a[0]<=now&&
   temperature(a[1])&&humidity(a[2])&&(a.length===3||a.length===5&&temperature(a[3])&&humidity(a[4])))
   .sort((a,b)=>a[0]-b[0]).slice(-289);
 }catch(e){rows=[];node.warn("Kunne ikke læse indeklima")}
 flow.set("climateHistory",rows);
 if(rows.some(a=>a.length===5))flow.set("secondSensor",true);
 if(!pending)return;
 msg.sample=pending;
}
if(!rows){flow.set("climatePending",msg.sample);return}
const sample=msg.sample,last=rows[rows.length-1];
if(last&&last[0]<=now&&Math.floor(last[0]/interval)===Math.floor(sample[0]/interval)){
 // Allow a sensor that joined partway through this interval to fill its missing pair.
 let changed=false;
 for(const i of [1,3]){
  if(last[i]==null&&last[i+1]==null&&(sample[i]!=null||sample[i+1]!=null)){
   last[i]=sample[i];last[i+1]=sample[i+1];changed=true;
  }
 }
 if(!changed)return;
 flow.set("climateHistory",rows);
 return {payload:JSON.stringify(rows)};
}
rows=rows.filter(a=>a[0]>=start&&a[0]<sample[0]);
rows.push(sample);
flow.set("climateHistory",rows);
return {payload:JSON.stringify(rows)};
