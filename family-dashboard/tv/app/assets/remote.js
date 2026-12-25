(() => {
  if (window.familieTv) return true;
  // Scope movement to the top dialog and restore focus after the page redraws controls.
  const by = id => document.getElementById(id);
  if (!by('daytab') || !by('home')) return false;
  const style = document.createElement('style');
  style.textContent = `
    * {scroll-margin:12px}
    #addPictures, #userPictures, #pictureBox h2:last-of-type {display:none!important}
    #tv-cursor {position:fixed;z-index:2147483646;pointer-events:none;border:4px solid #ffdc65;
      box-shadow:0 0 0 2px #142733,inset 0 0 0 2px #142733,0 5px 16px #07152544}
    body :focus {outline:none!important}
    #calList,#wxHours {scrollbar-width:thin}
  `;
  document.head.append(style);
  const dinner = document.createElement('button');
  dinner.id='askDinner';
  dinner.textContent='Spørg familien';
  dinner.title='Spørg om aftensmad i dag eller næste uge';
  // Offer the conversation without opening the keyboard or interrupting the TV.
  const prompt=by('weeklyPrompt');
  if(prompt){
    const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Copenhagen',weekday:'short',hour:'2-digit',hourCycle:'h23'});
    const offer=()=>{
      const parts=clock.formatToParts(new Date());
      const sunday=parts.some(p=>p.type==='weekday' && p.value==='Sun');
      const morningOver=parts.some(p=>p.type==='hour' && Number(p.value)>=10);
      const missing=!prompt.hidden && /mangler svar/.test(prompt.textContent);
      const highlight=sunday && morningOver && missing;
      dinner.textContent=highlight?'Spørg om ugen':'Spørg familien';
      dinner.style.boxShadow=highlight?'inset 0 0 0 2px #ffdc65':'';
    };
    new MutationObserver(offer).observe(prompt,{childList:true,attributes:true,attributeFilter:['hidden']});
    setInterval(offer,60000);
    offer();
  }
  dinner.style.whiteSpace='nowrap';
  if(by('photosBtn'))by('photosBtn').after(dinner);
  const microphone = document.createElement('button');
  microphone.id='tvMicrophone';
  microphone.textContent='Mikrofontest · Ja / Nej';
  microphone.style.cssText='display:block;width:100%;margin:12px 0;padding:12px;border-radius:12px;background:#165860;color:white;font:inherit';
  const dictation = microphone.cloneNode(false);
  dictation.id='tvDictation';
  dictation.textContent='Diktering · Ja / Nej';
  const tvClock = microphone.cloneNode(false);
  tvClock.id='tvClock';
  tvClock.textContent='Skærmur · Vis over andre apps';
  if(by('themePicker'))by('themePicker').before(tvClock, dictation, microphone);
  const ring = document.createElement('div');
  ring.id='tv-cursor'; ring.setAttribute('aria-hidden','true');
  document.body.append(ring);
  const visible = el => el && el.isConnected && !el.disabled && el.getClientRects().length &&
    getComputedStyle(el).visibility!=='hidden' && !el.closest('[hidden],[inert]');
  const rect = el => el.getBoundingClientRect();
  const box = el => el.matches('input[type=radio],input[type=checkbox]') && el.closest('label') || el;
  function layer() {
    for (const id of ['lightbox','radioPanel','wxView','agenda','pictures','overlay','sonosPanel']) {
      if(visible(by(id)))return id==='sonosPanel' && visible(by('sConfirm')) ? by('sConfirm') : by(id);
    }
    return document.body;
  }
  function items(scope) {
    return [...scope.querySelectorAll('button,[role=button],input:not([type=file]),select,#calList,#wxHours')]
      .filter(el=>visible(box(el)) && !el.disabled && !el.closest('[hidden]') &&
        (!el.matches('#calList,#wxHours') || el.scrollHeight > el.clientHeight+1));
  }
  let current, root, index=0, lastId, frame=0;
  const saved = new Map();
  function paint() {
    frame=0;
    if (!current || !visible(box(current))) {ring.hidden=true;return}
    const target=box(current), r=rect(target);
    const pad=r.width>innerWidth*.85 ? -5 : 2;
    const left=Math.max(3,r.left-pad), top=Math.max(3,r.top-pad);
    const width=Math.min(innerWidth-3,r.right+pad)-left, height=Math.min(innerHeight-3,r.bottom+pad)-top;
    ring.hidden=width<4 || height<4;
    Object.assign(ring.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px',
      borderRadius:Math.min(height/2,Math.max(9,parseFloat(getComputedStyle(target).borderRadius)||0)+2)+'px'});
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(paint)}
  function select(el,list) {
    if(!el)return;
    const old=current;
    current=el; index=list.indexOf(el); lastId=el.id;
    if(old && old!==el && old===document.activeElement) old.blur();
    if(el.matches('button,[role=button]'))el.focus({preventScroll:true});
    box(el).scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    schedule();
  }
  function sync() {
    const next=layer(), list=items(next);
    if(next!==root){
      if(root)saved.set(root,{el:current,index,id:lastId});
      root=next;
      const back=saved.get(root);
      const preferred=root===document.body?by('daytab'):root.querySelector('button.close,#sNo');
      select((back && (list.includes(back.el)?back.el:list.find(e=>e.id && e.id===back.id)||list[back.index])) ||
             (list.includes(preferred)?preferred:list[0]),list);
    }else if(!list.includes(current)){
      select(list.find(e=>e.id && e.id===lastId) || list[Math.min(index,list.length-1)],list);
    }
    return list;
  }
  function move(key,list){
    const horizontal=key==='Left'||key==='Right';
    const sign=key==='Left'||key==='Up'?-1:1;
    const a=rect(box(current));
    if(!horizontal && current.matches('#calList,#wxHours')){
      if(sign>0?current.scrollTop+current.clientHeight<current.scrollHeight-2:current.scrollTop>1){
        current.scrollTop+=sign*current.clientHeight*.78;return;
      }
    }
    if(horizontal && current.matches('input[type=range]')){
      if(sign>0)current.stepUp();else current.stepDown();
      for(const type of ['input','change'])current.dispatchEvent(new Event(type,{bubbles:true}));
      return;
    }
    // Compare edges along the requested axis, penalizing gaps across rows or columns.
    const axis = r=> horizontal?[r.left,r.right,r.top,r.bottom]:[r.top,r.bottom,r.left,r.right];
    const [lo,hi,u,v]=axis(a);
    let winner, best=Infinity;
    for(const el of list) {
      if(el===current)continue;
      const [l,h,p,q]=axis(rect(box(el)));
      const advance=sign*((l+h)-(lo+hi))/2;
      if(advance<4)continue;
      const space=sign>0?l-hi:lo-h;
      if(space< -Math.min(hi-lo,h-l)*.48)continue;
      const cross=Math.max(0,p-v,u-q);
      const offset=Math.abs((p+q-u-v)/2);
      const score=Math.max(0,space)+cross*2.8+offset*.32+(cross>0?32:0);
      if(score<best){best=score;winner=el}
    }
    if(winner) select(winner,list);
    else if(!horizontal){
      const scroller=current.closest('.sheet')||document.scrollingElement;
      scroller.scrollBy(0,sign*scroller.clientHeight*.65);
    }
  }
  function key(k){
    const list=sync();
    if(k==='Back'){
      if(root===document.body){
        if(!visible(by('plan')))return false;
        by('daytab').click();select(by('daytab'),items(root));
      }else (root.querySelector('button.close,#sNo')||by('sClose')).click();
    }else if(!current)return false;
    else if(k==='OK'){
      if(current===dinner)return 'dinner';
      if(current===tvClock)return 'clock';
      if(current===dictation)return 'dictation';
      if(current===microphone)return 'microphone';
      if(current.matches('select,input:not([type=checkbox]):not([type=radio]):not([type=range])')){
        current.focus();return 'native';
      }
      current.click();
    }else move(k,list);
    sync();schedule();return true;
  }
  function clockSpace(corner,size) {
    const week=by('week'), wake=by('wakeHub');
    if(!week)return;
    const space=(26+3*size)+'px';
    week.style.paddingRight=corner===0?space:'';
    week.style.paddingLeft=corner===1?space:'';
    if(wake)wake.style.paddingBottom=corner===0||corner===1?(24+1.4*size)+'px':'';
    schedule();
  }
  // The photo frame wraps familieTv with its own remote navigation object.
  window.familieClockSpace=clockSpace;
  window.familieTv={key,get selected(){return current}};
  addEventListener('resize',schedule);
  addEventListener('scroll',schedule,true);
  new MutationObserver(()=>{
    if(!current || !current.isConnected || layer()!==root || !visible(box(current)))sync();
    schedule();
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','disabled']});
  sync();paint();return true;
})()
