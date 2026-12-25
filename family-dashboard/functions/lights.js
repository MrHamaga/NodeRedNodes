const r=msg.req,h=r.headers,ip=(r.socket.remoteAddress||"").replace(/^::ffff:/,"");
function reject(status){
 msg.statusCode=status;
 msg.payload={error:"Afvist"};
 return [msg,null]
}
if(!/^__NETWORK__\d{1,3}$/.test(ip)||h.host!=="__HOST__"||h["x-familie"]!=="1"||
 (h.origin&&h.origin!=="http://__HOST__"))return reject(403);
if(r.method==="GET")msg.payload=r.query&&r.query.devices==="1"?"devices":"status";
else{
 const p=msg.payload;
 if(r.method!=="POST"||!/^application\/json(?:;|$)/i.test(h["content-type"]||"")||
    !p||typeof p!=="object"||Array.isArray(p))return reject(400);
 const action=p.action,value=p.value,fields=Object.keys(p);
 if(fields.includes("device")){
  // Render only known commands, lowercase hex and bounded integers into argv.
  if(typeof p.device!=="string"||!/^[a-f0-9]{24}$/.test(p.device)||
     fields.some(k=>!["device","action","value","confirm"].includes(k)))return reject(400);
  const switching=["on","off"].includes(action),scheduled=["timer","dailyOn","dailyOff"].includes(action);
  const confirm=fields.includes("confirm");
  if(confirm&&(p.confirm!==true||!(switching||scheduled)))return reject(400);
  const words=["device",p.device,action];
  if(switching||action==="identify"){
   if(fields.includes("value"))return reject(400)
  }else if(action==="color"){
   if(typeof value!=="string"||!/^#[0-9a-f]{6}$/i.test(value)||value==="#000000")return reject(400);
   words.push(value.slice(1).toLowerCase())
  }else{
   if(!Number.isInteger(value))return reject(400);
   const valid=action==="brightness"&&value>=1&&value<=100||
    action==="white"&&value>=100&&value<=1000||
    scheduled&&(value===-1||(action==="timer"?value>=1&&value<=1440:value>=0&&value<=1439));
   if(!valid)return reject(400);
   words.push(String(value))
  }
  if(confirm)words.push("confirmed");
  msg.payload=words.join(" ")
 }else{
  if(fields.length!==2||!["dining","living","both"].includes(p.room)||
     (!["on","off","up","down","scene0","scene1","scene2","scene3","scene4"].includes(action)&&
      !(p.room!=="living"&&["danmark","redYellow","blueWhite","greenWhite","purple","warm","sunset"].includes(action))))
    return reject(400);
  msg.payload=p.room+" "+action
 }
}
return [null,msg];
