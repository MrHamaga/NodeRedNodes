const r=msg.req,h=r.headers,ip=(r.socket.remoteAddress||"").replace(/^::ffff:/,"");
function reply(status,data){msg.statusCode=status;msg.payload=data;return msg}
if(!/^__NETWORK__\d{1,3}$/.test(ip)||h.host!=="__HOST__"||h["x-familie"]!=="1"||
 (h.origin&&h.origin!=="http://__HOST__"))return reply(403,{error:"Kun på hjemmenetværket"});
let c=flow.get("calendar");return reply(200,c||{mode:"off"});
