const r=msg.req,h=r.headers,ip=(r.socket.remoteAddress||"").replace(/^::ffff:/,"");
function reply(status,data){msg.statusCode=status;msg.payload=data;return [msg,null,null,null]}
if(!/^__NETWORK__\d{1,3}$/.test(ip)||h.host!=="__HOST__"||h["x-familie"]!=="1"||
 (h.origin&&h.origin!=="http://__HOST__"))return reply(403,{error:"Kun på hjemmenetværket"});
const dir="__DATA__/familie-fotos-v1/";
const items=flow.get("photos"),own=(k)=>typeof k==="string"&&/^(__KEY0__|__KEY1__|__KEY2__|__KEY3__|b[a-f0-9]{10,24})$/.test(k);
if(!items)return reply(503,{error:"Billeder indlæses"});
if(r.method==="GET"){
 const k=r.query.id;
 if(k===undefined)return reply(200,{items:items});
 if(!own(k)||!items[k])return reply(404,{error:"Billedet findes ikke"});
 msg.filename=dir+k+".jpg";msg.photoRead=true;
 if(ip==="__DISPLAY__")node.status({fill:"green",shape:"dot",text:"Nest Hub · "+new Date().toISOString()});
 return [null,msg,null,null]
}
const a=msg.payload;
if(!/^application\/json\b/i.test(h["content-type"]||"")||!a||typeof a!=="object")return reply(400,{error:"Ugyldigt format"});
if(flow.get("photoSaving"))return reply(409,{error:"Et andet billede gemmes. Prøv igen."});
const k=a.action==="add"&&a.id==="baggrund"?"b"+Date.now().toString(16)+msg._msgid.replace(/[^0-9a-f]/g,"").slice(0,8):a.id;
if(!own(k))return reply(400,{error:"Ugyldigt valg"});
if((items[k]?items[k].v:0)!==a.rev)return reply(409,{error:"Billedet er ændret på en anden enhed. Åbn Billeder igen."});
msg.photoKey=k;msg.filename=dir+k+".jpg";
if(a.action==="remove"&&items[k]){
 msg.photoDelete=true;msg.payload="";flow.set("photoSaving",msg._msgid);return [null,null,null,msg]
}
if(a.action!=="add"||!(a.id==="baggrund"||["__KEY0__","__KEY1__","__KEY2__","__KEY3__"].indexOf(a.id)>=0)||typeof a.jpeg!=="string"||a.jpeg.length>800000||!a.jpeg.startsWith("/9j/"))return reply(400,{error:"Vælg en mindre billedfil"});
const data=Buffer.from(a.jpeg,"base64"),len=data.length;
if(len<100||len>600000||data[len-2]!==255||data[len-1]!==217)return reply(400,{error:"Billedet er ugyldigt"});
if(Object.keys(items).reduce((s,k)=>s+items[k].size,0)+len-(items[k]?items[k].size:0)>128*1024*1024)return reply(413,{error:"Billedmappen er fuld (128 MB). Fjern en baggrund først."});
flow.set("photoSaving",msg._msgid);
msg.photoSize=len;msg.payload=data;return [null,null,msg,null];
