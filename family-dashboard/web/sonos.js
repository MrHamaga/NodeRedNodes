(function(){
const $=id=>document.getElementById(id),panel=$("sonosPanel"),open=$("radioOpen"),radio=open.onclick;
const names=["__NAME0__","__NAME1__","__NAME2__","__NAME3__"],stations={"s45455":"DR P6 Beat","s330679":"Diciembre Stereo","s24861":"DR P3","s37309":"DR P4 København","s216726":"myROCK","s209245":"Rockkanalen"};
let cfg,live,active="sHome",serial=0,busy=false,confirmFn,dirty=false,drag=false,stamp=0;
// Home and the room panel share a display snapshot for this page only.
// Only a successful read in the current panel session can populate live.
let lastRooms,lastTime,settingsFailed=false;
const preferred=["__ROOM1__","__ROOM0__"];
const isPreferred=g=>g.rooms.length===2&&preferred.every(name=>g.rooms.some(r=>r.name===name));
let selected=null,returnTo=open,pending=0;
function add(parent,tag,txt,cls){
 const e=document.createElement(tag);e.className=cls||"";e.textContent=txt||"";parent.appendChild(e);return e;
}
function btn(parent,title,fn){const b=add(parent,"button",title);b.onclick=fn;return b}
function note(s){$("sNote").textContent=s||""}
const status=$("sStatus"),connection=add(status,"span");
const retry=btn(status,"Prøv igen",()=>{
 if(settingsFailed)loadSettings(serial);
 if(!live)refresh();
});
retry.id="sRetry";retry.hidden=true;
// Disable the mixer as a unit during a read. Toggling individual sliders makes
// the installed TV remote move its cursor away from the selected room.
const mixer=document.createElement("fieldset");
mixer.id="sMixer";
$("sGrid").before(mixer);mixer.append($("sGrid"));
function roomStatus(state){
 const loading=state==="loading",offline=state==="offline";
 status.dataset.state=state;
 connection.textContent=loading?(lastRooms?"Opdaterer…":"Forbinder til Sonos…"):
   offline?"Ingen forbindelse til Sonos":"Forbundet";
 if(lastRooms)connection.textContent+=(live?" · Opdateret ":" · Sidst opdateret ")+lastTime;
 mixer.disabled=!live;
 mixer.inert=offline;
 for(const el of $("sPlay").querySelectorAll("button,select"))el.disabled=!live;
 $("sGrid").setAttribute("aria-busy",String(loading));
 if(!lastRooms)$("sGrid").textContent=loading?"Henter rum…":"Kunne ikke hente rum.";
 hint();
}
function api(path,body,query=""){
 return new Promise((ok,fail)=>{
   const x=new XMLHttpRequest();
   x.open(body?"POST":"GET","/SmartSettings?"+path+"=1"+query);
   x.setRequestHeader("X-Familie","1");x.timeout=body?60000:22000;
   if(body)x.setRequestHeader("Content-Type","application/json");
   x.onloadend=()=>{
      let v={};try{v=JSON.parse(x.responseText)}catch(_){}
      if(x.status>=200&&x.status<300)return ok(v);
      fail(Error(x.status===409&&v.rev?"Ændret på en anden enhed. Åbn Sonos igen.":v.error||"Intet svar. Kontrollér status før du prøver igen."));
   };
   x.send(body?JSON.stringify(body):null);
 });
}
function hint(){
 const vacation=cfg&&cfg.mode==="pause";
 retry.hidden=status.dataset.state!=="offline"&&!settingsFailed;
 $("sStart").disabled=busy||!live||!cfg||vacation||!cfg.zones.length;
 $("sStop").disabled=busy||!live;
 $("sPrefs").disabled=!cfg||busy||!live;$("sMusic").disabled=!live||!cfg||busy;
 $("sHint").textContent=cfg?(vacation?"Ferietilstand"+(cfg.extra.back?" · Tilbage "+cfg.extra.back:"")+" · ":"")+"Morgenradio: "+(cfg.zones.join(", ")||"Ingen rum"):
   settingsFailed?"Kunne ikke hente indstillinger.":"Henter indstillinger…";
}
function cancel(){
 confirmFn=null;$("sConfirm").hidden=true;
}
function ask(question,fn){
 if(busy)return;
 if(confirmFn)cancel();
 confirmFn=fn;$("sQuestion").textContent=question;$("sConfirm").hidden=false;
 $("sConfirm").scrollIntoView({block:"nearest"});$("sNo").focus();
}
$("sNo").onclick=()=>{cancel();flushLevels()};
$("sYes").onclick=()=>{const fn=confirmFn;cancel();if(fn)fn()};
function lock(value){
 busy=value;hint();for(const id of ["sClose","sSave","sUndo","sHome","sRadio"])$(id).disabled=value;
 $("sConfig").inert=value;$("sPlay").inert=value;$("sGrid").inert=value;
}
async function command(payload){
 if(busy||!live)return;
 if(sendingLevel)return note("Vent på lydstyrken…");
 clearLevels();
 cancel();lock(true);note("Arbejder…");stamp++;
 try{const r=await api("sonos",payload);note(r.note)}
 catch(e){note(e.message)}
 finally{lock(false);refresh()}
}
$("sStart").onclick=()=>ask("Start morgenradio nu i "+cfg.zones.join(", ")+"?",()=>command({action:"morning"}));
$("sStop").onclick=()=>ask("Stop alle grupper, der understøtter stop?",()=>command({action:"all"}));
const title=g=>(isPreferred(g)?preferred:g.rooms.map(r=>r.name)).join(" + ");
const track=g=>[g.artist,g.title].filter(Boolean).join(" · ")||"Sonos";
let currentGroup,pausedHere=null;
const lyrics=createLyricsView($,()=>{if(!pending)refresh()});
$("lyricsOpen").onclick=()=>{
 if(busy||!currentGroup)return;
 returnTo=$("lyricsOpen");serial++;
 lyrics.open(currentGroup);
 refresh();
};
let coverKey=null,coverRequest,coverRetry=0;
function showCover(key){
 if(coverKey===key&&(!coverRetry||Date.now()<coverRetry))return;
 coverRetry=0;
 coverKey=key;
 if(coverRequest)coverRequest.abort();
 const img=$("playingCover");
 lyrics.cover("");
 img.hidden=true;
 if(img.src)URL.revokeObjectURL(img.src);
 img.removeAttribute("src");
 if(!key)return;
 const x=coverRequest=new XMLHttpRequest();
 x.open("GET","/SmartSettings?sonos=1&cover="+encodeURIComponent(key));
 x.setRequestHeader("X-Familie","1");
 x.responseType="blob";x.timeout=8000;
 x.onloadend=()=>{
    if(x!==coverRequest||key!==coverKey)return;
    if(x.status!==200||!x.response||!/^image\/(jpeg|png|webp)$/.test(x.response.type)){
       coverRetry=Date.now()+60000;return;
    }
    img.onload=()=>{if(x===coverRequest&&key===coverKey){img.hidden=false;lyrics.cover(img.src)}};
    img.src=URL.createObjectURL(x.response);
 };
 x.send();
}
function nowPlaying(groups,serverTime){
 const playing=groups.filter(g=>g.state==="playing");
 const paused=groups.filter(g=>g.state==="paused"&&g.play);
 const pinned=paused.find(g=>g.key===pausedHere);
 if(!pinned)pausedHere=null;
 const g=lyrics.active()?groups.find(g=>g.key===lyrics.group()&&["playing","paused"].includes(g.state)):
   pinned||playing.find(isPreferred)||playing[0]||paused.find(isPreferred)||paused[0];
 currentGroup=g;
 showCover(g&&g.cover);
 $("nowPlaying").hidden=!g;
 $("nowPlaying").parentElement.classList.toggle("hasPlayer",!!g);
 if(lyrics.active())lyrics.update(g,serverTime);
 if(!g)return;
 const active=g.state==="playing",rooms=title(g);
 $("nowPlaying").setAttribute("aria-label","Sonos · "+rooms);
 $("playingState").textContent=active?"Spiller nu · ":"Pause · ";
 $("playingNames").textContent=rooms;
 $("playingTrack").textContent=track(g);
 $("playingInfo").title=rooms+" · "+track(g);
 $("quickToggle").setAttribute("aria-label",active?"Pause":"Afspil");
 $("quickToggle").disabled=active?!g.pause:!g.play;
 $("quickNext").disabled=!active||!g.next;
 const levels=g.rooms.map(r=>r.volume),known=levels.every(Number.isInteger);
 $("playingLevel").value=known?String(Math.round(levels.reduce((a,b)=>a+b,0)/levels.length)):"–";
 $("quickVolume").style.setProperty("--volume",known?$("playingLevel").value+"%":"0%");
 $("quickVolume").title=g.rooms.map(r=>r.name+" · "+(r.volume===null?"–":r.volume)).join(" / ");
 $("quieter").disabled=!known||levels.every(v=>v===0);
 $("louder").disabled=!known||levels.some(v=>v>=40);
 if(known&&levels.some(v=>v>=40))$("quickVolume").title+=" · Åbn Sonos for højere lyd";
}
async function quick(action,value){
 const g=currentGroup;
 if(!g||busy||(!panel.hidden&&!lyrics.active())||$("nowPlaying").hasAttribute("aria-busy"))return;
 const payload={action,key:g.key,room:g.rooms[0].name};
 if(action==="groupVolume"){
    payload.value=value;
    payload.previous=Object.fromEntries(g.rooms.map(r=>[r.name,r.volume]));
 }else if(action==="next")payload.position=g.position;
 busy=true;stamp++;
 $("nowPlaying").setAttribute("aria-busy","true");
 try{
    await api("sonos",payload);
    if(action==="pause")pausedHere=g.key;
 }catch(e){toast(e.message)}
 finally{
    busy=false;
    await refresh();
    $("nowPlaying").removeAttribute("aria-busy");
 }
}
$("quickToggle").onclick=()=>quick(currentGroup.state==="playing"?"pause":"play");
$("quickNext").onclick=()=>quick("next");
$("quieter").onclick=()=>quick("groupVolume",-2);
$("louder").onclick=()=>quick("groupVolume",2);
function targetTrack(){
 const g=live&&live.groups.find(g=>g.key===$("sTarget").value);
 const line=$("sPlaying");
 line.hidden=!g||g.state!=="playing";
 line.textContent=line.hidden?"":"Spiller nu · "+track(g);
}
// The TV adapter sends input + change for each arrow repeat. Keep a draft
// per room and serialize settled edits because Sonos accepts one write at a time.
const levels=new Map();
let sendingLevel=false;
function clearLevels(){
 for(const [slider,edit] of levels){
   clearTimeout(edit.timer);
   edit.paint(edit.room.volume);
 }
 levels.clear();
}
function adjustLevel(slider,room,key,paint){
 stamp++;
 clearTimeout(levels.get(slider)?.timer);
 const edit={room,key,paint,timer:setTimeout(()=>{
   edit.timer=null;
   flushLevels();
 },500)};
 levels.set(slider,edit);
}
function flushLevels(){
 if(sendingLevel||confirmFn||busy)return;
 for(const [slider,edit] of levels){
   if(edit.timer!==null)continue;
   levels.delete(slider);
   const {room,key,paint}=edit,value=Number(slider.value),previous=room.volume;
   if(value===previous)continue;
   const apply=async()=>{
     sendingLevel=true;
     paint(value);
     try{
       await api("sonos",{action:"volume",room:room.name,key,value,previous});
       room.volume=value;
     }catch(e){
       clearLevels();paint(previous);note(e.message);
     }finally{
       sendingLevel=false;
       flushLevels();
       refresh();
     }
   };
   if(confirmLevel(previous,value,true)){
     paint(previous);
     ask("Sæt "+room.name+" til "+value+"?",apply);
   }else apply();
   return;
 }
}
function confirmLevel(previous,value,tv=false){
 return value>previous+10||value>40&&(!tv||previous<=40);
}
const playbackLabel=state=>({playing:"Spiller",paused:"Pause",stopped:"Stoppet",no_media:"Klar",transitioning:"Starter"})[state]||"Ukendt";
function cards(){
 const grid=$("sGrid");
 $("sound").classList.toggle("tvLevels",!!window.familieTv);
 if(!lastRooms)return;
 grid.textContent="";
 for(const g of lastRooms.groups){
    const current=g.state==="playing",card=add(grid,"div","","sCard"+(current?" live":"")),bar=add(card,"div","","sTop");
    add(bar,"strong",title(g));
    const base={key:g.key,room:g.rooms[0].name};
    if(g.stop)btn(bar,"Stop",()=>ask("Stop "+title(g)+"?",()=>command({...base,action:"stop"}))).disabled=!live;
    const label=playbackLabel(g.state);
    const line=add(card,"div",[label,current&&g.artist,current&&g.title].filter(Boolean).join(" · "),"sTrack");line.title=line.textContent;
    for(const r of g.rooms){
      const row=add(card,"div","","sLevel");
      add(row,"span",g.rooms.length>1?r.name:"Lyd");
      const slider=add(row,"input");slider.type="range";slider.min=0;slider.max=100;slider.step=1;
      slider.id="sVolume-"+encodeURIComponent(r.name);
      slider.setAttribute("aria-label","Lydstyrke · "+r.name);
      slider.disabled=!live||r.volume===null;slider.value=r.volume||0;
      const paintLevel=()=>slider.style.setProperty("--volume",slider.value+"%");
      paintLevel();
      const out=add(row,"output",r.volume===null?"–":String(r.volume));
      slider.oninput=()=>{
        if(!live){slider.value=r.volume;return}
        drag=true;paintLevel();out.textContent=slider.value;
      };
      slider.onblur=slider.onpointercancel=()=>{drag=false};
      slider.onchange=event=>{
        drag=false;if(!live||slider.disabled)return;
        const value=Number(slider.value);
        if(!event.isTrusted&&window.familieTv?.selected===slider){
          adjustLevel(slider,r,g.key,v=>{out.textContent=slider.value=v;paintLevel()});
          return;
        }
        if(value===r.volume)return;
        const apply=()=>command({action:"volume",room:r.name,key:g.key,value,previous:r.volume});
        if(confirmLevel(r.volume,value)){out.textContent=slider.value=r.volume;paintLevel();ask("Sæt "+r.name+" til "+value+"?",apply)}
        else apply();
      };
      const mute=btn(row,r.mute?"Slå lyd til":"Lydløs",()=>command({action:"mute",key:g.key,room:r.name,value:!r.mute,previous:r.mute}));
      mute.setAttribute("aria-pressed",String(!!r.mute));mute.disabled=!live||r.mute===null;
      mute.setAttribute("aria-label",mute.textContent+" · "+r.name);
    }
 }
 for(const room of lastRooms.missing||[])add(grid,"div",room+" · Ikke fundet","sCard");
}
let person=0;
function choices(row){
 return typeof row[0]==="string"?(row[1]?[row]:[]):row;
}
function people(parent,rows,show){
 parent.textContent="";
 names.forEach((name,i)=>{
    const b=btn(parent,name,()=>{person=i;update()});
    const count=add(b,"small");
    b.update=()=>{
       count.textContent=String(rows(i));
       b.setAttribute("aria-pressed",String(person===i));
    };
 });
 function update(){
    for(const b of parent.children)b.update();
    show(person);
 }
 update();
 return update;
}
function music(){
 const target=$("sTarget");target.textContent="";
 const pair=live.groups.find(isPreferred);
 if(selected===null&&pair)selected=pair.key;
 const exists=live.groups.some(g=>g.key===selected);
 if(!exists){
   const placeholder=new Option("Vælg et rum","");placeholder.disabled=true;target.add(placeholder);
 }
 for(const g of live.groups)target.add(new Option(title(g),g.key));
 target.value=exists?selected:"";
 target.onchange=()=>{selected=target.value;cancel();targetTrack()};
 targetTrack();
 function play(action,value,label,id){
   const g=live.groups.find(v=>v.key===target.value);
   if(!g)return note("Vælg først et rum.");
   const question=id?"Erstat køen i "+title(g)+" og afspil "+label+" i blandet rækkefølge?":"Afspil "+label+" i "+title(g)+"?";
   ask(question,()=>command({action,key:g.key,room:g.rooms[0].name,value,id}));
 }
 const l=$("sLists"),p=$("sStations");p.textContent="";
 const lists=cfg.extra.lists.map(choices);
 people($("sPeople"),i=>lists[i].length,i=>{
   cancel();l.textContent="";
   for(const [label,id] of lists[i])btn(l,label||names[i],()=>play("list",i,label||names[i],id));
   $("sManage").textContent=(lists[i].length?"Rediger playlister":"＋ Tilføj playliste")+" · "+names[i];
 });
 $("sManage").onclick=()=>{
   tab("sPrefs");$("sEditPeople").scrollIntoView({block:"center"});
   $("sEditPeople").children[person].focus({preventScroll:true});
 };
 for(const key of cfg.extra.favs)btn(p,"▶ "+stations[key],()=>play("radio",key,stations[key]));
 if(!p.children.length)add(p,"span","Vælg favoritter i indstillinger.");
}
// The directory receives only public room readings. Keep transport keys,
// track info and the write lock here, shared with the full Sonos panel.
let speakerGroups=[],speakerExpiry;
function publishSpeakers(groups){
 clearTimeout(speakerExpiry);
 speakerGroups=groups||[];
 if(groups)speakerExpiry=setTimeout(()=>publishSpeakers(null),35000);
 document.dispatchEvent(new CustomEvent("familySpeakers",{detail:groups&&groups.map(({state,rooms})=>({
  state,rooms:rooms.map(({name,volume,mute})=>({name,volume,mute}))
 }))}));
}
window.mountSpeaker=function mountSpeaker(container,row,ctx){
 const name=row.originalName||row.name;
 function read(){
   const group=speakerGroups.find(g=>g.rooms.some(r=>r.name===name));
   if(!group||!group.key)return {};
   return {group,room:group.rooms.find(r=>r.name===name)};
 }
 async function send(payload){
   if(busy||sendingLevel||!panel.hidden)throw Error("Vent på Sonos.");
   if(!payload.key||read().group?.key!==payload.key)throw Error("Gruppen er ændret.");
   busy=true;stamp++;
   try{
     const response=await api("sonos",{...payload,room:name});
     if(payload.action==="pause")pausedHere=payload.key;
     return response.note||"Kontrollér status.";
   }finally{
     busy=false;
     speakerGroups=[];
     await refresh();
   }
 }
 function openPanel(button){
   if(busy)return;
   const key=read().group?.key;
   ctx.open("sonos",button);
   if(!panel.hidden)selected=key||"";
 }
 return createSpeakerControls(container,row,{read,send,openPanel,title,track,playbackLabel,confirmLevel});
};
async function refresh(){
 if(document.hidden||panel.inert||busy||drag||confirmFn||levels.size||sendingLevel||(!panel.hidden&&!lyrics.active()&&active==="sPrefs")||
    (panel.hidden&&$("home").hidden&&!$("directory")?.getClientRects().length))return;
 const mark=++stamp,session=serial;
 pending=mark;
 if(!panel.hidden&&!lyrics.active()){
   live=null;
   roomStatus("loading");
 }
 try{
   const next=await api("sonos",null,lyrics.active()?"&sync=1":"");
   if(mark!==stamp||session!==serial||busy||drag||confirmFn)return;
   if(!Array.isArray(next.groups)||(next.missing&&!Array.isArray(next.missing))||
      !next.groups.every(g=>Array.isArray(g.rooms)&&g.rooms.length&&g.rooms.every(r=>typeof r.name==="string")))throw Error();
   publishSpeakers(next.groups);
   nowPlaying(next.groups,next.serverTime);
   lastRooms=next;
   lastTime=new Date().toLocaleTimeString("da-DK",{hour:"2-digit",minute:"2-digit"});
   if(panel.hidden||lyrics.active()||active==="sPrefs")return;
   live=next;roomStatus("online");
   if(active==="sHome")cards();
   else if(cfg&&(!$("sPeople").children.length||Array.from($("sTarget").options).filter(o=>o.value).map(o=>o.value).join()!==live.groups.map(g=>g.key).join()))music();
   else targetTrack();
 }catch(e){
   if(mark!==stamp||session!==serial)return;
   publishSpeakers(null);
   nowPlaying([]);
   if(panel.hidden||lyrics.active()||active==="sPrefs")return;
   live=null;roomStatus("offline");
 }finally{if(pending===mark)pending=0}
}
function form(){
 dirty=false;$("sFormError").textContent="";
 const e=cfg.extra;
 $("sSkip").checked=!!live&&e.skip===live.tomorrow;
 $("sSkip").disabled=!live;
 $("sPause").checked=cfg.mode==="pause";$("sBack").disabled=!$("sPause").checked;
 $("sBack").value=e.back;if(live)$("sBack").min=live.tomorrow;
 $("sArtists").value=e.artists.join("\n");$("sEnabled").checked=e.enabled;
 $("sFavourites").textContent=$("sLinks").textContent="";
 for(const key of Object.keys(stations)){
   const lab=add($("sFavourites"),"label","","sCheck"),check=add(lab,"input");
   check.type="checkbox";check.value=key;check.checked=e.favs.includes(key);add(lab,"span",stations[key]);
 }
 const panels=names.map((name,i)=>{
    const panel=add($("sLinks"),"div");
    const rows=add(panel,"div","","sRows");
    const more=btn(panel,"＋ Tilføj playliste",()=>{entry("","").focus();dirty=true;update()});
    more.className="sManage";
    function entry(label,id){
       const row=add(rows,"div","","sEntry");
       const t=add(row,"input");t.type="text";t.value=label;t.maxLength=90;
       t.placeholder="Navn på playliste";t.setAttribute("aria-label","Titel · "+name);
       const v=add(row,"input");v.type="text";v.value=id?"https://open.spotify.com/playlist/"+id:"";v.maxLength=500;
       v.placeholder="Spotify-link";v.setAttribute("aria-label","Spotify-link · "+name);
       const remove=btn(row,"Fjern",()=>{row.remove();dirty=true;update();more.focus()});
       remove.setAttribute("aria-label","Fjern "+(label||"playliste")+" · "+name);
       return v;
    }
    for(const [label,id] of choices(e.lists[i]))entry(label,id);
    return {panel,rows,more};
 });
 const update=people($("sEditPeople"),i=>panels[i].rows.childElementCount,i=>{
    panels.forEach(({panel,rows,more},j)=>{panel.hidden=i!==j;more.disabled=rows.childElementCount>=20});
 });
}
function readLists(){
 return Array.from($("sLinks").querySelectorAll(".sRows"),(rows,i)=>{
   const lists=[];
   for(const row of rows.children){
     const label=row.children[0].value.trim(),input=row.children[1],link=input.value.trim();
     if(!label&&!link)continue;
     const match=/^(?:spotify:playlist:|https:\/\/open\.spotify\.com\/(?:intl-[a-zA-Z-]+\/)?playlist\/)([a-zA-Z0-9]{22})\/?(?:[?#].*)?$/.exec(link);
     if(!match||lists.some(x=>x[1]===match[1])){
        $("sEditPeople").children[i].click();input.focus();
        throw Error(names[i]+" · "+(match?"Playlisten er allerede tilføjet.":"Brug et Spotify-link til en playliste."));
     }
     lists.push([label||("Playliste "+(lists.length+1)),match[1]]);
   }
   return lists;
 });
}
$("sConfig").oninput=()=>{dirty=true;$("sFormError").textContent=""};
$("sPause").onchange=()=>{$("sBack").disabled=!$("sPause").checked};
$("sSave").onclick=async()=>{
 if(busy)return;
 $("sFormError").textContent="";
 try{
   const lists=readLists();
   const mode=$("sPause").checked?"pause":"start";
   const extra={skip:live?($("sSkip").checked?live.tomorrow:""):cfg.extra.skip,back:mode==="pause"?$("sBack").value:"",
      enabled:$("sEnabled").checked,artists:Array.from(new Set($("sArtists").value.split(/[,\n]/).map(s=>s.trim()).filter(Boolean))),
      favs:Array.from($("sFavourites").querySelectorAll(":checked")).map(el=>el.value),lists};
   if(extra.back&&live&&extra.back<=live.today)throw Error("Vælg en fremtidig dato.");
   lock(true);
   const v=await api("radio",{...cfg,mode,extra});
   if(!v.extra||JSON.stringify(extra)!==JSON.stringify(v.extra))throw Error("Kontrollér indstillingerne igen.");
   cfg=v;dirty=false;open.classList.toggle("paused",v.mode==="pause");lock(false);tab("sHome");note("Gemt på Pi");
 }catch(e){$("sFormError").textContent=e.message;lock(false)}
};
function close(){
 if(busy)return;
 if(dirty)return ask("Kassér ændringer?",()=>{dirty=false;close()});
 clearLevels();cancel();serial++;panel.hidden=true;
 if(lyrics.active())lyrics.close();
 (returnTo.offsetWidth?returnTo:open).focus();refresh();
}
function tab(id){
 if(busy)return;
 if(dirty&&id===active)return;
 if(dirty)return ask("Kassér ændringer?",()=>{dirty=false;tab(id)});
 const fromPrefs=active==="sPrefs";
 clearLevels();cancel();note("");active=id;$("sound").scrollTop=0;
 status.hidden=id==="sPrefs";
 for(const [key,section] of [["sHome","sRooms"],["sMusic","sPlay"],["sPrefs","sConfig"]]){
    $(section).hidden=key!==id;$(key).classList.toggle("on",key===id);
 }
 if(id==="sPrefs")form();
 if(id==="sMusic"&&live&&cfg)music();
 if(id==="sHome")cards();
 if(fromPrefs&&id!=="sPrefs"&&live)refresh();
}
for(const id of ["sHome","sMusic","sPrefs"])$(id).onclick=()=>tab(id);
$("sRadio").onclick=()=>{
 if(dirty)return ask("Kassér ændringer?",()=>{dirty=false;$("sRadio").click()});
 clearLevels();cancel();serial++;
 // Keep the parent session open so Hjem's return handler stays attached.
 panel.inert=true;
 radio(settings=>{
   panel.inert=false;
   if(settings?.extra){cfg=settings;settingsFailed=false}
   if(!cfg)loadSettings(serial);
   hint();
   if(active==="sPrefs")form();
   else refresh();
   $("sRadio").focus();
 });
};
$("sUndo").onclick=()=>{dirty=false;tab("sHome")};
$("sClose").onclick=close;
panel.onclick=e=>{if(e.target===panel)close()};
document.addEventListener("keydown",ev=>{
 if(panel.hidden||panel.inert||ev.defaultPrevented)return;
 if(ev.key==="Escape"){ev.preventDefault();if(confirmFn)$("sNo").click();else close()}
 if(ev.key==="Tab"){
   const elements=Array.from(panel.querySelectorAll("button,input,textarea,select")).filter(el=>el.offsetWidth&&!el.matches(":disabled")&&!el.closest("[inert]"));
   const first=elements[0],last=elements[elements.length-1];
   if(first&&ev.shiftKey&&document.activeElement===first){ev.preventDefault();last.focus()}
   if(last&&!ev.shiftKey&&document.activeElement===last){ev.preventDefault();first.focus()}
 }
});
async function loadSettings(id){
 settingsFailed=false;hint();
 try{
   const settings=await api("radio");
   if(id!==serial)return;
   if(!settings.extra||!Array.isArray(settings.zones))throw Error();
   cfg=settings;
 }catch(e){
   if(id!==serial)return;
   settingsFailed=true;
 }
 hint();
}
open.onclick=$("playingInfo").onclick=ev=>{
 if(busy)return;
 returnTo=ev.currentTarget;selected=null;
 const id=++serial;
 cfg=null;live=null;drag=false;dirty=false;panel.hidden=false;
 tab("sHome");$("sClose").focus();
 loadSettings(id);
 refresh();
};
document.addEventListener("familyDevices",()=>{if(!pending)refresh()});
refresh();setInterval(()=>{if(!pending&&!lyrics.active())refresh()},12000);
document.addEventListener("visibilitychange",()=>{
 if(document.hidden){clearLevels();publishSpeakers(null)}
 refresh();
});
$("home").addEventListener("showhome",refresh);
})();
