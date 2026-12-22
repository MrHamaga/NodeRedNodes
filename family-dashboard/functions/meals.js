function dateOK(s){
 if(typeof s!=="string"||!/^20\d\d-\d\d-\d\d$/.test(s))return false;
 const ms=Date.parse(s+"T00:00:00Z");
 return isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===s;
}
function valid(a){return a&&dateOK(a.date)&&Number.isSafeInteger(a.rev)&&a.rev>=0&&
 ["","__KEY0__","__KEY1__","__KEY2__","__KEY3__","takeaway","ude"].indexOf(a.cook)>=0&&
 typeof a.menu==="string"&&a.menu.length<=90&&!/[\x00-\x1f\x7f]/.test(a.menu)&&
 typeof a.home==="string"&&/^[012]{4}$/.test(a.home)}
const r=msg.req,h=r.headers,ip=(r.socket.remoteAddress||"").replace(/^::ffff:/,"");
function reply(status,data){msg.statusCode=status;msg.payload=data;return [msg,null]}
if(!/^__NETWORK__\d{1,3}$/.test(ip)||h.host!=="__HOST__"||h["x-familie"]!=="1"||
 (h.origin&&h.origin!=="http://__HOST__"))return reply(403,{error:"Kun på hjemmenetværket"});
if(!flow.get("ready"))return reply(503,{error:"Madplanen er ikke klar"});
let p=flow.get("dinners")||{};
if(r.method==="GET"){
 const from=r.query.from;
 if(!dateOK(from))return reply(400,{error:"Dato"});
 let days={};let start=Date.parse(from+"T00:00:00Z");
 for(let i=0;i<7;i++){let k=new Date(start+i*86400000).toISOString().slice(0,10);if(p[k])days[k]=p[k]}
 if(ip==="__DISPLAY__")node.status({fill:"green",shape:"dot",text:"Display · "+new Date().toISOString()});
 // Before the requested week, only cook IDs are needed for rotation.
 const previous=Array.from({length:7},(_,i)=>{
   const day=p[new Date(start-(7-i)*86400000).toISOString().slice(0,10)];
   return day?day.cook:"";
 });
 return reply(200,{days:days,previous:previous});
}
if(!/^application\/json\b/i.test(h["content-type"]||"")||!valid(msg.payload))return reply(400,{error:"Tjek dato og felter"});
if(flow.get("pending"))return reply(503,{error:"Vent et øjeblik, og prøv igen"});
let a=msg.payload;
if((p[a.date]?p[a.date].rev:0)!==a.rev)return reply(409,{error:"Dagen er ændret på en anden enhed. Se den nye plan og prøv igen."});
const value={date:a.date,cook:a.cook,menu:a.menu.trim(),home:a.home,rev:a.rev+1};
flow.set("pending",msg._msgid);
msg.entry=value;
msg.payload=JSON.stringify(value).replace(/[^\x20-\x7e]/g,function(c){return "\\u"+("0000"+c.charCodeAt(0).toString(16)).slice(-4)});
return [null,msg];
