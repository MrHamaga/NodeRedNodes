const q=msg.req.query||{};
const ip=String(msg.req.socket.remoteAddress||"").replace(/^::ffff:/,"");
// Only the Pi's local controller can queue a TV action. No meal is changed.
const h=msg.req.headers||{};
if(ip==="127.0.0.1" && h.host==="127.0.0.1:1880" && !h.origin && h["x-familie-button"]==="wheel"){
 flow.set("wheelUntil",Date.now()+30000);
 msg.headers={"Cache-Control":"no-store"};
 msg.payload="queued";
 return msg;
}
const version="nutrition32";
if(q.tv==="1" && q.v===version && ip!=="__DISPLAY__"){
 msg.headers={"Cache-Control":"no-store"};
 if(flow.get("wheelUntil")>Date.now()){
   flow.set("wheelUntil",0);
   msg.payload="wheel";
   return msg;
 }
}
if (ip==="__DISPLAY__") {
 msg.headers={"X-Familie-Display":"hub"};
 const now=Date.now();flow.set("seen",now);
 if(!q.v)flow.set("legacy",now);
 if(q.tap==="touch"||q.tap==="click"){flow.set("tap",q.tap+" "+new Date(now).toISOString())}
 const tap=flow.get("tap");
 node.status({fill:"green",shape:"dot",text: (q.v===version?version:q.v?"tidligere":"original")+" "+new Date(now).toISOString()+(tap?" · "+tap:"")});
}
msg.payload = q.v && q.v!==version?"reload":"ok";return msg;
