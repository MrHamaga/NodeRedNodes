const q=msg.req.query||{};
const ip=String(msg.req.socket.remoteAddress||"").replace(/^::ffff:/,"");
if (ip==="__DISPLAY__") {
 msg.headers={"X-Familie-Display":"hub"};
 const now=Date.now();flow.set("seen",now);
 if(!q.v)flow.set("legacy",now);
 if(q.tap==="touch"||q.tap==="click"){flow.set("tap",q.tap+" "+new Date(now).toISOString())}
 const tap=flow.get("tap");
 node.status({fill:"green",shape:"dot",text: (q.v==="frame19"?"frame19":q.v?"tidligere":"original")+" "+new Date(now).toISOString()+(tap?" · "+tap:"")});
}
msg.payload = q.v && q.v!=="frame19"?"reload":"ok";return msg;
