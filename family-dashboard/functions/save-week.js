if(flow.get("weekPending")!==msg._msgid)return;
flow.set("weekPending",0);
if(msg.error){flow.set("weekData",null);msg.statusCode=503;msg.payload={error:"Ugeplanen blev ikke gemt"};return msg}
const data=flow.get("weekData");
data[msg.weekEntry.key]=msg.weekEntry;
flow.set("weekData",data);msg.statusCode=200;msg.payload={saved:true};return msg;
