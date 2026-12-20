if(msg.error){flow.set("calendar",null);node.status({fill:"grey",shape:"ring",text:"Ingen kalenderfil"});return}
try{
 let p=JSON.parse(msg.payload);
 const dates=s=>typeof s==="string"&&/^20\d\d-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:[+-]\d\d:\d\d|Z))?$/.test(s)&&Number.isFinite(Date.parse(s));
 if(p.version!==1||!["time","titles"].includes(p.mode)||!dates(p.from)||!dates(p.until)||!Number.isFinite(Date.parse(p.at))||!Array.isArray(p.events))throw Error();
 const events=p.events.map(a=>{if(!Array.isArray(a)||!Number.isInteger(a[0])||a[0]<0||a[0]>5||!dates(a[1])||!dates(a[2])||typeof a[3]!=="string")throw Error();
 return [a[0],a[1],a[2],p.mode==="titles"?a[3].slice(0,140):""]});
 flow.set("calendar",{mode:p.mode,from:p.from,until:p.until,at:new Date(p.at).toISOString(),events:events});
 node.status({fill:"green",shape:"dot",text:events.length+" aftaler"});
}catch(err){node.status({fill:"red",shape:"ring",text:"Tjek kalenderen"});flow.set("calendar",null)}
return;
