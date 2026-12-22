let recipe;
try{recipe=JSON.parse(String(msg.payload)).recipe}catch(e){}
msg.statusCode=recipe?200:422;
msg.payload=recipe?{recipe}:{error:"Kunne ikke læse opskriften. Tjek linket, eller indtast retten selv."};
return msg;
