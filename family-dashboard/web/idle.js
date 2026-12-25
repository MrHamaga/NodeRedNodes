// The TV app injects its remote and cursor together after the page loads.
// The Nest Hub is identified separately by the dashboard heartbeat.
const tvReady=new MutationObserver(()=>{
  if(window.familieTv)enablePhotoFrame(window.familieTv)
});
tvReady.observe(document.body,{childList:true});

function enablePhotoFrame(remote) {
  tvReady.disconnect();
  const label=by('frameLabel'), delay=by('frameDelay');
  if(!label.hidden)return;
  label.hidden=false;
  const key='familie.frameMinutes';
  try {
    const stored=localStorage.getItem(key);
    if(Array.from(delay.options).some(option=>option.value===stored))delay.value=stored;
  } catch {}
  delay.onchange=()=>{
    try { localStorage.setItem(key,delay.value) }
    catch {
      by('themeStatus').textContent='Valget gælder kun, indtil siden genindlæses.';
      by('themeStatus').hidden=false;
    }
    reset()
  };

  const wake=by('wakeHub'), hero=wake.parentElement, photo=by('scenery');
  const cursor=remote && by('tv-cursor');
  let lastAction=Date.now(), stamp='', lastCalendar;
  function reset(){lastAction=Date.now()}
  function leave(){
    reset();
    if(wake.hidden)return;
    hero.classList.remove('framing');
    wake.hidden=true;
    if(cursor)cursor.style.visibility='';
    if(remote)remote.selected?.focus({preventScroll:true});
    stamp='';
  }
  if(remote){
    remote=window.familieTv=tvProfiles(dialogNavigation(remote));
    // Android calls key() directly, bypassing DOM keydown events.
    const key=remote.key;
    remote.key=action=>{
      reset();
      if(wake.hidden)return key(action);
      leave();
      return true
    };
  }
  // Keep the full-screen button in place through pointer-up so no tap
  // can land on a dinner reply, player control or the photo viewer.
  wake.onclick=event=>{event.stopPropagation();leave()};
  for(const name of ['pointerdown','touchstart','click','keydown','input','wheel']){
    document.addEventListener(name,reset,{capture:true,passive:true});
  }
  document.addEventListener('keydown',event=>{
    if(wake.hidden)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    leave()
  },true);
  document.addEventListener('visibilitychange',leave);
  photo.addEventListener('error',leave);

  function caption(){
    const time=by('clock').textContent;
    const signature=[time,by('date').textContent,by('wxLine').innerHTML,cal.mode,calendarFailed].join('|');
    if(stamp===signature && lastCalendar===cal)return;
    stamp=signature;
    lastCalendar=cal;
    by('frameClock').textContent=time;
    by('frameDate').textContent=by('date').textContent;
    const weather=by('frameWeather');
    weather.replaceChildren();
    for(const item of by('wxLine').querySelectorAll('svg,b'))weather.append(item.cloneNode(true));
    const current=!calendarFailed && (cal.mode==='time'||cal.mode==='titles') &&
      Date.now()-Date.parse(cal.at)<30*3600000 && cal.until>iso(today);
    const next=current && getEvents(-1).find(a=>a[1].length===10 ?
      a[1]>iso(today) : Date.parse(a[1])>Date.now());
    by('frameNext').hidden=!next;
    by('frameWhen').textContent=next?eventTime(next):'';
    by('frameEvent').textContent=next?calText(next):'';
  }
  function tick(){
    if(document.hidden || !+delay.value || view!=='home' || draft || saving || busy ||
       viewer || photo.hidden || !hero.classList.contains('photo') ||
       document.querySelector('.overlay:not([hidden]),#gardenPanel[open]')){
      leave();
      return
    }
    if(wake.hidden){
      if(Date.now()-lastAction<Number(delay.value)*60000)return;
      hero.classList.add('framing');
      wake.hidden=false;
      if(cursor)cursor.style.visibility='hidden';
      wake.focus({preventScroll:true});
    }
    caption()
  }
  setInterval(tick,1000);
}
