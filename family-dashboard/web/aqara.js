// Indoor readings stay available even when the outdoor forecast fails.
;(()=>{
 const weather=by('weather'),label=weather.getAttribute('aria-label');
 const line=document.createElement('span'),panel=document.createElement('section');
 line.id='indoor';
 panel.id='aqara';
 panel.setAttribute('aria-label','Aqara');
 line.hidden=panel.hidden=true;
 weather.append(line);
 const chart=document.createElement('section');
 chart.id='climateChart';
 chart.hidden=true;
 chart.innerHTML='<div class="climateHead"><strong>Periode</strong><button type="button" id="climateSpan" aria-label="Vis den seneste time">24 t</button><output id="climateReadout"></output></div>'+
  '<div id="climateLegend" role="group" aria-label="Vælg målinger til sammenligning"></div>'+
  '<div class="climateBody"><div class="climatePlot"><div class="climateSeries"></div><div class="climateSeries"></div>'+
  '<div class="climateAxis"></div><i hidden></i>'+
  '<input type="range" min="0" max="1440" value="1440" aria-label="Tidspunkt for indeklima"></div>'+
  '<table id="climateRange" aria-label="Laveste og højeste målinger de seneste 24 timer">'+
  '<thead><tr><th rowspan="2" scope="col">Sidste 24 t</th><th colspan="2" scope="colgroup">Temp. °C</th><th colspan="2" scope="colgroup">Fugt %</th></tr>'+
  '<tr><th scope="col">Min.</th><th scope="col">Maks.</th><th scope="col">Min.</th><th scope="col">Maks.</th></tr></thead>'+
  '<tbody></tbody></table></div>';
 // Weather opens on the forecast. Hjem hides it and starts at the same sensor summary.
 by('detailBox').append(chart,panel);
 const roomNames=new Map(__TADOROOMS__);
 const motionRoom=__MOTIONROOM__;
 const order=[...roomNames.keys()];
 const rank=r=>roomNames.has(r.label)?order.indexOf(r.label):order.length;
 const heat=document.createElement('section');
 heat.id='tado';
 heat.hidden=true;
 heat.innerHTML='<div id="climateSummary" role="group" aria-label="Indeklima nu"></div>'+
  '<div id="sensorWarnings" role="status" hidden></div><div class="sensorBar"><small id="climateTimes"></small>'+
  '<button type="button" id="moveSensor" aria-expanded="false" aria-controls="sensorEditor">Rum og advarsler</button></div>'+
  '<div id="sensorEditor" hidden><label id="sensorChoice" hidden>Sensor<select id="sensorPick"></select></label>'+
  '<label for="sensorRoom">Hvor står Aqara-sensoren?</label>'+
  '<select id="sensorRoom"></select>'+
  '<fieldset><legend>Advarsler på skærmen</legend>'+
  ['Min. °C','Maks. °C','Min. fugt %','Maks. fugt %'].map((title,i)=>
   '<label>'+title+'<input type="number" inputmode="decimal" min="'+(i<2?-50:0)+'" max="100" step="any" placeholder="Fra"></label>').join('')+
  '</fieldset><small>Lad feltet stå tomt for at slå grænsen fra.</small>'+
  '<div><button type="button" id="cancelRoom">Annuller</button><button type="button" id="saveRoom">Gem</button></div>'+
  '<small>Gælder på alle skærme. Grafen følger sensoren.</small></div>'+
  '<div id="roomFeedback" role="status"></div>'+
  '<button id="heatToggle" type="button" aria-expanded="false" aria-controls="heatDetails">'+
  '<strong>Målinger pr. rum</strong><span></span><i aria-hidden="true"></i></button>'+
  '<div id="heatDetails" hidden><table aria-label="Temperatur og luftfugtighed pr. rum"><thead><tr>'+
  '<th>Rum</th><th>Nu</th><th>Fugt</th><th>Mål</th><th>Status</th>'+
  '</tr></thead><tbody></tbody></table></div>';
 chart.before(heat);
 chart.insertAdjacentHTML('beforebegin','<button id="chartToggle" type="button" aria-expanded="false" aria-controls="climateChart" hidden>'+
  '<strong>Grafer og døgnoversigt</strong><i aria-hidden="true"></i></button>');
 const toggle=by('heatToggle'),details=by('heatDetails');
 const chartToggle=by('chartToggle');
 const editor=by('sensorEditor'),select=by('sensorRoom'),move=by('moveSensor'),save=by('saveRoom');
 let room='Spisestue',room2='',originalRoom,originalLimits,aq=null,tado=null,heatExpiry,seenTado=false;
 const pick=by('sensorPick'),fields=[...editor.querySelectorAll('input')];
 const empty=[null,null,null,null];
 let limits=empty,limits2=empty;
 function loadSensor(){
  originalRoom=pick.value==='2'?room2:room;
  originalLimits=pick.value==='2'?limits2:limits;
  select.value=originalRoom;
  fields.forEach((field,i)=>field.value=originalLimits[i]??'');
  by('roomFeedback').textContent='';
 }
 pick.onchange=loadSensor;
 function expand(button,open){
  const section=by(button.getAttribute('aria-controls'));
  section.hidden=!open;
  button.setAttribute('aria-expanded',String(open));
  if(open&&section.getBoundingClientRect().bottom>by('detailBox').getBoundingClientRect().bottom)
   button.scrollIntoView({block:'start'});
 }
 for(const button of [toggle,chartToggle])
  button.onclick=()=>expand(button,button.getAttribute('aria-expanded')!=='true');
 function edit(open){
  editor.hidden=!open;
  move.setAttribute('aria-expanded',String(open));
  by('roomFeedback').textContent='';
  if(!open)return;
  pick.replaceChildren(new Option('Aqara 1 · '+room,'1'));
  if(room2)pick.add(new Option('Aqara 2 · '+room2,'2'));
  by('sensorChoice').hidden=!room2;
  select.textContent='';
  const names=__SENSORROOMS__;
  for(const name of names)
   select.add(new Option(name,name));
  for(const name of [room,room2])if(name&&!names.includes(name))select.add(new Option(name,name));
  loadSensor();
  editor.scrollIntoView({block:'nearest'});
 }
 move.onclick=()=>edit(editor.hidden);
 by('cancelRoom').onclick=()=>{edit(false);move.focus()};
 save.onclick=async()=>{
  const next=select.value,feedback=by('roomFeedback');
  if(!next){feedback.textContent='Vælg et rum';return}
  const sensor=+pick.value;
  for(const field of fields)if(!field.reportValidity())return;
  const nextLimits=fields.map(field=>field.value===''?null:field.valueAsNumber);
  if([0,2].some(i=>nextLimits[i]!=null&&nextLimits[i+1]!=null&&nextLimits[i]>=nextLimits[i+1])){
   feedback.textContent='Min. skal være lavere end maks.';return
  }
  const controls=[save,select,move,by('cancelRoom'),pick,...fields];
  controls.forEach(c=>c.disabled=true);
  feedback.textContent='Gemmer…';
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),6000);
  try{
   const response=await fetch('/familie/indeklima',{method:'POST',headers:{'X-Familie':'1','Content-Type':'application/json'},
    body:JSON.stringify({room:next,previous:originalRoom,sensor,limits:nextLimits,previousLimits:originalLimits}),signal:controller.signal});
   const data=await response.json();
   if(response.status===409){edit(false);refresh()}
   if(!response.ok||data[sensor===2?'room2':'room']!==next){feedback.textContent=data.error||'Kunne ikke gemme rum';return}
   edit(false);
   render({...aq,...data,limits:data.limits||empty,limits2:data.limits2||empty});
   feedback.textContent='Gemt · '+next;
   refresh();
  }catch{feedback.textContent='Kunne ikke bekræfte ændringen. Tjek forbindelsen.'}
  finally{
   clearTimeout(timeout);
   controls.forEach(c=>c.disabled=false);
   if(editor.hidden&&!by('wxView').hidden)move.focus();
  }
 };
 function showHeat(data){
  clearTimeout(heatExpiry);
  if(data)seenTado=true;
  tado=data;
  if(data?.radiators)heatExpiry=setTimeout(()=>showHeat(null),data.validFor);
  drawRooms();
 }
 function drawSummary(list){
  const overview=by('climateSummary');
  overview.replaceChildren();
  for(const {name,reading} of list){
   const card=document.createElement('div'),title=document.createElement('strong');
   title.textContent=name;
   card.append(title);
   if(!reading)card.append('Ingen kontakt');
   else for(const [label,n,unit] of [['Temperatur',reading.temperature,' °C'],['Luftfugtighed',reading.humidity,' %']]){
    const metric=document.createElement('div'),caption=document.createElement('small');
    caption.textContent=label;
    metric.append(caption,value(n,unit));
    card.append(metric);
   }
   overview.append(card);
  }
 }
 function drawRooms(listOfSensors=sensors()){
  heat.hidden=!known&&!seenTado;
  if(heat.hidden)return;
  const list=tado?.radiators||[],summary=toggle.querySelector('span');
  const body=details.querySelector('tbody');
  body.textContent='';
  move.hidden=!known;
  const active=list.filter(r=>r.heating===true).length;
  summary.textContent=!list.length?(seenTado?'tado° · Ingen forbindelse':'Aqara'):
    list.every(r=>typeof r.heating==='boolean')?active+' af '+list.length+' varmer':'tado° · Mangler data';
  const times=[];
  if(list.length)times.push('tado° '+localClock(tado.at));
  if(known)times.push('Aqara '+(aq?.connected?localClock(aq.at):'· Ingen forbindelse'));
  by('climateTimes').textContent=times.join(' · ');
  function add(name,source,reading,state){
   const row=body.insertRow(),label=document.createElement('th'),device=document.createElement('small');
   label.scope='row';
   label.textContent=name;
   device.textContent=source;
   label.append(device);
   row.append(label);
   const sensor=source==='Aqara';
   row.className=sensor?'sensorReading':reading.heating?'heating':'radiator';
   for(const field of [value(reading.temperature,'°'),value(reading.humidity,' %'),sensor?'–':value(reading.target,'°'),state])
    row.insertCell().textContent=field;
  }
  const pending=known?[...listOfSensors]:[];
  function addSensors(name){
   for(const sensor of [...pending]){
    if(name&&name.localeCompare(sensor.name,'da',{sensitivity:'base'})!==0)continue;
    add(sensor.name,'Aqara',sensor.reading||{},!sensor.reading?'Offline':sensor.alert?'Advarsel':'Sensor');
    pending.splice(pending.indexOf(sensor),1);
   }
  }
  for(const r of [...list].sort((a,b)=>rank(a)-rank(b))){
   const name=roomNames.get(r.label);
   const state=r.heating?'Varmer':r.off?'Slukket':r.heating===false?'Hviler':'Ukendt';
   add(name||'…'+r.label,name?'tado° · …'+r.label:'tado°',r,state);
   if(name)addSensors(name);
  }
  addSensors();
 }
 function sensors(){
  const list=[[room,'climate',limits]];
  if(room2)list.push([room2,'climate2',limits2]);
  return list.map(([name,key,bounds])=>{
   const reading=aq?.connected&&aq[key]?.online?aq[key]:null;
   const warnings=[];
   for(const [field,i,label,unit] of [['temperature',0,'Temperatur',' °C'],['humidity',2,'Fugt',' %']]){
    const n=reading?.[field];
    if(!Number.isFinite(n))continue;
    if(bounds[i]!=null&&n<bounds[i])warnings.push(label+' under '+dec(bounds[i])+unit);
    if(bounds[i+1]!=null&&n>bounds[i+1])warnings.push(label+' over '+dec(bounds[i+1])+unit);
   }
   return {name,key,reading,alert:warnings.join(' · ')};
  });
 }
 function showWarnings(list){
  const area=by('sensorWarnings');
  const warnings=list.filter(s=>s.alert).map(s=>s.name+' · '+s.alert);
  area.hidden=!warnings.length;
  const text=warnings.join('\n');
  if(area.textContent!==text)area.textContent=text;
  const bar=by('birdPanel')?.querySelector('.birdBar');
  if(!bar)return;
  let badge=by('birdClimate');
  const sensor=list.find(s=>s.name==='Fuglerum');
  const preview=by('birdOpen')?.querySelector('small');
  if(!sensor){if(badge&&preview)preview.textContent='Åbn i fuld skærm';badge?.remove();return}
  if(!badge){
   badge=document.createElement('span');
   badge.id='birdClimate';
   bar.firstElementChild.append(badge);
  }
  const c=sensor.reading;
  const detail=c?value(c.temperature,'°')+' · '+value(c.humidity,' %'):'Ingen kontakt';
  badge.textContent=(sensor.alert?'⚠ ':'')+detail;
  if(preview)preview.textContent='Fuglerum · '+badge.textContent;
  badge.title='Fuglerum · '+(sensor.alert||detail);
  badge.setAttribute('aria-label',sensor.alert?badge.title+' · '+detail:badge.title);
  badge.classList.toggle('outside',!!sensor.alert);
 }
 const plot=chart.querySelector('.climatePlot'),cursor=plot.querySelector('i'),slider=plot.querySelector('input');
 const legend=by('climateLegend'),readout=by('climateReadout');
 const day=86400000,gap=450000;
 let span=day;
 let end=0,selected=null,lines=[],chartRoom=null;
 let known=false,request=0,expiry;
 const value=(n,unit)=>Number.isFinite(n)?dec(n)+unit:'–';
 const xAt=t=>100*(1-(end-t)/span);
 const zoom=by('climateSpan');
 zoom.onclick=()=>{
  span=span===day?3600000:day;
  slider.max=span/60000;
  selected=null;
  zoom.textContent=span===day?'24 t':'1 t';
  zoom.setAttribute('aria-label',span===day?'Vis den seneste time':'Vis de seneste 24 timer');
  paintHistory();
 };
 function inspect(){
  const t=selected===null?end:end-span+selected*60000;
  cursor.hidden=selected===null;
  if(!cursor.hidden)cursor.style.left=xAt(t)+'%';
  const descriptions=[];
  let first=Infinity;
  for(const line of lines){
   const rows=line.rows.filter(a=>a[0]>=end-span);
   if(line.active&&rows.length)first=Math.min(first,rows[0][0]);
   const near=rows.reduce((best,row)=>!best||Math.abs(row[0]-t)<Math.abs(best[0]-t)?row:best,null);
   const reading=near&&Math.abs(near[0]-t)<=gap/2?near:null;
   const text=reading?value(reading[1],'°')+' · '+value(reading[2],' %'):'Ingen måling';
   line.button.lastElementChild.textContent=text;
   if(line.active)descriptions.push(line.name+' '+text);
  }
  readout.textContent=selected!==null?localClock(t):!Number.isFinite(first)?'Venter på målinger':
   first>end-span+gap?'Siden kl. '+localClock(first):'Vælg et tidspunkt';
  if(selected===null)slider.value=slider.max;
  slider.setAttribute('aria-valuetext',localClock(t)+' · '+descriptions.join(' · '));
 }
 slider.oninput=()=>{selected=+slider.value;inspect()};
 slider.onblur=()=>{selected=null;inspect()};
 function series(el,index,name,unit,step){
  const active=lines.filter(line=>line.active);
  const values=active.flatMap(line=>line.rows.filter(a=>a[0]>=end-span).map(a=>a[index])).filter(Number.isFinite);
  const min=values.length?Math.min(...values):0,max=values.length?Math.max(...values):0;
  let low=Math.floor(min/step)*step,high=Math.ceil(max/step)*step;
  if(high-low<step*2){low-=step;high+=step}
  if(index===2){low=Math.max(0,low);high=Math.min(100,high)}
  const yAt=v=>5+90*(high-v)/(high-low);
  const top=values.length?dec(high):'–',bottom=values.length?dec(low):'–';
  el.innerHTML='<div class="climateScale"><b>'+name+'</b><span>'+top+'</span><span>'+bottom+'</span></div>'+
   '<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img"></svg>';
  const svg=el.querySelector('svg');
  svg.setAttribute('aria-label',name+(values.length?' fra '+value(min,unit)+' til '+value(max,unit):' · Ingen målinger'));
  for(const line of active){
   let path='',last=null;
   for(const row of line.rows){
    if(row[0]<end-span||!Number.isFinite(row[index])){last=null;continue}
    const x=xAt(row[0]).toFixed(3),y=yAt(row[index]).toFixed(2);
    path+=(last&&row[0]-last[0]<=gap?'L':'M')+x+' '+y+'l0 0';
    last=row;
   }
   if(!path)continue;
   const trace=document.createElementNS('http://www.w3.org/2000/svg','path');
   trace.setAttribute('d',path);
   trace.setAttribute('class',line.color);
   trace.setAttribute('aria-label',line.name);
   svg.append(trace);
   if(last){
    const dot=document.createElement('i');
    dot.className=line.color;
    dot.style.left=xAt(last[0])+'%';
    dot.style.top=yAt(last[index])+'%';
    el.append(dot);
   }
  }
 }
 // Keep the 24-hour comparison independent of the plot zoom and cursor.
 function drawRanges(){
  const body=by('climateRange').tBodies[0];
  body.textContent='';
  for(const line of lines){
   if(!line.active)continue;
   const row=body.insertRow(),label=document.createElement('th');
   row.className=line.color;
   label.scope='row';
   label.textContent=line.name;
   row.append(label);
   const recent=line.rows.filter(a=>a[0]>=end-day&&a[0]<=end);
   for(const index of [1,2]){
    const readings=recent.map(a=>a[index]).filter(Number.isFinite);
    row.insertCell().textContent=readings.length?dec(Math.min(...readings)):'–';
    row.insertCell().textContent=readings.length?dec(Math.max(...readings)):'–';
   }
  }
 }
 function paintHistory(){
  for(const line of lines)line.button.setAttribute('aria-pressed',String(line.active));
  drawRanges();
  series(plot.children[0],1,'Temp. °C',' °C',0.5);
  series(plot.children[1],2,'Fugt %',' %',1);
  plot.querySelector('.climateAxis').innerHTML=[0,1,2,3,4].map(i=>'<span>'+(i===4?'Nu':localClock(end-span+i*span/4))+'</span>').join('');
  inspect();
 }
 function drawHistory(data){
  if(!Array.isArray(data?.history)||!Number.isFinite(data.now)){
   chartToggle.hidden=true;
   expand(chartToggle,false);
   return;
  }
  end=data.now;
  const recent=a=>a[0]>=end-day&&a[0]<=end;
  function sensorRows(history,c){
   const rows=(history||[]).filter(recent);
   if(data.connected&&c?.online&&(Number.isFinite(c.temperature)||Number.isFinite(c.humidity))&&
      (!rows.length||data.at>rows[rows.length-1][0]))rows.push([data.at,c.temperature,c.humidity]);
   return rows;
  }
  const rows=sensorRows(data.history,data.climate);
  const samples=new Map();
  function record(time,id,t,h){
   if(!samples.has(id))samples.set(id,[]);
   const list=samples.get(id);
   if(!list.length||time>list[list.length-1][0])list.push([time,t,h]);
  }
  for(const [at,devices] of (data.tadoHistory||[]).filter(recent))
   for(const [id,t,h] of devices)record(at,id,t,h);
  for(const r of data.tado?.radiators||[])record(data.tado.at,r.label,r.temperature,r.humidity);
  const ids=[...samples.keys()].sort((a,b)=>rank({label:a})-rank({label:b})||a.localeCompare(b));
  const sources=[];
  if(known||rows.length)sources.push({id:'aqara',name:room2?'Aqara · '+room:'Aqara',rows,color:'trace0'});
  if(room2)sources.push({id:'aqara2',name:'Aqara · '+room2,rows:sensorRows(data.history2,data.climate2),color:'trace5'});
  for(const id of ids)sources.push({id,name:roomNames.get(id)||'…'+id,rows:samples.get(id),color:'trace'+(1+(order.includes(id)?order.indexOf(id):ids.indexOf(id))%4)});
  chartToggle.hidden=!sources.length;
  if(chartToggle.hidden){expand(chartToggle,false);return}
  // Keep the controls in place during polling so remote focus and choices survive.
  const selection=JSON.stringify([room,room2]);
  const sameRoom=chartRoom===selection;
  const matches=ids.filter(id=>[room,room2].includes(roomNames.get(id)));
  if(!sameRoom||sources.length!==lines.length||sources.some((s,i)=>s.id!==lines[i].id)){
   const previous=new Map(lines.map(line=>[line.id,line.active]));
   chartRoom=selection;
   legend.textContent='';
   for(const line of sources){
    const button=line.button=document.createElement('button');
    button.type='button';
    button.className=line.color;
    line.active=sameRoom&&previous.has(line.id)?previous.get(line.id):line.id.startsWith('aqara')||!matches.length||matches.includes(line.id);
    const caption=document.createElement('span');
    caption.textContent=line.name;
    button.title=line.id.startsWith('aqara')?(room2?line.name:'Aqara · '+room):'tado° · '+line.name;
    button.append(caption,document.createElement('small'));
    button.onclick=()=>{
     if(line.active&&lines.filter(l=>l.active).length===1)return;
     line.active=!line.active;
     paintHistory();
    };
    legend.append(button);
   }
   lines=sources;
   if(!lines.some(line=>line.active))lines[0].active=true;
  }else sources.forEach((s,i)=>{lines[i].rows=s.rows});
  paintHistory();
 }
 function render(data){
  if(typeof data?.connected==='boolean')known=true;
  if(data?.room&&room!==data.room){
   room=data.room;
   if(editor.hidden)by('roomFeedback').textContent='';
  }
  if(data?.room2)room2=data.room2;
  if(data?.room){limits=data.limits||empty;limits2=data.limits2||empty}
  aq=data;
  const list=sensors();
  if(known)drawSummary(list);
  drawRooms(list);
  showWarnings(list);
  document.dispatchEvent(new CustomEvent('familySensors',{detail:{data,room,room2,motionRoom,sensors:list}}));
  if(!known)return;
  panel.hidden=line.hidden=false;
  const {climate,motion,smoke,button}=data||{};
  const temperature=data?.connected&&climate?.online?climate.temperature:null;
  const humidity=data?.connected&&climate?.online?climate.humidity:null;
  const indoors=room+' '+value(temperature,'°');
  const percent=Number.isFinite(humidity)?Math.round(humidity)+' %':'';
  const place=document.createElement('span');
  place.textContent=room;
  line.textContent='';
  line.append(place,' '+value(temperature,'°')+(percent?' · '+percent:''));
  weather.setAttribute('aria-label',label+'. '+indoors+(percent?'. Luftfugtighed '+percent:'')+'. Vis indeklima og vejr');
  if(!data?.connected){
   panel.textContent='Aqara · Ingen forbindelse';
   return
  }
  panel.innerHTML='<strong>Aqara · Enheder</strong><div class="aqDevices"></div>';
  const devices=panel.lastElementChild;
  for(const [name,device] of [...list.map(s=>[s.name,data[s.key]]),[motionRoom||'Bevægelse',motion],['Røgalarm',smoke],['Miniknap',button]]){
   const row=document.createElement('div'),status=document.createElement('small');
   row.textContent=name;
   const battery=Number.isFinite(device?.battery)?'Batteri '+device.battery+' %':'Tilsluttet';
   status.textContent=!device?.online?'Ingen kontakt':battery;
   if(device===motion&&motion){
    row.className='aqMotion';
    const state=document.createElement('span');
    state.textContent=!motion.online?'Bevægelsessensor':motion.occupied===true?'Bevægelse registreret':
     motion.occupied===false?'Ingen bevægelse':'Bevægelse ukendt';
    if(motion.online&&motion.occupied===true)state.className='detected';
    row.append(state);
   }
   row.append(status);
   devices.append(row)
  }
 }
 async function refresh(){
  if(document.hidden)return;
  const id=++request,controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),4500);
  try{
   const open=!by('wxView').hidden;
   const overview=by('smartHome')&&!by('smartHome').hidden;
   const response=await fetch('/familie/vejr?aqara=1'+(open||overview?'&history=1':''),{headers:{'X-Familie':'1'},cache:'no-store',signal:controller.signal});
   const data=response.ok?await response.json():null;
   if(id!==request)return;
   clearTimeout(expiry);
   if(open)showHeat(data?.tado);
   render(data);
   if(open)drawHistory(data);
   if(data?.connected)expiry=setTimeout(()=>render(null),35000-data.age)
  }catch{if(id===request){render(null);showHeat(null);drawHistory(null)}}
  finally{clearTimeout(timeout)}
 }
 weather.addEventListener('click',()=>{
  selected=null;
  expand(toggle,false);
  expand(chartToggle,false);
  chartToggle.hidden=true;
  by('detailBox').scrollTop=0;
  refresh();
 });
 document.addEventListener('familyOverview',()=>{if(!by('smartHome').hidden)refresh()});
 document.addEventListener('visibilitychange',refresh);
 setInterval(refresh,10000);
 refresh()
})();
