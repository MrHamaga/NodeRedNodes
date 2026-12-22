const profiles=["__KEY0__","__KEY1__","__KEY2__","__KEY3__"];
function mondayOK(date){
 return typeof date==="string"&&/^20\d\d-\d\d-\d\d$/.test(date)&&new Date(date).getUTCDay()===1&&new Date(date).toISOString().slice(0,10)===date
}
function validSchedule(entry){
 if(!entry||!Number.isSafeInteger(entry.rev)||entry.rev<1||!Array.isArray(entry.items))return false;
 if(entry.kind==="taste")return profiles.some(k=>entry.key==="taste:"+k)&&
  entry.items.length===3&&entry.items.every(s=>typeof s==="string"&&s.length<=240&&!/[\x00-\x1f\x7f]/.test(s));
 if(entry.kind==="strategy")return entry.key==="plan:settings"&&entry.items.length===3&&
  ["balance","saving","green"].includes(entry.items[0])&&[15,20,25,30,35,40].includes(entry.items[1])&&typeof entry.items[2]==="boolean";
 if(entry.kind==="checks")return mondayOK(entry.key)&&entry.items.length<=1000&&
  entry.items.every(s=>typeof s==="string"&&s.length<=4096);
 const time=s=>typeof s==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
 return entry.kind==="routine"&&profiles.includes(entry.key)&&entry.items.length<=40&&entry.items.every(a=>
  a&&Number.isInteger(a.day)&&a.day>=0&&a.day<7&&typeof a.name==="string"&&a.name.trim()&&
  a.name.length<=60&&!/[\x00-\x1f\x7f]/.test(a.name)&&typeof a.skip==="boolean"&&
  ((!a.start&&!a.end&&a.start===""&&a.end==="")||(time(a.start)&&(a.end===""||time(a.end)&&a.end>a.start))))
}
