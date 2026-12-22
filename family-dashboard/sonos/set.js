const presets={"s45455":"DR P6 Beat","s330679":"Diciembre Stereo","s24861":"DR P3","s37309":"DR P4 København","s216726":"myROCK","s209245":"Rockkanalen"};
function extra(){return global.get("wakeUpExtra")||{"skip":"","back":"","enabled":true,"artists":[],"favs":[],"lists":[["",""],["",""],["",""],["",""]]};}
function day(d){return [d.getFullYear(),("0"+(1+d.getMonth())).slice(-2),("0"+d.getDate()).slice(-2)].join("-")}
function validExtra(e){
    function date(s){return s==="" || (typeof s==="string" && /^20\d\d-\d\d-\d\d$/.test(s) && day(new Date(s+"T12:00:00"))===s)}
    function name(s){return typeof s==="string" && s.length<=90 && !/[\x00-\x1f]/.test(s)}
    return !!e && Object.keys(e).sort().join()==="artists,back,enabled,favs,lists,skip" &&
        date(e.skip)&&date(e.back)&&typeof e.enabled==="boolean"&&
        Array.isArray(e.artists)&&e.artists.length<=100&&e.artists.every(s=>name(s)&&s.trim()&&!s.includes(","))&&
        Array.isArray(e.favs)&&e.favs.length<=6&&new Set(e.favs).size===e.favs.length&&e.favs.every(id=>Object.keys(presets).includes(id))&&
        Array.isArray(e.lists)&&e.lists.length===4&&e.lists.every(row=>{
            const legacy=Array.isArray(row)&&row.length===2&&typeof row[0]==="string";
            if(legacy&&row[1]==="")return name(row[0]);
            const items=legacy?[row]:row;
            return Array.isArray(items)&&items.length<=20&&
                items.every(x=>Array.isArray(x)&&x.length===2&&name(x[0])&&
                    typeof x[1]==="string"&&/^[A-Za-z0-9]{22}$/.test(x[1]))&&
                new Set(items.map(x=>x[1])).size===items.length;
        });
}
function resumeIfDue(now){
 const e=extra();
 if (e.back && day(now)>=e.back && global.get("wakeUpMode")==="pause") {
    global.set("wakeUpMode","start");
    global.set("wakeUpExtra",Object.assign({},e,{back:""}));
 }
}
function schedule(raw) {
    const rooms=["__ROOM0__","__ROOM1__","__ROOM2__","__ROOM3__","__ROOM4__","__ROOM5__","__ROOM6__"];
    const valid=t=>typeof t==="string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
    if (raw!==undefined && (!raw || typeof raw!=="object" || Array.isArray(raw) || Object.keys(raw).length!==rooms.length)) return null;
    const plan={};
    for (const name of rooms) {
        const r=raw===undefined?{start:"07:15",stop:"08:30",volume:12}:raw[name];
        if (!r || !valid(r.start) || !valid(r.stop) || r.start>=r.stop ||
            !Number.isInteger(r.volume) || r.volume<0 || r.volume>100) return null;
        plan[name]={start:r.start,stop:r.stop,volume:r.volume};
    }
    const a=plan[rooms[0]],b=plan[rooms[1]];
    return a.start===b.start && a.stop===b.stop ? plan : null;
}
if (!global.get("wakeUpReady") || !["start","pause"].includes(msg.payload.mode)) {
    node.error("Cannot set wake-up mode",msg); return null;
}
function radioSettings() {
    const mode=global.get("wakeUpMode"), station=global.get("wakeUpStation") || "auto";
    const zones=JSON.parse(global.get("wakeUpZones"));
    const plan=schedule(global.get("wakeUpPlan"));
    return {mode:mode,station:station,zones:zones,plan:plan,extra:extra(),rev:JSON.stringify([mode,station,zones,plan,extra()])};
}
function allowedDashboard(req) {
    const h=req.headers,ip=(req.socket.remoteAddress || "").replace(/^::ffff:/,"");
    return /^__NETWORK__\d{1,3}$/.test(ip) && h.host==="__HOST__" &&
      h["x-familie"]==="1" && (!h.origin || h.origin==="http://__HOST__");
}
if (msg.req && msg.req.query && msg.req.query.radio==="1") {
    const body=msg.payload;
    function reply(code,value){msg.statusCode=code;msg.payload=value;return [msg,null];}
    msg.headers={"Cache-Control":"no-store"};
    if (!allowedDashboard(msg.req)) return reply(403,{error:"Kun på hjemmenetværket"});
    if (!/^application\/json\b/i.test(msg.req.headers["content-type"]||"") ||
        !["auto","diciembre","p6"].concat(Object.keys(presets)).includes(body.station)) return reply(400,{error:"Ugyldig station"});
    if (flow.get("radioPending")) return reply(503,{error:"Vent et øjeblik"});
    const current=radioSettings();
    if (body.rev!==current.rev) return reply(409,current);
    // Older dashboards omit zones. Save the household in one record.
    const known=["__ROOM0__","__ROOM1__","__ROOM2__","__ROOM3__","__ROOM4__","__ROOM5__","__ROOM6__"];
    let zones=current.zones;
    if (body.zones!==undefined) {
        const requested=body.zones;
        if (!Array.isArray(requested) || requested.length>known.length ||
            !requested.every(z=>known.includes(z)) || new Set(requested).size!==requested.length ||
            requested.includes(known[0])!==requested.includes(known[1]))
            return reply(400,{error:"Ugyldigt rumvalg"});
        zones=current.zones.filter(z=>requested.includes(z)).concat(requested.filter(z=>!current.zones.includes(z)));
    }
    const next=body.plan===undefined?current.plan:schedule(body.plan);
    if(!next)return reply(400,{error:"Kontrollér tider og lydstyrke"});
    const extras=body.extra===undefined?current.extra:body.extra;
    if(!validExtra(extras)||body.extra!==undefined&&extras.lists.some(row=>typeof row[0]==="string"))return reply(400,{error:"Ugyldige Sonos-indstillinger"});
    const clean=Object.assign({},extras,{back:body.mode==="pause"?extras.back:""});
    if(clean.back && clean.back<=day(new Date()))return reply(400,{error:"Vælg en fremtidig dato"});
    if (body.mode===current.mode && body.station===current.station &&
        JSON.stringify(clean)===JSON.stringify(current.extra) &&
        JSON.stringify(next)===JSON.stringify(current.plan) &&
        JSON.stringify(zones)===JSON.stringify(current.zones)) return reply(200,current);
    flow.set("radioPending",msg._msgid);
    msg.radioSave={mode:body.mode,station:body.station,zones:zones,plan:next,extra:clean};
    msg.payload=JSON.stringify(msg.radioSave);
    return [null,msg];
}
global.set("wakeUpMode",msg.payload.mode);
global.set("wakeUpExtra",Object.assign({},extra(),{back:""}));
const record = {payload:{mode:global.get("wakeUpMode"),station:global.get("wakeUpStation") || "auto",zones:JSON.parse(global.get("wakeUpZones")),plan:schedule(global.get("wakeUpPlan")),extra:extra()}};
return [msg,record];
