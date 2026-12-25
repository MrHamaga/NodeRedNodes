(function(){
const $=id=>document.getElementById(id);
const panel=$("radioPanel"), open=$("radioOpen"), toggle=$("radioPause"), stations=$("radioStations"), save=$("radioSave"), error=$("radioError");
const choices=$("radioChoices"), names=["__ROOM0__","__ROOM1__","__ROOM2__","__ROOM3__","__ROOM4__","__ROOM5__","__ROOM6__"];
const groups=[names.slice(0,2)].concat(names.slice(2).map(n=>[n]));
const fields=[];
function el(tag,css,parent,text){
 const e=document.createElement(tag);e.className=css;if(text)e.textContent=text;parent.appendChild(e);return e;
}
const checks=groups.map((group,i)=>{
 const pair=group.length===2, title=group.join(" + ");
 const row=el("div","scheduleRow"+(pair?" linked":""),$("radioGrid"));
 const label=el("label","roomToggle",row),box=el("input","",label);
 box.type="checkbox";box.name="morningRooms";box.value=group[0];box.setAttribute("aria-label","Start i "+title);
 el("span","",label,title);
 function field(parent,text,aria,type,id){
    const l=el("label","entry",parent);el("span","",l,text);
    const input=el("input","",l);input.type=type;input.required=true;
    input.id=id;input.setAttribute("aria-label",aria);
    if(type==="number"){input.min=0;input.max=100;input.step=1;input.inputMode="numeric"}
    return input;
 }
 const start=field(row,"Start","Starttid · "+title,"time","morningStart"+i);
 const stop=field(row,"Stop","Stoptid · "+title,"time","morningStop"+i);
 const levels=el("div","levels",row);
 for(const room of group){
    const volume=field(levels,pair?room:"Lyd","Lydstyrke · "+room,"number","morningVolume"+names.indexOf(room));
    fields.push({room,start,stop,volume,box});
 }
 return box;
});
function readPlan(){
 const plan={};
 for(const f of fields){
    const start=f.start.value,stop=f.stop.value,volume=f.volume.valueAsNumber;
    let problem,field;
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)){problem="Vælg en starttid.";field=f.start}
    else if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(stop)||stop<=start){problem="Stop skal være senere end start.";field=f.stop}
    else if(!Number.isInteger(volume)||volume<0||volume>100){problem="Vælg et helt tal fra 0 til 100.";field=f.volume}
    if(problem){error.textContent=f.room+" · "+problem;field.focus();field.scrollIntoView({block:"center"});return null}
    plan[f.room]={start,stop,volume};
 }
 return plan;
}
function selectedRooms(){
 const selected=[];
 checks.forEach((box,i)=>{if(box.checked)selected.push(...groups[i])});
 return original.zones.filter(n=>selected.includes(n)).concat(selected.filter(n=>!original.zones.includes(n)));
}
let original, back, pending=false, serial=0;
const radioOptions={"s45455":"DR P6 Beat","s330679":"Diciembre Stereo","s24861":"DR P3","s37309":"DR P4 København","s216726":"myROCK","s209245":"Rockkanalen"};
for(const id of Object.keys(radioOptions))$("moreStation").add(new Option(radioOptions[id],id));
$("moreStation").onchange=()=>{stations.querySelector("input[value=more]").checked=true;display()};
function mark(s){
 open.classList.toggle("paused",s.mode==="pause");
 const text=s.mode==="pause"?"Sonos · Ferietilstand":"Sonos";
 open.title=text;open.setAttribute("aria-label",text);
}
function display(){
 const count=selectedRooms().length;
 $("radioRooms").textContent=count?count+" valgt":"Ingen valgt";
 checks.forEach(box=>box.parentNode.parentNode.classList.toggle("chosen",box.checked));
 $("radioHint").textContent=toggle.getAttribute("aria-checked")==="true"?"Morgenradioen er sat på pause.":count?"Morgenradioen starter som planlagt.":"Vælg rum for at starte morgenradioen.";
 for(const input of stations.querySelectorAll("input"))input.parentNode.classList.toggle("chosen",input.checked);
}
function setBusy(value){
 pending=value;save.disabled=toggle.disabled=stations.disabled=choices.disabled=value||!original;
 $("radioClose").disabled=$("radioCancel").disabled=value&&!!original;
 save.textContent=value&&original?"Gemmer…":"Gem";
}
function load(s){
 original=s;mark(s);
 for(const f of fields){
   const p=s.plan[f.room];f.start.value=p.start;f.stop.value=p.stop;f.volume.value=p.volume;
 }
 toggle.setAttribute("aria-checked",String(s.mode==="pause"));
 for(const input of stations.querySelectorAll("input"))input.checked=input.value===s.station||input.value==="more"&&!!radioOptions[s.station];
 if(radioOptions[s.station])$("moreStation").value=s.station;
 checks.forEach((box,i)=>{box.checked=groups[i].every(n=>s.zones.includes(n))});
 display();
}
function request(body,background){
 const seq=++serial;
 if(!background){error.textContent=body?"":"Henter indstillinger…";setBusy(true)}
 const x=new XMLHttpRequest();
 x.open(body?"POST":"GET","/SmartSettings?radio=1");
 x.setRequestHeader("X-Familie","1");
 if(body)x.setRequestHeader("Content-Type","application/json");
 x.timeout=8000;
 x.onloadend=()=>{
   if(seq!==serial)return;
   let r={};try{r=JSON.parse(x.responseText)}catch(e){}
   const valid=r&&r.plan&&names.every(n=>r.plan[n])&&Array.isArray(r.zones)&&["start","pause"].includes(r.mode)&&["auto","p6","diciembre"].concat(Object.keys(radioOptions)).includes(r.station);
   if(background){if(valid&&x.status===200)mark(r);return}
   if(valid&&r.zones.some(n=>!names.includes(n))){
      original=null;error.textContent="Ukendt rum i indstillingerne. Rumlisten skal opdateres.";setBusy(false);return;
   }
   if(valid&&x.status===200){
      load(r);error.textContent="";setBusy(false);
      if(body&&(JSON.stringify(body.zones)!==JSON.stringify(r.zones)||JSON.stringify(body.plan)!==JSON.stringify(r.plan))){error.textContent="Indstillingerne blev ikke gemt. Prøv igen.";return}
      if(body){closeRadio();toast("Morgenradio gemt")}
   }else{
      if(valid&&x.status===409)load(r);
      error.textContent=x.status===409?"Indstillingerne er ændret på en anden enhed. Tjek dem igen.":body?"Kunne ikke bekræfte ændringen. Åbn panelet igen.":"Kunne ikke hente indstillinger. Prøv igen.";
      setBusy(false);
   }
 };
 x.send(body?JSON.stringify(body):null);
}
function closeRadio(){
 if(panel.hidden||pending&&original)return;
 serial++;panel.hidden=true;
 const restore=back;back=null;
 if(restore)restore(original);
 else open.focus();
}
open.onclick=restore=>{
 back=typeof restore==="function"?restore:null;
 $("radioClose").textContent=back?"‹":"✕";
 $("radioClose").setAttribute("aria-label",back?"Tilbage til Sonos":"Luk morgenradio");
 original=null;panel.hidden=false;$("radioSheet").scrollTop=0;$("radioRooms").textContent="";
 request(null,false);$("radioClose").focus();
};
toggle.onclick=()=>{toggle.setAttribute("aria-checked",String(toggle.getAttribute("aria-checked")!=="true"));display()};
choices.onchange=stations.onchange=display;
save.onclick=()=>{
 const selected=stations.querySelector("input:checked");
 if(!selected||!original||pending)return;
 const plan=readPlan();if(!plan)return;
 request({plan,mode:toggle.getAttribute("aria-checked")==="true"?"pause":"start",station:selected.value==="more"?$("moreStation").value:selected.value,zones:selectedRooms(),rev:original.rev},false);
};
$("radioClose").onclick=$("radioCancel").onclick=closeRadio;
panel.onclick=e=>{if(e.target===panel)closeRadio()};
document.addEventListener("keydown",e=>{
 if(panel.hidden||e.defaultPrevented)return;
 if(e.key==="Escape"){e.preventDefault();closeRadio()}
 if(e.key==="Tab"){
   const first=$("radioClose"),last=save.disabled?$("radioCancel"):save;
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
 }
});
request(null,true);setInterval(()=>{if(!document.hidden&&panel.hidden)request(null,true)},60000);
})();
