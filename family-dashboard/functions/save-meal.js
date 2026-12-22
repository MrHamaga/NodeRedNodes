if(flow.get("pending")!==msg._msgid)return;
flow.set("pending",0);
if(msg.error){flow.set("ready",false);msg.statusCode=503;msg.payload={error:"Kunne ikke gemme på Pi"};return msg}
let p=flow.get("dinners");p[msg.entry.date]=msg.entry;flow.set("dinners",p);msg.statusCode=200;msg.payload={day:msg.entry};return msg;
