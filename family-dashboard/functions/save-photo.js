if(msg.photoRead){
 if(msg.error){msg.statusCode=404;msg.payload={error:"Billedet kunne ikke læses"};return msg}
 msg.headers={"Content-Type":"image/jpeg","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};return msg;
}
if(msg._msgid!==flow.get("photoSaving"))return;
flow.set("photoSaving",null);
if(msg.error){msg.statusCode=500;msg.payload={error:"Kunne ikke gemme på Pi"};return msg}
const items=flow.get("photos");
if(msg.photoDelete)delete items[msg.photoKey];else items[msg.photoKey]={v:Date.now(),size:msg.photoSize};
flow.set("photos",items);msg.statusCode=200;msg.payload={items:items,id:msg.photoKey};return msg;
