if(!msg.req&&msg.topic==="device-tick")return;
try{
 const data=JSON.parse(msg.payload);
 if(data.denied===true){
  msg.statusCode=403;
  msg.payload={error:"Afvist"};
  return msg
 }
 if(!data.ok)throw Error();
 msg.statusCode=200;
 msg.payload=data
}catch(err){
 msg.statusCode=503;
 msg.payload={error:"Kunne ikke få svar fra Hue"}
}
return msg;
