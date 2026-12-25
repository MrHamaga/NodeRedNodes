const q=msg.req.query||{};
const ip=String(msg.req.socket.remoteAddress||"").replace(/^::ffff:/,"");
// Only the Pi's local controller can queue a TV action. No meal is changed.
const h=msg.req.headers||{};
const button=h["x-familie-button"];
if(ip==="127.0.0.1" && h.host==="127.0.0.1:1880" && !h.origin && (button==="wheel"||button==="birdcam")){
 flow.set("tvRequest",{action:button,until:Date.now()+30000});
 msg.headers={"Cache-Control":"no-store"};
 msg.payload="queued";
 return msg;
}
const version="dividers62";
if(q.tv==="1" && q.v===version && ip!=="__DISPLAY__"){
 msg.headers={"Cache-Control":"no-store"};
 const pending=flow.get("tvRequest");
 if(pending&&pending.until>Date.now()){
   flow.set("tvRequest",null);
   msg.payload=pending.action;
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
