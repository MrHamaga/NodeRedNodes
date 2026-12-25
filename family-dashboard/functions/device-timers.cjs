// The Pi, not an open browser, owns countdowns and daily schedules.
// Access only the private service directory. Serialize writes and firings.
function readDeviceTimers(dir){
 const file=dir+"/familie-device-timers.json";
 try{return JSON.parse(fs.readFileSync(file,"utf8"))}
 catch(e){if(e.code==="ENOENT")return {};throw e}
}
function withTimers(dir,fn){
 const file=dir+"/familie-device-timers.json",lock=file+".lock";
 let fd;
 try{fd=fs.openSync(lock,"wx",0o600)}
 catch(e){
  if(e.code!=="EEXIST")throw e;
  // A killed Hue child may leave a stale lock. The exec timeout is 14s.
  if(Date.now()-fs.statSync(lock).mtimeMs>60000)fs.unlinkSync(lock);
  throw Error("busy")
 }
 const save=tasks=>{
  const tmp=file+"."+process.pid;
  fs.writeFileSync(tmp,JSON.stringify(tasks),{mode:0o600});
  fs.renameSync(tmp,file)
 };
 return Promise.resolve().then(()=>fn(readDeviceTimers(dir),save)).finally(()=>{
  fs.closeSync(fd);
  fs.unlinkSync(lock)
 })
}
function clockMinute(now){
 const parts=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Copenhagen",
  year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"})
  .formatToParts(now).map(p=>[p.type,p.value]));
 return {date:parts.year+parts.month+parts.day,minute:Number(parts.hour)*60+Number(parts.minute)}
}
function nextDaily(minute,now){
 const today=clockMinute(now);
 const diff=(minute-today.minute+1440)%1440||1440;
 const base=Math.floor(now/60000)*60000+diff*60000;
 // Re-evaluate the Copenhagen clock across daylight saving changes.
 for(const shift of [0,-60,60]){
  const at=base+shift*60000;
  if(at>now&&clockMinute(at).minute===minute)return at
 }
 // No such wall-clock minute on the spring transition day.
 return base+23*3600000
}
async function manageTimer(dir,request,config,key,action,value,confirmed){
 const denied={ok:false,denied:true};
 if(!/^[a-f0-9]{24}$/.test(key)||!["timer","dailyOn","dailyOff"].includes(action)||
  !Number.isInteger(value)||value!==-1&&(action==="timer"?value<1||value>1440:value<0||value>1439))return denied;
 // Revocation and offline status must never trap an existing schedule.
 if(value===-1)return withTimers(dir,(tasks,save)=>{
  const t=tasks[key];
  if(!t||t[action]===undefined||t.plug!==confirmed)return denied;
  delete t[action];delete t[action+"At"];delete t.failed;
  if(!t.timer&&t.dailyOn==null&&t.dailyOff==null)delete tasks[key];
  save(tasks);
  return {ok:true,accepted:[true]}
 });
 const device=inventory(await request(),config).find(d=>d.key===key);
 if(!device?.eligible||!device.writable||
   (device.kind==="plug"?confirmed!==true:confirmed||device.kind!=="light"||action!=="timer"))return denied;
 return withTimers(dir,(tasks,save)=>{
  const t=tasks[key]||{plug:device.kind==="plug"};
  if(t.plug!==confirmed)return denied;
  if(action==="timer")t.timer=Date.now()+value*60000;
  else {
   const opposite=action==="dailyOn"?"dailyOff":"dailyOn";
   if(t[opposite]===value)return denied;
   t[action]=value;
   t[action+"At"]=nextDaily(value,Date.now())
  }
  delete t.failed;tasks[key]=t;
  save(tasks);
  return {ok:true,accepted:[true]}
 })
}
async function tickDevices(dir,request,config){
 const allowed=new Set((config.allowedPlugs||[]).map(deviceKey));
 const scan=(tasks,at)=>Object.entries(tasks).filter(([key,t])=>
  t.plug&&!allowed.has(key)||t.timer<=at||t.dailyOffAt<=at||t.dailyOnAt<=at);
 if(!scan(readDeviceTimers(dir),Date.now()).length)return {ok:true};
 return withTimers(dir,async(tasks,save)=>{
  const at=Date.now(),jobs=[];
  for(const [key,t] of scan(tasks,at)){
   if(t.plug&&!allowed.has(key)){delete tasks[key];continue}
   let off=false,on=false;
   for(const action of ["timer","dailyOff","dailyOn"]){
    const time=action==="timer"?"timer":action+"At";
    if(!(t[time]<=at))continue;
    if(at-t[time]<=90000){
     if(action==="dailyOn")on=true;else off=true
    }
    if(action==="timer")delete t.timer;
    else t[time]=nextDaily(t[action],at)
   }
   t.failed=at;
   if(on||off)jobs.push({key,t,action:off?"off":"on"})
  }
  // Claim the whole batch before any network call. An interrupted or
  // overdue job remains visible as failed, never replayed on next boot.
  save(tasks);
  if(!jobs.length)return {ok:true};
  const resources=await request();
  const devices=new Map(inventory(resources,config).map(d=>[d.key,d]));
  const cached=(path,body)=>path?request(path,body):resources;
  await Promise.allSettled(jobs.map(async({key,t,action},index)=>{
   const d=devices.get(key);
   if(!d?.eligible||t.plug!==(d.kind==="plug")){
    delete tasks[key];return
   }
   if(index)await new Promise(resolve=>setTimeout(resolve,index*110));
   const result=await applyDevice(cached,config,key,action,"timer");
   if(result?.accepted?.[0]===true)delete t.failed;
   if(!t.timer&&t.dailyOn==null&&t.dailyOff==null&&!t.failed)delete tasks[key];
   save(tasks)
  }));
  save(tasks);
  return {ok:true}
 })
}
