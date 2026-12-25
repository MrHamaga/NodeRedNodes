// A detail is bound to one inventory key for its lifetime. Refreshes can
// update its readings but cannot retarget an action or overwrite a draft.
function mountDeviceControls(container,initial,ctx){
 function add(parent,tag,text,cls){
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  if(cls)node.className=cls;
  parent.append(node);return node
 }
 function button(parent,title,fn,key){
  const b=add(parent,'button',title,'deviceAction');
  b.type='button';b.onclick=fn;
  if(key)b.dataset.deviceCommand=key;
  return b
 }
 function input(parent,title,type){
  const label=add(parent,'label',title),node=add(label,'input');
  node.type=type;
  return node
 }
 let row=initial,stopped=false,child;
 if(initial.isNew)ctx.discovery?.mount(container,initial);
 const body=add(container,'div',null,'devicePanel');
 if(row.kind==='sonos')child=mountSpeaker(body,row,ctx);
 if(['light','plug'].includes(row.kind)&&row.raw?.key)child=hueControls();
 if(['climate','climate2','heat','motion','smoke','hueMotion','extra'].includes(row.kind))child=sensorControls();
 if(!initial.isNew)ctx.discovery?.mount(container,initial);
 return {
  update(next){if(!stopped&&next.id===initial.id){row=next;child?.update?.(row)}},
  destroy(){stopped=true;child?.destroy?.()}
 };
 function hueControls(){
  const d=initial.raw,plug=row.kind==='plug',key=d.key;
  const title=add(body,'strong',d.name+(d.room?' · '+d.room:''));
  if(!d.eligible&&!Object.keys(d.timers||{}).length){
   add(body,'p',plug?'Beskyttet stikkontakt · Styring er låst på serveren.':'Denne enhed kan kun vise status.');
   return
  }
  let pending=false;
  const note=add(body,'p',null,'deviceFeedback');note.setAttribute('role','status');
  const controls=add(body,'div',null,'deviceEditor');
  const actions=add(controls,'div',null,'deviceTools');
  const power=button(actions,'',()=>send(row.raw.on?'off':'on'),'power');
  if(!plug&&d.identify)button(actions,'Identificér · blink',()=>send('identify'),'identify');
  const confirm=add(body,'div',null,'deviceConfirm');
  confirm.dataset.deviceConfirm='';confirm.hidden=true;
  const question=add(confirm,'strong');
  let accepted,origin,promptState;
  const fingerprint=v=>JSON.stringify([v.key,v.name,v.room,v.on,v.writable,v.eligible,v.timers]);
  const cancel=button(confirm,'Annuller',()=>{confirm.hidden=true;accepted=null;origin?.focus()});
  button(confirm,'Bekræft',()=>{
   const fn=accepted;accepted=null;confirm.hidden=true;origin?.focus();fn?.()
  },'confirm');
  function send(action,value,label){
   if(pending||!confirm.hidden)return;
   if(plug){
    origin=document.activeElement;
    const current=row.raw;promptState=fingerprint(current);
    const target=current.name+(current.room?' · '+current.room:'');
    question.textContent=(label||(action==='on'?'Tænd':'Sluk'))+' · '+target+'?';
    accepted=()=>submit(action,value);
    confirm.hidden=false;cancel.focus()
   }else submit(action,value)
  }
  async function submit(action,value){
   if(stopped||pending||row.raw.key!==key||(value!==-1&&!row.raw.writable))return;
   pending=true;update();note.textContent='Sender…';
   const c=new AbortController(),timeout=setTimeout(()=>c.abort(),11500);
   try{
    const response=await fetch('/familie/lys',{method:'POST',headers:{'X-Familie':'1','Content-Type':'application/json'},
     body:JSON.stringify({device:key,action,value,...(plug?{confirm:true}:{})}),signal:c.signal});
    if(!response.ok||!(await response.json()).accepted?.[0])throw Error();
    if(stopped)return;
    note.textContent='Modtaget · Opdaterer status…';
    await new Promise(resolve=>setTimeout(resolve,450));
    if(!stopped)await ctx.refresh();
    if(!stopped)note.textContent=row.raw.online?'Hue har modtaget ændringen.':'Kontrollér status, når enheden er online.'
   }catch{
    if(!stopped){note.textContent='Ikke bekræftet. Kontrollér enheden, før du prøver igen.';ctx.refresh()}
   }finally{clearTimeout(timeout);pending=false;if(!stopped)update()}
  }
  controls.addEventListener('click',e=>{if(pending){e.preventDefault();e.stopPropagation()}},true);
  const fields=[];
  function slider(label,action,min,max,field,format){
   const line=add(controls,'div',null,'deviceAdjust');
   const range=input(line,label,'range'),out=add(line,'output');
   range.min=min;range.max=max;range.step=1;
   let draft=false;
   range.oninput=()=>{draft=true;apply.disabled=!row.raw.writable;out.textContent=format(+range.value)};
   const apply=button(line,'Anvend',()=>{draft=false;send(action,+range.value)},action);
   apply.setAttribute('aria-label','Anvend · '+label);
   fields.push(v=>{
    apply.disabled=!v.writable||(!draft&&!Number.isFinite(v[field]));
    if(draft||document.activeElement===range)return;
    const value=v[field];
    range.value=Number.isFinite(value)?value:Math.round((min+max)/2);
    out.textContent=Number.isFinite(value)?format(+range.value):'–'
   })
  }
  if(!plug&&d.dimmable)slider('Lysstyrke','brightness',1,100,'brightness',v=>v+' %');
  if(!plug&&d.white)slider('Kold → varm','white',d.mirekMin,d.mirekMax,'mirek',v=>Math.round(1000000/v)+' K');
  if(!plug&&d.color){
   const picker=add(controls,'div',null,'deviceTools');
   const color=input(picker,'Farve','color');
   color.value=d.hex||'#ff9944';
   const apply=button(picker,'Anvend farve',()=>send('color',color.value),'color');
   color.oninput=()=>{apply.disabled=pending||!row.raw.writable||color.value==='#000000'};
   const palette=add(controls,'div',null,'deviceTools');
   const local='familie-farver-v1';
   let saved=[];
   try{saved=JSON.parse(localStorage.getItem(local)||'[]').filter(x=>/^#[\da-f]{6}$/.test(x)).slice(0,6)}catch{saved=[]}
   function paints(){
    palette.replaceChildren();
    for(const [name,hex] of [['Rød','#ff2525'],['Gul','#ffcc18'],['Grøn','#2ad05c'],['Blå','#2476ff'],['Lilla','#ad49e9'],...saved.map(h=>['Favorit '+h,h])]){
     const b=button(palette,'',()=>{color.value=hex;send('color',hex)});
     b.classList.add('deviceSwatch');b.style.backgroundColor=hex;b.title=name;
     b.setAttribute('aria-label',name)
    }
   }
   button(picker,'Gem farve',()=>{
    if(color.value==='#000000')return;
    saved=[color.value,...saved.filter(x=>x!==color.value)].slice(0,6);
    try{localStorage.setItem(local,JSON.stringify(saved));note.textContent='Gemt på denne skærm.'}catch{note.textContent='Kun gemt i denne visning.'}
    paints()
   });
   paints()
  }
  const schedule=add(controls,'div',null,'deviceSchedule');
  add(schedule,'strong',plug?'Timer og dagsplan':'Sluktimer');
  const schedules=[];
  function scheduleLine(action,label){
   const line=add(schedule,'div',null,'deviceTools');
   const timer=action==='timer';
   const value=input(line,label,timer?'number':'time');
   value.required=true;
   if(timer){value.min=1;value.max=1440;value.value='30'}
   const set=button(line,'Gem',()=>{
    if(!value.reportValidity())return;
    send(action,timer?value.valueAsNumber:Math.floor(value.valueAsNumber/60000),
     timer?'Sluk om '+value.value+' min.':label+' '+value.value)
   },action);
   set.setAttribute('aria-label','Gem · '+label);
   const clear=button(line,'Fjern',()=>send(action,-1,'Fjern · '+label),'cancel-'+action);
   clear.dataset.cancellation='1';
   const message=add(schedule,'small');
   schedules.push(t=>{
    const v=t[action];
    clear.hidden=!Number.isFinite(v);
    message.textContent=clear.hidden?'':timer?'Slukker '+new Date(v).toLocaleString('da-DK',{timeZone:'Europe/Copenhagen',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):
     label+' '+String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0')
   })
  }
  scheduleLine('timer','Sluk om (min.)');
  if(plug){scheduleLine('dailyOn','Tænd dagligt kl.');scheduleLine('dailyOff','Sluk dagligt kl.')}
  const error=add(schedule,'small');
  function update(){
   const v=row.raw;
   if(!confirm.hidden&&(fingerprint(v)!==promptState||v.unavailable)){
    cancel.click();note.textContent='Status er ændret. Kontrollér enheden igen.'
   }
   controls.setAttribute('aria-busy',String(pending));
   title.textContent=v.name+(v.room?' · '+v.room:'');
   power.textContent=v.on===true?'Sluk':v.on===false?'Tænd':'Ingen kontakt';
   for(const node of controls.querySelectorAll('input,button'))node.disabled=!v.writable&&!node.dataset.cancellation;
   power.disabled ||= typeof v.on!=='boolean';
   for(const fn of fields)fn(v);
   for(const fn of schedules)fn(v.timers||{});
   error.textContent=v.timers?.failed?'Seneste tidsstyring kunne ikke bekræftes.':''
  }
  update();return {update}
 }
 function sensorControls(){
  const climate=['climate','climate2'].includes(row.kind),heat=row.kind==='heat',second=row.kind==='climate2';
  const notice=add(body,'p',null,'deviceFeedback');
  const latest=add(body,'p');
  if(row.kind==='hueMotion')add(body,'small','Hue viser forbindelse, batteri og tilgængelige målinger.');
  if(row.kind==='smoke'||row.raw.kind==='smoke')add(body,'small','Alarmstatus vises ikke her.');
  const chart=add(body,'div',null,'deviceGraph');
  let span=24,editor,edit,limits,previous,save,feedback;
  if(climate||heat){
   const bar=add(body,'div',null,'deviceTools');
   for(const hours of [1,24]){
    const b=button(bar,hours+' t',()=>{
     span=hours;
     for(const other of bar.children)other.setAttribute('aria-pressed',String(other===b));
     update()
    });
    b.setAttribute('aria-pressed',String(hours===span))
   }
  }
  if(climate){
   edit=button(body,'Advarselsgrænser',()=>{
    editor.hidden=!editor.hidden;
    edit.setAttribute('aria-expanded',String(!editor.hidden));
    if(editor.hidden)return;
    const data=ctx.snapshot()?.data;
    previous={room:second?data?.room2:data?.room,limits:data?.[second?'limits2':'limits']||[null,null,null,null]};
    limits.forEach((f,i)=>f.value=previous.limits[i]??'');
    feedback.textContent='';limits[0].focus()
   },'limits');
   editor=add(body,'div',null,'deviceEdit');editor.hidden=true;
   const box=add(editor,'div',null,'deviceBounds');
   limits=['Min. °C','Maks. °C','Min. fugt %','Maks. fugt %'].map((title,i)=>{
    const f=input(box,title,'number');f.min=i<2?-50:0;f.max=100;f.step='any';f.placeholder='Fra';return f
   });
   add(editor,'small','Tomt felt slår grænsen fra. Gælder på alle skærme.');
   save=button(editor,'Gem grænser',async()=>{
    if(!previous?.room||!limits.every(v=>v.reportValidity()))return;
    const values=limits.map(f=>f.value===''?null:f.valueAsNumber);
    if([0,2].some(i=>values[i]!=null&&values[i+1]!=null&&values[i]>=values[i+1])){
     feedback.textContent='Min. skal være lavere end maks.';return
    }
    const c=new AbortController(),timeout=setTimeout(()=>c.abort(),8000);
    for(const f of [...limits,edit,save])f.disabled=true;
    try{
     const response=await fetch('/familie/indeklima',{method:'POST',headers:{'X-Familie':'1','Content-Type':'application/json'},
      body:JSON.stringify({sensor:second?2:1,room:previous.room,previous:previous.room,previousLimits:previous.limits,limits:values}),signal:c.signal});
     const data=await response.json();
     if(!response.ok){feedback.textContent=data.error||'Kunne ikke gemme';return}
     feedback.textContent='Grænser gemt';previous.limits=values
    }catch{feedback.textContent='Ændring ikke bekræftet. Kontrollér grænserne.'}
    finally{
     clearTimeout(timeout);
     for(const f of [...limits,edit,save])f.disabled=false;
     if(!stopped)document.dispatchEvent(new Event('familyOverview'))
    }
   },'saveLimits');
   feedback=add(editor,'p');feedback.setAttribute('role','status')
  }
  function draw(rows,now,index,label,unit){
   const from=now-span*3600000;
   const samples=rows.filter(v=>v[0]>=from&&v[0]<=now&&Number.isFinite(v[index]));
   if(!samples.length)return;
   const numbers=samples.map(v=>v[index]),min=Math.min(...numbers),max=Math.max(...numbers);
   const area=add(chart,'div');
   add(area,'strong',label);
   add(area,'small','Min. '+dec(min)+unit+' · Maks. '+dec(max)+unit);
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 320 66');
   svg.setAttribute('aria-hidden','true');
   area.append(svg);
   const path=document.createElementNS(svg.namespaceURI,'path');
   path.setAttribute('d',samples.map(([time,...values],i)=>{
    const x=3+(time-from)/(now-from)*314;
    const y=max===min?33:61-(values[index-1]-min)/(max-min)*56;
    return (i===0||time-samples[i-1][0]>600000?'M':'L')+x.toFixed(1)+' '+y.toFixed(1)+'h.1'
   }).join(' '));
   svg.append(path)
  }
  function update(){
   const s=ctx.snapshot(),data=s?.data,r=row.raw;
   const messages=[];
   if(row.battery!=null&&row.battery<=20)messages.push('Lavt batteri');
   if(r.online===false)messages.push('Ingen kontakt');
   const alert=s?.sensors?.find(v=>v.key===row.kind)?.alert;
   if(alert)messages.push(alert);
   notice.textContent=messages.join(' · ');
   if(row.kind==='hueMotion'){
    const stamp=t=>t?' ('+new Date(t).toLocaleString('da-DK',{timeZone:'Europe/Copenhagen',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+')':'';
    latest.textContent=[Number.isFinite(r.temperature)&&dec(r.temperature)+' °C'+stamp(r.temperatureAt),
     Number.isFinite(r.lux)&&dec(r.lux)+' lux'+stamp(r.lightAt)].filter(Boolean).join(' · ');
    return
   }
   const at=heat?data?.tado?.at:row.kind==='hueMotion'?null:data?.at;
   latest.textContent=[Number.isFinite(r.temperature)&&dec(r.temperature)+' °C',Number.isFinite(r.humidity)&&dec(r.humidity)+' %',
    Number.isFinite(r.lux)&&dec(r.lux)+' lux',at&&'Opdateret '+localClock(at)].filter(Boolean).join(' · ');
   if(edit)edit.disabled=!data?.room||save.disabled;
   if(!climate&&!heat)return;
   const now=data?.now||Date.now();
   const rows=heat?(data?.tadoHistory||[]).flatMap(([at,values])=>{
    const v=values.find(([id])=>'heat:'+id===row.id);
    return v?[[at,v[1],v[2]]]:[]
   }):[...(data?.[second?'history2':'history']||[])];
   if(at&&at>(rows.at(-1)?.[0]||0))rows.push([at,r.temperature,r.humidity]);
   chart.replaceChildren();
   draw(rows,now,1,'Temperatur','°');
   draw(rows,now,2,'Luftfugtighed',' %');
   if(!chart.firstChild)add(chart,'small','Ingen målinger i perioden')
  }
  update();return {update}
 }
}
