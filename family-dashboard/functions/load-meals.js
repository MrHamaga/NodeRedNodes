function dateOK(s){
 if(typeof s!=="string"||!/^20\d\d-\d\d-\d\d$/.test(s))return false;
 const ms=Date.parse(s+"T00:00:00Z");
 return isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===s;
}
function valid(a){return a&&dateOK(a.date)&&Number.isSafeInteger(a.rev)&&a.rev>=0&&
 ["","__KEY0__","__KEY1__","__KEY2__","__KEY3__","takeaway","ude"].indexOf(a.cook)>=0&&
 typeof a.menu==="string"&&a.menu.length<=90&&!/[\x00-\x1f\x7f]/.test(a.menu)&&
 typeof a.home==="string"&&/^[012]{4}$/.test(a.home)}
try{
 let p={};
 if(msg.error&&msg.error.code!=="ENOENT")throw Error("Disk");
 let rows=String(msg.payload||"").split("\n");
 for(let i=0;i<rows.length;i++){
   if(!rows[i].trim())continue;
   let a=JSON.parse(rows[i]);
   if(!valid(a)||a.rev!==(p[a.date]?p[a.date].rev:0)+1)throw Error("Format");
   p[a.date]=a;
 }
 flow.set("dinners",p);flow.set("pending",0);flow.set("ready",true);
 node.status({fill:"green",shape:"dot",text:"Madplan klar"});
}catch(e){flow.set("ready",false);node.status({fill:"red",shape:"ring",text:"Tjek madplanens fil"})}
return;
