try{
 const cache=JSON.parse(String(msg.payload));
 let count=0;
 for(const source of ["Lidl","Netto","Madpris"]){
  const feed=cache[source];
  if(!feed||!feed.at)continue;
  if(!Number.isSafeInteger(feed.at)||!Array.isArray(feed.items)||feed.items.length>250)throw Error();
  for(const x of feed.items){
   if(!["Lidl","Netto"].includes(x.store)||typeof x.key!=="string"||typeof x.name!=="string"||
    !Number.isSafeInteger(x.price)||x.price<1||!Number.isSafeInteger(x.size)||x.size<1||
    (source==="Madpris"?typeof x.seen!=="string"||x.offer:
      x.store!==source||typeof x.start!=="string"||typeof x.end!=="string"))throw Error();
   count++
  }
 }
 flow.set("market",cache);
 node.status({fill:count?"green":"yellow",shape:"dot",text:count+" priser"})
}catch(e){
 node.status({fill:"red",shape:"ring",text:"Priser kunne ikke læses"})
}
