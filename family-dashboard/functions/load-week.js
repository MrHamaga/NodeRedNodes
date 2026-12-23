// @schedule
// @journal
try{
 if(msg.error&&msg.error.code!=="ENOENT")throw Error("Disk");
 const data={};
 for(const entry of journal("week")){
  if(!validSchedule(entry)||entry.rev!==(data[entry.key]||{rev:0}).rev+1)throw Error("Format");
  data[entry.key]=entry;
 }
 flow.set("weekData",data);flow.set("weekPending",0);
 journalStatus("Ugeplan");
}catch(e){flow.set("weekData",null);node.status({fill:"red",shape:"ring",text:"Tjek ugefilen"})}
