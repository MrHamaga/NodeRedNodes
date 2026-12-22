const profiles=["__KEY0__","__KEY1__","__KEY2__","__KEY3__"];
function mondayOK(date){
 return typeof date==="string"&&/^20\d\d-\d\d-\d\d$/.test(date)&&new Date(date).getUTCDay()===1&&new Date(date).toISOString().slice(0,10)===date
}
const shopSections=["Frugt og grønt","Brød","Kød og fisk","Mejeri og æg","Kolonial","Frost","Drikkevarer","Husholdning","Andet"];
const stapleUnits=["stk","g","kg","ml","dl","l","pakke","dåse","rulle"];
const validMoney=n=>n===null||Number.isSafeInteger(n)&&n>=0&&n<=100000000;
function validStaple(x){
 return x&&Number.isSafeInteger(x.id)&&x.id>0&&typeof x.name==="string"&&x.name.trim()&&
  x.name.length<=70&&!/[\x00-\x1f\x7f]/.test(x.name)&&Number.isSafeInteger(x.quantity)&&x.quantity>=1&&
  x.quantity<=10000&&stapleUnits.includes(x.unit)&&validMoney(x.price)&&typeof x.repeat==="boolean"&&
  (x.section===""||shopSections.includes(x.section))&&mondayOK(x.from)
}
function validBasket(entry){
 const key=s=>typeof s==="string"&&s.length>0&&s.length<=24576;
 const list=(a,test)=>Array.isArray(a)&&a.length<=1000&&a.every(test);
 return mondayOK(entry.key)&&list(entry.items,key)&&
  (entry.trip===undefined||typeof entry.trip==="string"&&/^20\d\d-\d\d-\d\d$/.test(entry.trip)&&
   Date.parse(entry.trip)>=Date.parse(entry.key)-7*86400000&&Date.parse(entry.trip)<=Date.parse(entry.key)+6*86400000&&
   new Date(entry.trip).toISOString().slice(0,10)===entry.trip)&&
  (entry.deals===undefined||typeof entry.deals==="boolean")&&
  (entry.stores===undefined||Array.isArray(entry.stores)&&entry.stores.length>=1&&entry.stores.length<=2&&
   entry.stores.every(k=>k==="Lidl"||k==="Netto")&&new Set(entry.stores).size===entry.stores.length)&&
  (entry.limit===undefined||validMoney(entry.limit))&&
  (entry.stock===undefined||list(entry.stock,key))&&
  (entry.extra===undefined||list(entry.extra,x=>Number.isSafeInteger(x)&&x>0))&&
  (entry.lines===undefined||list(entry.lines,x=>x&&key(x.id)&&validMoney(x.price)&&
    (x.snapshot===undefined||validMoney(x.snapshot))&&
    (x.store===undefined||["Lidl","Netto"].includes(x.store)&&x.price===null&&x.snapshot!=null&&
      validMoney(x.other)&&(x.other===null||x.other>=x.snapshot))&&
    (x.section===""||shopSections.includes(x.section))))
}
function validSchedule(entry){
 if(!entry||!Number.isSafeInteger(entry.rev)||entry.rev<1||!Array.isArray(entry.items))return false;
 if(entry.kind==="taste")return profiles.some(k=>entry.key==="taste:"+k)&&
  (entry.focus===undefined||["none","protein","light"].includes(entry.focus))&&
  (entry.wheat===undefined||typeof entry.wheat==="boolean")&&
  entry.items.length===3&&entry.items.every(s=>typeof s==="string"&&s.length<=240&&!/[\x00-\x1f\x7f]/.test(s));
 if(entry.kind==="strategy")return entry.key==="plan:settings"&&entry.items.length===3&&
  ["balance","saving","green"].includes(entry.items[0])&&[15,20,25,30,35,40].includes(entry.items[1])&&typeof entry.items[2]==="boolean";
 if(entry.kind==="pantry")return entry.key==="shop:pantry"&&validMoney(entry.limit)&&entry.items.length<=150&&
  entry.items.every(validStaple)&&new Set(entry.items.map(x=>x.id)).size===entry.items.length;
 if(entry.kind==="checks")return validBasket(entry);
 const time=s=>typeof s==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
 return entry.kind==="routine"&&profiles.includes(entry.key)&&entry.items.length<=40&&entry.items.every(a=>
  a&&Number.isInteger(a.day)&&a.day>=0&&a.day<7&&typeof a.name==="string"&&a.name.trim()&&
  a.name.length<=60&&!/[\x00-\x1f\x7f]/.test(a.name)&&typeof a.skip==="boolean"&&
  ((!a.start&&!a.end&&a.start===""&&a.end==="")||(time(a.start)&&(a.end===""||time(a.end)&&a.end>a.start))))
}
