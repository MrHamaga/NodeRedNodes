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
const S=global.get("sonos"),req=msg.req,h=req.headers;
const known=["__ROOM0__","__ROOM1__","__ROOM2__","__ROOM3__","__ROOM4__","__ROOM5__","__ROOM6__"];
const body=msg.payload||{};
msg.headers={"Cache-Control":"no-store"};
function result(code,payload){msg.statusCode=code;msg.payload=payload;return [msg,null]}
const ip=(req.socket.remoteAddress||"").replace(/^::ffff:/,"");
if(!/^__NETWORK__\d{1,3}$/.test(ip)||h.host!=="__HOST__"||h["x-familie"]!=="1"||
   h.origin&&h.origin!=="http://__HOST__")return result(403,{error:"Kun på hjemmenetværket"});
const isGet=req.method==="GET";
if(!isGet&&(req.method!=="POST"||!/^application\/json\b/i.test(h["content-type"]||"")))return result(400,{error:"Ugyldig anmodning"});
if(!global.get("wakeUpReady"))return result(503,{error:"Afventer indstillinger"});
const problem=m=>{throw Error(m)};
let step="find gruppen";
function feedback(err){
 const message=String(err && (err.error||err.message)||"");
 const match=message.match(/<errorCode>(\d{3,5})<\/errorCode>/i);
 const fault=err&&err.detail&&err.detail.UPnPError;
 const code=fault&&String(fault.errorCode);
 const status=Number(err && err.statusCode);
 const detail=match?"UPnP "+match[1]:code&&/^[0-9]{3,5}$/.test(code)?"UPnP "+code:message==="timeout"?"tidsgrænse":status>=400&&status<600?"HTTP "+status:"";
 const hint=step==="tilføj playliste"?"Tjek link og Spotify-adgang i Sonos.":step==="find gruppen"?"Hent rummene igen.":"Kontrollér Sonos-køen inden et nyt forsøg.";
 node.warn("Spotify: "+step+(detail?" ("+detail+")":"")+" kunne ikke bekræftes");
 return "Spotify · "+step+(detail?" ("+detail+")":"")+" kunne ikke bekræftes. "+hint;
}
async function call(p,method,...args){
 let timer;
 try{
    const timeout=new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error("timeout")),method==="AddURIToQueue"?20000:method==="playTuneinRadio"?11000:3100)});
    const v=await Promise.race([p[method](...args),timeout]);
    if(v&&v.message)problem("Sonos");
    return v;
 }finally{clearTimeout(timer)}
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function topology(){
 const roster=global.get("sonosMonitorRoster");
 if(!roster||Date.now()-roster.at>90000)problem("discovery");
 let groups;
 for(const id of Object.keys(roster.rooms).slice(0,2)){
    try{groups=await call(new S.Sonos(roster.rooms[id].ip),"getAllGroups");if(groups&&groups.length)break}catch(_){}
 }
 if(!groups||!groups.length)problem("offline");
 const seen=new Set();
 return groups.map(g=>{
    const members=[].concat(g.ZoneGroupMember).map(m=>{
       const a=/^http:\/\/(__NETWORK__\d{1,3}):1400\//.exec(m.Location);
       if(!m.UUID||!m.ZoneName||!a||seen.has(m.ZoneName))problem("topology");
       seen.add(m.ZoneName);
       return {name:m.ZoneName,id:m.UUID,p:new S.Sonos(a[1],1400)};
    });
    const leader=members.find(m=>m.id===g.Coordinator);
    if(!leader)problem("coordinator");
    return {key:JSON.stringify([g.ID,g.Coordinator,members.map(m=>m.id).sort()]),members,leader,p:leader.p};
 });
}
async function actions(p){
 const info=await call(p.avTransportService(),"GetCurrentTransportActions");
 return String(info.Actions||"").toLowerCase().split(",").map(x=>x.trim());
}
const read=(p,m)=>call(p,m).catch(()=>null);
const position=t=>t&&Number.isInteger(t.queuePosition)?t.queuePosition:null;
function coverId(g,track){
 // Only use Sonos' own artwork path on the discovered group coordinator.
 const path=track&&track.albumArtURI;
 if(typeof path!=="string"||path.length>4096||!/^\/getaa\?[^\s#\\]+$/.test(path)||
    !/^__NETWORK__\d{1,3}$/.test(g.p.host))return null;
 const url="http://"+g.p.host+":1400"+path;
 const covers=context.get("covers")||[];
 const existing=covers.find(c=>c.url===url);
 if(existing){
    existing.at=Date.now();
    return existing.id;
 }
 const id=Date.now().toString(36)+"-"+(context.get("coverSeq")||0);
 context.set("coverSeq",(context.get("coverSeq")||0)+1);
 covers.push({url,id,at:Date.now()});
 context.set("covers",covers.sort((a,b)=>b.at-a.at).slice(0,16));
 return id;
}
// Resolve only recent Sonos metadata. Never accept a lookup URL or search terms from the display.
function lyricsId(artist,title,duration){
 if(!artist||!title)return null;
 const now=Date.now(),songs=(context.get("songs")||[]).filter(s=>now-s.at<60000);
 const found=songs.find(s=>s.artist===artist&&s.title===title&&s.duration===duration);
 if(found){found.at=now;context.set("songs",songs);return found.id}
 const id=now.toString(36)+"-"+(context.get("songSeq")||0);
 context.set("songSeq",(context.get("songSeq")||0)+1);
 songs.push({artist,title,duration,id,at:now});
 context.set("songs",songs.sort((a,b)=>b.at-a.at).slice(0,32));
 return id;
}
async function view(g){
 const rooms=await Promise.all(g.members.map(async m=>{
    const [volume,mute]=await Promise.all([read(m.p,"getVolume"),read(m.p,"getMuted")]);
    return {name:m.name,volume:typeof volume==="number"?volume:null,mute:typeof mute==="boolean"?mute:null};
 }));
 const [state,{track,sampledAt},act]=await Promise.all([read(g.p,"getCurrentState"),
   read(g.p,"currentTrack").then(track=>({track,sampledAt:Date.now()})),actions(g.p).catch(()=>[])]);
 const clean=x=>typeof x==="string"&&!/^(https?:|x-|file:)/i.test(x)?x.slice(0,130):"";
 const artist=clean(track&&track.artist),title=clean(track&&track.title);
 const duration=track&&Number.isFinite(track.duration)&&track.duration>0?track.duration:null;
 const elapsed=track&&Number.isFinite(track.position)&&track.position>=0?track.position:null;
 return {key:g.key,rooms,state,artist,title,duration,elapsed,sampledAt,
    lyricsId:["playing","paused"].includes(state)?lyricsId(artist,title,duration):null,
    cover:["playing","paused"].includes(state)?coverId(g,track):null,
    position:position(track),play:state==="paused"&&act.includes("play"),
    pause:state==="playing"&&act.includes("pause"),next:state==="playing"&&act.includes("next"),
    stop:act.includes("stop")&&["playing","paused"].includes(state)};
}
async function overview(){
 const list=await topology(),groups=[];
 for(let i=0;i<list.length;i+=3)groups.push(...await Promise.all(list.slice(i,i+3).map(view)));
 const d=new Date();d.setDate(d.getDate()+1);
 return {groups,tomorrow:day(d),today:day(new Date()),missing:known.filter(n=>!groups.some(g=>g.rooms.some(r=>r.name===n)))};
}
const now=Date.now();
if(isGet){
 if(req.query&&req.query.lyrics!==undefined){
   const song=(context.get("songs")||[]).find(s=>s.id===req.query.lyrics&&now-s.at<60000);
   if(!song)return result(404,{error:"Nummeret er udløbet"});
   msg.lyricsSong=song;
   msg.url="https://lrclib.net/api/search?track_name="+encodeURIComponent(song.title)+"&artist_name="+encodeURIComponent(song.artist);
   msg.followRedirects=false;
   msg.requestTimeout=9000;
   msg.headers={Accept:"application/json","User-Agent":"FamilieDashboard/1.0"};
   delete msg.payload;
   return [null,null,msg];
 }
 if(req.query&&req.query.cover!==undefined){
   const entry=(context.get("covers")||[]).find(c=>c.id===req.query.cover&&now-c.at<60000);
   if(!entry)return result(404,{error:"Intet omslag"});
   msg.url=entry.url;
   msg.followRedirects=false;
   msg.headers={Accept:"image/jpeg, image/png, image/webp"};
   return [null,null,msg];
 }
 let cache=context.get("cache");
 if(!cache||now-cache.at>(req.query&&req.query.sync==="1"?2000:8000)){
   cache={at:now,task:overview()};context.set("cache",cache);
 }
 cache.task.then(v=>node.send(result(200,{...v,serverTime:Date.now()})),()=>node.send(result(503,{error:"Kan ikke hente Sonos. Prøv igen."})));
 return null;
}
const fail=(code,error)=>result(code,{error});
const action=body.action;
if(!["morning","all","stop","volume","mute","list","radio","play","pause","next","groupVolume"].includes(action))return fail(400,"Ukendt handling");
if(context.get("busy"))return fail(409,"Vent på den igangværende handling.");
if(action==="morning"){
 if(global.get("wakeUpMode")!=="start")return fail(409,"Ferietilstand er aktiv.");
 if(!JSON.parse(global.get("wakeUpZones")).length)return fail(409,"Vælg først rum til morgenradio.");
 if(now-(context.get("startAt")||0)<45000)return fail(409,"Morgenradio er allerede ved at starte.");
 context.set("startAt",now);context.set("cache",null);
 return [result(202,{note:"Start sendt. Kontrollér rummene om lidt."})[0],{payload:now,topic:"Sonos panel"}];
}
if(action==="all"){
 global.set("panelStopMark",now);
 context.set("startAt",0);
}
const e=extra();
function isSaved(person,id){
 if(!Number.isInteger(person)||person<0||person>=e.lists.length||typeof id!=="string"||!id)return false;
 const row=e.lists[person];
 return (typeof row[0]==="string"?[row]:row).some(pair=>pair[1]===id);
}
if(action==="volume"&&(!Number.isInteger(body.value)||body.value<0||body.value>100) ||
   action==="groupVolume"&&(![-2,2].includes(body.value)||!body.previous||typeof body.previous!=="object"||Array.isArray(body.previous)) ||
   action==="mute"&&typeof body.value!=="boolean" ||
   action==="radio"&&!e.favs.includes(body.value) ||
   action==="list"&&!isSaved(body.value,body.id))
    return fail(400,"Kontrollér dit valg.");
async function checkGroup(g){
 const fresh=(await call(g.p,"getAllGroups")).find(x=>x.Coordinator===g.leader.id);
 if(!fresh||JSON.stringify([fresh.ID,fresh.Coordinator,[].concat(fresh.ZoneGroupMember).map(m=>m.UUID).sort()])!==g.key)problem("changed");
}
async function stop(g){
 if(!["playing","paused"].includes(await call(g.p,"getCurrentState"))||!(await actions(g.p)).includes("stop"))return "skip";
 await checkGroup(g);
 if(await call(g.p,"stop")!==true)problem("stop");
 for(let i=0;i<3;i++){
    if(i)await wait(300);
    if(["stopped","no_media"].includes(await call(g.p,"getCurrentState")))return "ok";
 }
 problem("stop");
}
async function transport(g){
 const expected=action==="play"?"paused":"playing";
 const [state,allowed]=await Promise.all([call(g.p,"getCurrentState"),actions(g.p)]);
 if(state!==expected||!allowed.includes(action))problem("changed");
 const before=action==="next"?await call(g.p,"currentTrack"):null;
 if(action==="next"&&(!before||position(before)!==body.position))problem("changed");
 await checkGroup(g);
 if(await call(g.p,action)!==true)problem("transport");
 for(let i=0;i<8;i++){
    if(i)await wait(300);
    if(await call(g.p,"getCurrentState")!==(action==="pause"?"paused":"playing"))continue;
    if(action!=="next")return "Opdateret";
    const after=await read(g.p,"currentTrack");
    if(after&&(position(after)!==position(before)||after.uri!==before.uri||after.title!==before.title))return "Næste nummer";
 }
 problem("verification");
}
async function adjustGroup(g){
 const levels=await Promise.all(g.members.map(m=>call(m.p,"getVolume")));
 const next=levels.map((level,i)=>{
    if(!Number.isInteger(level)||level<0||level>100||level!==body.previous[g.members[i].name])problem("changed");
    if(body.value>0&&level>=40)problem("changed");
    return Math.max(0,Math.min(body.value>0?40:100,level+body.value));
 });
 await checkGroup(g);
 // Wait for every room, even if one speaker fails, before releasing the lock.
 const results=await Promise.all(g.members.map(async(m,i)=>{
    if(next[i]===levels[i])return true;
    await call(m.p,"setVolume",next[i]);
    return await call(m.p,"getVolume")===next[i];
 }).map(task=>task.catch(()=>false)));
 if(!results.every(Boolean))problem("verification");
 return "Lydstyrke ændret";
}
async function startPlaylist(g,id){
 const queue="x-rincon-queue:"+g.leader.id+"#0";
 const media=()=>call(g.p.avTransportService(),"GetMediaInfo");
 const selectQueue=()=>call(g.p,"setAVTransportURI",{uri:queue,metadata:"",onlySetUri:true});
 // Spotify Connect controls the virtual input's mode. Select the local queue
 // without playing it, then read the queue's own mode before appending.
 step="kontrollér lydkilde";
 const current=await media();
 const takeover=/^x-sonos-vli:/i.test(current.CurrentURI)&&
    /spotify/i.test(current.CurrentURI+" "+current.CurrentURIMetaData);
 async function checkSource(){
    if(takeover&&(await media()).CurrentURI!==queue)problem("changed");
 }
 if(takeover){
    step="skift fra Spotify til Sonos-køen";
    await checkGroup(g);
    await selectQueue();
    for(let i=0;i<8;i++){
       if(i)await wait(300);
       if((await media()).CurrentURI===queue)break;
       if(i===7)problem("source");
    }
    await checkGroup(g);
 }
 // Sonos interleaves additions in shuffle mode. Only remove a verified prefix
 // after adding in sequential mode, and undo the mode change on failure.
 step="kontrollér afspilningstilstand";
 const previous=await call(g.p,"getPlayMode");
 const shuffled=typeof previous==="string"&&previous.startsWith("SHUFFLE");
 let restore=shuffled;
 try{
    if(shuffled){
       await call(g.p,"setPlayMode","NORMAL");
       if(await call(g.p,"getPlayMode")!=="NORMAL")problem("shuffle");
    }
    const count=await replacePlaylist(g,id,checkSource);
    step="vælg kø";
    if(takeover)await checkSource();
    else await selectQueue();
    step="slå blandet afspilning til";
    await call(g.p,"setPlayMode","SHUFFLE_NOREPEAT");
    if(await call(g.p,"getPlayMode")!=="SHUFFLE_NOREPEAT")problem("shuffle");
    restore=false;
    // Shuffle can renumber the queue. Seek against the final ordering.
    step="vælg et tilfældigt nummer";
    const track=1+Math.floor(Math.random()*count);
    if(await call(g.p,"selectTrack",track)!==true)problem("seek");
    await checkGroup(g);
    await checkSource();
    step="start afspilning";
    if(await call(g.p,"play")!==true)problem("play");
    step="bekræft afspilning";
    return {track,count};
 }finally{
    if(restore){
       try{
          await checkGroup(g);
          await checkSource();
          if(await call(g.p,"getPlayMode")==="NORMAL")await call(g.p,"setPlayMode",previous);
       }catch(_){node.warn("Kontrollér Sonos-afspilningstilstand")}
    }
 }
}
async function replacePlaylist(g,id,checkSource){
 async function inspectQueue(){
    const q=await call(g.p.contentDirectoryService(),"Browse",{
      ObjectID:"Q:0",BrowseFlag:"BrowseDirectChildren",Filter:"*",StartingIndex:0,RequestedCount:1,SortCriteria:""
    });
    const size=Number(q.TotalMatches);
    if(!Number.isSafeInteger(size)||size<0)problem("queue");
    return {size,version:Number(q.UpdateID)};
 }
 step="kontrollér køen";
 const prior=await inspectQueue();
 await checkGroup(g);
 await checkSource();
 // Spotify container on the selected group coordinator.
 const item="1006206cspotify%3aplaylist%3a"+id;
 const meta='<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" xmlns:r="urn:schemas-rinconnetworks-com:metadata-1-0/" xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/"><item id="'+item+'" parentID="-1" restricted="true"><dc:title></dc:title><upnp:class>object.container.playlistContainer</upnp:class><desc id="cdudn" nameSpace="urn:schemas-rinconnetworks-com:metadata-1-0/">SA_RINCON3079_X_#Svc3079-0-Token</desc></item></DIDL-Lite>';
 step="tilføj playliste";
 const added=await call(g.p.avTransportService(),"AddURIToQueue",{
   InstanceID:0,EnqueuedURI:S.Helpers.EncodeXml("x-rincon-cpcontainer:"+item),
   EnqueuedURIMetaData:S.Helpers.EncodeXml(meta),DesiredFirstTrackNumberEnqueued:0,EnqueueAsNext:0
 });
 step="kontrollér nye numre";
 // Add first so a rejected or empty playlist leaves the previous queue intact.
 const first=Number(added.FirstTrackNumberEnqueued);
 const count=Number(added.NumTracksAdded);
 const total=Number(added.NewQueueLength);
 if(!Number.isSafeInteger(first)||first<1||!Number.isSafeInteger(count)||count<1||
    first!==prior.size+1||prior.size+count!==total)problem("queue");
 const av=g.p.avTransportService();
 await checkGroup(g);
 if(first>1){
    step="erstat køen";
    const {size,version}=await inspectQueue();
    if(size!==total||!Number.isSafeInteger(version)||version<=0)problem("queue");
    if((await call(g.p,"getPlayMode")).startsWith("SHUFFLE"))problem("shuffle");
    await checkSource();
    await call(av,"RemoveTrackRangeFromQueue",{
      InstanceID:0,UpdateID:version,StartingIndex:1,NumberOfTracks:first-1
    });
 }
 if((await inspectQueue()).size!==count)problem("queue");
 await checkGroup(g);
 return count;
}
async function run(){
 const gs=await topology();
 if(action==="all"){
   const outcomes=await Promise.all(gs.map(g=>stop(g).catch(()=>"failed")));
   const count=k=>outcomes.filter(x=>x===k).length;
   return "Stoppet: "+count("ok")+" · Sprunget over: "+count("skip")+" · Ubekræftet: "+count("failed");
 }
 const g=gs.find(g=>g.key===body.key);
 if(!g)problem("changed");
 const target=g.members.find(m=>m.name===body.room);
 if(!target)problem("changed");
 if(["play","pause","next"].includes(action))return await transport(g);
 if(action==="groupVolume")return await adjustGroup(g);
 if(action==="stop")return await stop(g)==="ok"?"Stoppet":"Stop er ikke tilgængeligt.";
 if(action==="volume"||action==="mute"){
    const method=action==="volume"?"Volume":"Muted";
    const current=await call(target.p,"get"+method);
    if(current===body.value)return "Allerede indstillet";
    if(current!==body.previous)problem("changed");
    await call(target.p,"set"+method,body.value);
    if(await call(target.p,"get"+method)!==body.value)problem("verification");
    return "Opdateret";
 }
 await checkGroup(g);
 let started;
 if(action==="radio")await call(g.p,"playTuneinRadio",body.value,presets[body.value]);
 else started=await startPlaylist(g,body.id);
 for(let i=0;i<(action==="list"?10:5);i++){
    await wait(800);
    if(await call(g.p,"getCurrentState")!=="playing")continue;
    const av=g.p.avTransportService();
    const media=await call(av,"GetMediaInfo");
    const uri=decodeURIComponent(media.CurrentURI||"");
    if(action==="list"){
       const pos=await call(av,"GetPositionInfo");
       if(uri==="x-rincon-queue:"+g.leader.id+"#0"&&Number(pos.Track)===started.track&&
          Number(media.NrTracks)===started.count&&await call(g.p,"getPlayMode")==="SHUFFLE_NOREPEAT")
          return "Spotify spiller i blandet rækkefølge";
    }else if(uri.indexOf("x-sonosapi-stream:"+body.value+"?")===0)return "Radioen spiller";
 }
 if(action==="list")problem("verification");
 return "Sendt. Kilden kunne ikke bekræftes.";
}
context.set("busy",true);
function done(reply){context.set("busy",false);context.set("cache",null);node.send(reply)}
run().then(note=>done(result(200,{note})),err=>done(fail(err.message==="changed"?409:503,
 err.message==="changed"?"Sonos har ændret sig. Kontrollér rum og afspilning.":action==="list"?feedback(err):"Handlingen kunne ikke bekræftes. Tjek status.")));
return null;
