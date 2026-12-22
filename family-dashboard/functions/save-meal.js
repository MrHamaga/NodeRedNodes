if(flow.get("pending")!==msg._msgid)return;
flow.set("pending",0);
if(msg.error){flow.set("ready",false);msg.statusCode=503;msg.payload={error:"Kunne ikke gemme på Pi"};return msg.req?msg:null}
const p=flow.get("dinners");
for(const day of msg.entries||[msg.entry])p[day.date]=day;
flow.set("dinners",p);
if(!msg.req)return;
msg.statusCode=200;msg.payload=msg.entries?{saved:true}:{day:msg.entry};return msg;
