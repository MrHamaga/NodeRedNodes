// @schedule
try{
 if(msg.error&&msg.error.code!=="ENOENT")throw Error("Disk");
 const data={};
 for(const line of String(msg.payload||"").split("\n")){
  if(!line.trim())continue;
  const entry=JSON.parse(line);
  if(!validSchedule(entry)||entry.rev!==(data[entry.key]||{rev:0}).rev+1)throw Error("Format");
  data[entry.key]=entry;
 }
 flow.set("weekData",data);flow.set("weekPending",0);
 node.status({fill:"green",shape:"dot",text:"Ugeplan klar"});
}catch(e){flow.set("weekData",null);node.status({fill:"red",shape:"ring",text:"Tjek ugefilen"})}
