'use strict';
const fs=require('node:fs');
const {IPDiscovery,HttpClient}=require('hap-controller');
const {isIPv4}=require('node:net');
const file=__dirname+'/pairing.local.json';

function discover(match){
 return new Promise((resolve,reject)=>{
  const d=new IPDiscovery();
  const timeout=setTimeout(()=>{d.stop();reject(Error('Bridge unavailable'))},12000);
  d.on('serviceUp',s=>{
   const address=s.allAddresses.find(isIPv4);
   if(s.md!=='tado Internet Bridge'||!address||!match(s))return;
   clearTimeout(timeout);
   d.stop();
   resolve({...s,address});
  });
  d.start();
 });
}
async function pair(address){
 process.umask(0o077);
 if(!isIPv4(address)||fs.existsSync(file))throw Error('Check IP or existing pairing');
 const code=fs.readFileSync(0,'utf8').trim();
 if(!/^\d{8}$/.test(code))throw Error('Check setup code');
 const bridge=await discover(s=>s.allAddresses.includes(address)&&s.availableToPair);
 const client=new HttpClient(bridge.id,address,bridge.port);
 const fd=fs.openSync(file+'.new','wx',0o600);
 await client.pairSetup(code.replace(/^(...)(..)(...)$/,'$1-$2-$3'),await new IPDiscovery().getPairMethod(bridge));
 const keys=client.getLongTermData();
 if(!keys)throw Error('Pairing data missing');
 fs.writeFileSync(fd,JSON.stringify({id:bridge.id,address,port:bridge.port,keys}));
 fs.fsyncSync(fd);
 fs.closeSync(fd);
 fs.renameSync(file+'.new',file);
 console.log('HomeKit pairing saved');
 await client.close();
}
if(require.main===module){
 setTimeout(()=>process.exit(2),45000).unref();
 pair(process.argv[2]).then(()=>process.exit(0),e=>{
  console.error('Pairing stopped',e.name,e.code||'',String(e.message).replace(/[0-9-]{3,}/g,'…').slice(0,100));
  process.exit(1)
 });
}
module.exports={discover,file};
