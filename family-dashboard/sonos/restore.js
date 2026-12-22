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

if (global.get("wakeUpReady") === true) return null;
try {
    const last = JSON.parse(msg.payload.trim().split("\n").pop());
    if (!["start","pause"].includes(last.mode) || !Array.isArray(last.zones) ||
        !last.zones.every(z => typeof z === "string" && z.trim())) throw Error("Invalid settings");
    const plan=schedule(last.plan);
    if (!plan) throw Error("Invalid room schedule");
    global.set("wakeUpPlan",plan);
    global.set("wakeUpZones", JSON.stringify(Array.from(new Set(last.zones))));
    global.set("wakeUpMode", last.mode);
    global.set("wakeUpStation", ["auto","diciembre","p6"].concat(Object.keys(presets)).includes(last.station) ? last.station : "auto");
    if(last.extra!==undefined&&!validExtra(last.extra))throw Error("Invalid Sonos settings");
    global.set("wakeUpExtra",last.extra||extra());
    resumeIfDue(new Date());
    global.set("wakeUpReady", true);
} catch (err) {
    node.error("Could not load wake-up settings. Morning radio blocked: " + err.message, msg);
}
return null;
