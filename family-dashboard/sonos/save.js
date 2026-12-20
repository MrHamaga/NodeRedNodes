if (!msg.radioSave || !msg.res || flow.get("radioPending")!==msg._msgid) return null;
flow.set("radioPending",null);
if (msg.error) {
    msg.statusCode=503; msg.payload={error:"Kunne ikke gemme på Pi"}; return msg;
}
global.set("wakeUpMode",msg.radioSave.mode);
global.set("wakeUpStation",msg.radioSave.station);
global.set("wakeUpZones",JSON.stringify(msg.radioSave.zones));
global.set("wakeUpPlan",msg.radioSave.plan);
global.set("wakeUpExtra",msg.radioSave.extra);
msg.statusCode=200;
msg.payload=msg.radioSave;
msg.payload.rev=JSON.stringify([msg.payload.mode,msg.payload.station,msg.payload.zones,msg.payload.plan,msg.payload.extra]);
return msg;
