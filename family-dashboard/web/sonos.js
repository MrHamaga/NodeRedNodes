(function(){
const $=id=>document.getElementById(id),panel=$("sonosPanel"),open=$("radioOpen"),radio=open.onclick;
const names=["__NAME0__","__NAME1__","__NAME2__","__NAME3__"],stations={"s45455":"DR P6 Beat","s330679":"Diciembre Stereo","s24861":"DR P3","s37309":"DR P4 København","s216726":"myROCK","s209245":"Rockkanalen"};
let cfg,live,active="sHome",timer,serial=0,busy=false,confirmFn,dirty=false,drag=false,stamp=0;
function add(parent,tag,txt,cls){
 const e=document.createElement(tag);e.className=cls||"";e.textContent=txt||"";parent.appendChild(e);return e;
}
function btn(parent,title,fn){const b=add(parent,"button",title);b.onclick=fn;return b}
function note(s){$("sNote").textContent=s||""}
function api(path,body){
 return new Promise((ok,fail)=>{
   const x=new XMLHttpRequest();
   x.open(body?"POST":"GET","/SmartSettings?"+path+"=1");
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
 $("sStart").disabled=busy||!cfg||vacation||!cfg.zones.length;
 $("sStop").disabled=busy||!live;
 $("sPrefs").disabled=!cfg||busy;$("sMusic").disabled=!live||!cfg||busy;
 $("sHint").textContent=cfg?(vacation?"Ferietilstand"+(cfg.extra.back?" · Tilbage "+cfg.extra.back:"")+" · ":"")+"Morgenradio: "+(cfg.zones.join(", ")||"Ingen rum"):"Henter indstillinger…";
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
$("sNo").onclick=cancel;
$("sYes").onclick=()=>{const fn=confirmFn;cancel();if(fn)fn()};
function lock(value){
 busy=value;hint();for(const id of ["sClose","sSave","sUndo","sHome","sRadio"])$(id).disabled=value;
 $("sConfig").inert=value;$("sPlay").inert=value;$("sGrid").inert=value;
}
async function command(payload){
 if(busy)return;
 cancel();lock(true);note("Arbejder…");stamp++;
 try{const r=await api("sonos",payload);note(r.note)}
 catch(e){note(e.message)}
 finally{lock(false);refresh()}
}
$("sStart").onclick=()=>ask("Start morgenradio nu i "+cfg.zones.join(", ")+"?",()=>command({action:"morning"}));
$("sStop").onclick=()=>ask("Stop alle grupper, der understøtter stop?",()=>command({action:"all"}));
const title=g=>g.rooms.map(r=>r.name).join(" + ");
function cards(){
 const grid=$("sGrid");grid.textContent="";
 for(const g of live.groups){
    const current=g.state==="playing",card=add(grid,"div","","sCard"+(current?" live":"")),bar=add(card,"div","","sTop");
    add(bar,"strong",title(g));
    const base={key:g.key,room:g.rooms[0].name};
    if(g.stop)btn(bar,"Stop",()=>ask("Stop "+title(g)+"?",()=>command({...base,action:"stop"})));
    const label=({playing:"Spiller",paused:"Pause",stopped:"Stoppet",no_media:"Klar",transitioning:"Starter"})[g.state]||"Ukendt";
    const line=add(card,"div",[label,current&&g.artist,current&&g.title].filter(Boolean).join(" · "),"sTrack");line.title=line.textContent;
    for(const r of g.rooms){
      const row=add(card,"div","","sLevel");
      add(row,"span",g.rooms.length>1?r.name:"Lyd");
      const slider=add(row,"input");slider.type="range";slider.min=0;slider.max=100;slider.step=1;
      slider.setAttribute("aria-label","Lydstyrke · "+r.name);
      slider.disabled=r.volume===null;slider.value=r.volume||0;
      const out=add(row,"output",r.volume===null?"–":String(r.volume));
      slider.oninput=()=>{drag=true;out.textContent=slider.value};
      slider.onblur=slider.onpointercancel=()=>{drag=false};
      slider.onchange=()=>{
        drag=false;const value=Number(slider.value);
        if(value===r.volume)return;
        const apply=()=>command({action:"volume",room:r.name,key:g.key,value,previous:r.volume});
        if(value>r.volume+10||value>40){out.textContent=slider.value=r.volume;ask("Sæt "+r.name+" til "+value+"?",apply)}
        else apply();
      };
      const mute=btn(row,r.mute?"Slå lyd til":"Lydløs",()=>command({action:"mute",key:g.key,room:r.name,value:!r.mute,previous:r.mute}));
      mute.setAttribute("aria-pressed",String(!!r.mute));mute.disabled=r.mute===null;
      mute.setAttribute("aria-label",mute.textContent+" · "+r.name);
    }
 }
 for(const room of live.missing)add(grid,"div",room+" · Ikke fundet","sCard");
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
 const target=$("sTarget"),old=target.value;target.textContent="";
 for(const g of live.groups)target.add(new Option(title(g),g.key));
 if(live.groups.some(g=>g.key===old))target.value=old;
 else if(old)target.selectedIndex=-1;
 target.onchange=cancel;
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
async function refresh(){
 if(panel.hidden||document.hidden||busy||drag||confirmFn||active==="sPrefs")return;
 const mark=++stamp,session=serial;
 try{
   const next=await api("sonos");
   if(mark!==stamp||session!==serial||busy||drag||confirmFn||active==="sPrefs")return;
   live=next;hint();
   $("sStatus").textContent="Opdateret "+new Date().toLocaleTimeString("da-DK",{hour:"2-digit",minute:"2-digit"});
   if(active==="sHome")cards();
   else if(cfg&&(!$("sPeople").children.length||Array.from($("sTarget").options).map(o=>o.value).join()!==live.groups.map(g=>g.key).join()))music();
 }catch(e){if(mark===stamp&&session===serial){$("sStatus").textContent="Status utilgængelig";live=null;hint();$("sGrid").textContent=e.message;$("sPeople").textContent=$("sLists").textContent=$("sStations").textContent="";$("sManage").textContent=""}}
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
 cancel();serial++;clearInterval(timer);panel.hidden=true;open.focus();
}
function tab(id){
 if(busy)return;
 if(dirty&&id===active)return;
 if(dirty)return ask("Kassér ændringer?",()=>{dirty=false;tab(id)});
 cancel();note("");active=id;$("sound").scrollTop=0;
 for(const [key,section] of [["sHome","sRooms"],["sMusic","sPlay"],["sPrefs","sConfig"]]){
    $(section).hidden=key!==id;$(key).classList.toggle("on",key===id);
 }
 if(id==="sPrefs")form();
 if(id==="sMusic"&&live&&cfg)music();
 if(id==="sHome"&&live)cards();
}
for(const id of ["sHome","sMusic","sPrefs"])$(id).onclick=()=>tab(id);
$("sRadio").onclick=()=>{
 if(dirty)return ask("Kassér ændringer?",()=>{dirty=false;$("sRadio").click()});
 close();radio();
};
$("sUndo").onclick=()=>{dirty=false;tab("sHome")};
$("sClose").onclick=close;
panel.onclick=e=>{if(e.target===panel)close()};
document.addEventListener("keydown",ev=>{
 if(panel.hidden)return;
 if(ev.key==="Escape"){if(confirmFn)cancel();else close()}
 if(ev.key==="Tab"){
   const elements=Array.from(panel.querySelectorAll("button,input,textarea,select")).filter(el=>el.offsetWidth&&!el.disabled);
   const first=elements[0],last=elements[elements.length-1];
   if(first&&ev.shiftKey&&document.activeElement===first){ev.preventDefault();last.focus()}
   if(last&&!ev.shiftKey&&document.activeElement===last){ev.preventDefault();first.focus()}
 }
});
open.onclick=()=>{
 const id=++serial;
 cfg=null;live=null;drag=false;dirty=false;panel.hidden=false;
 $("sGrid").textContent="Henter rum…";$("sStatus").textContent="";tab("sHome");hint();$("sClose").focus();
 api("radio").then(v=>{if(id===serial){cfg=v;hint()}},e=>{if(id===serial)note(e.message)});
 refresh();clearInterval(timer);timer=setInterval(refresh,12000);
};
})();
