// Pair in the manufacturer's app first. An alias never authorizes commands.
function createDeviceDiscovery(container,onChange,rescan,showDevice,current){
 const knownHue=new Set(__KNOWNHUE__);
 const knownHeat=new Map(__TADOROOMS__);
 const knownSound=new Set(['__ROOM0__','__ROOM1__','__ROOM2__','__ROOM3__','__ROOM4__','__ROOM5__','__ROOM6__']);
 const names={sensor:'Sensorer',light:'Lys',switch:'Kontakter',heat:'Varme',sound:'Sonos',camera:'Kameraer',screen:'Skærme',hub:'Hubs'};
 let store={rev:0,items:[]},busy=false,previous,ready=false;
 function sync(){
  const data=current()?.data?.directory;
  if(data&&data.rev>store.rev&&Array.isArray(data.items))store=data;
 }
 function el(root,tag,text){
  const node=document.createElement(tag);
  node.textContent=text||'';
  root.append(node);
  return node
 }
 function button(root,text,fn){
  const b=el(root,'button',text);
  b.type='button';
  b.className='deviceAction';
  b.onclick=fn;
  return b
 }
 function field(root,label,value){
  const line=el(root,'label',label);
  const input=el(line,'input');
  input.type='text';input.value=value||'';input.maxLength=48;
  input.autocomplete='off';
  return input
 }
 const tools=el(container,'div');
 tools.className='deviceTools';
 const scan=button(tools,'Søg igen',async()=>{
  if(scan.disabled)return;
  scan.disabled=true;feedback.textContent='Opdaterer enheder…';
  document.dispatchEvent(new Event('familyOverview'));
  document.dispatchEvent(new Event('familyDevices'));
  try{
   await rescan();
   feedback.textContent=ready?'Listen er opdateret.':'Hue svarede ikke. Prøv igen.'
  }finally{scan.disabled=false}
 });
 scan.id='deviceScan';
 const create=button(tools,'+ Tilføj enhed',()=>{
  form.hidden=!form.hidden;
  create.setAttribute('aria-expanded',String(!form.hidden));
  if(!form.hidden)name.focus()
 });
 const feedback=el(container,'small');
 feedback.setAttribute('role','status');
 const form=el(container,'div');
 form.className='deviceEdit';form.hidden=true;
 el(form,'small','Par først enheden i producentens app, og vælg Søg igen. Andre enheder kan tilføjes manuelt uden forbindelse eller styring.');
 const name=field(form,'Navn'),room=field(form,'Rum');
 const group=el(el(form,'label','Gruppe'),'select');
 for(const [id,title] of Object.entries(names))group.add(new Option(title,id));
 button(form,'Tilføj manuelt',async()=>{
  if(!name.value.trim()){name.focus();return}
  const key=Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
  const entry={id:'manual:'+key,name:name.value.trim(),room:room.value.trim(),group:group.value};
  if(await save(entry,notice,store.rev)){
   name.value=room.value='';form.hidden=true;create.setAttribute('aria-expanded','false');
   feedback.textContent='Tilføjet · '+entry.name;create.focus()
  }
 });
 const notice=el(form,'small');
 notice.setAttribute('role','status');
 const pending=el(container,'div');
 pending.className='deviceTools';
 async function save(entry,note,rev,remove=false){
  if(busy)return false;
  busy=true;note.textContent='Gemmer…';
  const c=new AbortController(),timeout=setTimeout(()=>c.abort(),8000);
  try{
   const response=await fetch('/familie/indeklima',{method:'POST',headers:{'X-Familie':'1','Content-Type':'application/json'},
    body:JSON.stringify({directory:entry,rev,remove}),signal:c.signal});
   const data=await response.json();
   if(data.directory?.rev>=store.rev){store=data.directory;onChange()}
   if(!response.ok||!data.directory){note.textContent=response.status===409?'Listen er ændret. Åbn enheden igen.':data.error||'Kunne ikke gemme.';return false}
   note.textContent='Gemt på alle skærme';return true
  }catch{note.textContent='Kunne ikke bekræfte ændringen. Opdatér listen.';return false}
  finally{clearTimeout(timeout);busy=false}
 }
 function isNew(row){
  if(row.id.startsWith('hue:'))return !!row.raw.key&&!knownHue.has(row.raw.key);
  if(row.id.startsWith('heat:'))return !knownHeat.has(row.id.slice(5));
  if(row.id.startsWith('sonos:'))return !knownSound.has(row.id.slice(6));
  return row.id.startsWith('m100:')
 }
 return {
  manual(){
   sync();
   return store.items.filter(v=>v.id.startsWith('manual:')).map(v=>({...v,kind:'manual',type:'Manuelt tilføjet',status:'Ingen integration',raw:{}}))
  },
  observe(rows,connected){
   sync();ready=connected;
   if(ready&&!knownHue.size)for(const r of rows)if(r.id.startsWith('hue:')&&r.raw?.key)knownHue.add(r.raw.key);
   const found=rows.filter(r=>!store.items.some(v=>v.id===r.id)&&isNew(r));
   const signature=JSON.stringify(found.map(r=>[r.id,r.name]));
   if(previous===signature)return;
   previous=signature;
   pending.replaceChildren();
   if(found.length){
    el(pending,'strong',found.length===1?'Ny enhed':'Nye enheder · '+found.length);
    for(const r of found)button(pending,r.name+' ›',()=>showDevice(r.id))
   }
  },
  decorate(row){
   const entry=store.items.find(v=>v.id===row.id);
   row.originalName=row.name;
   row.originalRoom=row.room;
   row.isNew=!entry&&isNew(row);
   if(entry){
    if(entry.name)row.name=entry.name;
    if(entry.room)row.room=entry.room
   }
  },
  mount(parent,row){
   const manual=row.kind==='manual',entry=store.items.find(v=>v.id===row.id);
   let rev=store.rev;
   const box=el(parent,'div');box.className='deviceEdit';
   const toggle=button(box,row.isNew?'Tilføj til Enheder':'Navn og rum',()=>{
    editor.hidden=!editor.hidden;
    toggle.setAttribute('aria-expanded',String(!editor.hidden));
    if(!editor.hidden)alias.focus()
   });
   const editor=el(box,'div');editor.hidden=!row.isNew;
   toggle.setAttribute('aria-expanded',String(!editor.hidden));
   el(editor,'small',manual?'Manuel registrering · Ingen styring':
    'På alle skærme · Oprindeligt navn: '+row.originalName+(row.originalRoom?' · '+row.originalRoom:''));
   const alias=field(editor,'Navn',entry?.name);
   alias.placeholder=row.originalName;
   const location=field(editor,'Rum',entry?.room);
   location.placeholder=row.originalRoom||'Uden rum';
   const item=()=>({id:row.id,name:alias.value.trim(),room:location.value.trim(),...(manual?{group:row.group}:{})});
   button(editor,'Gem',async()=>{
    if(manual&&!alias.value.trim()){alias.focus();return}
    if(await save(item(),message,rev)){rev=store.rev;toggle.textContent='Navn og rum'}
   });
   if(manual){
    const remove=button(editor,'Fjern fra listen',()=>{confirm.hidden=false;cancel.focus()});
    const confirm=el(editor,'div');confirm.dataset.deviceConfirm='';confirm.hidden=true;
    const cancel=button(confirm,'Annuller',()=>{confirm.hidden=true;remove.focus()});
    button(confirm,'Fjern enhed',async()=>{
     await save(entry,message,rev,true)
    })
   }
   const message=el(editor,'small');message.setAttribute('role','status')
  }
 }
}
