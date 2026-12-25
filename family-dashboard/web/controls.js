// The same discard dialog works with touch, Escape and the TV's Back key.
const discardDialog=document.createElement('dialog');
discardDialog.id='discardDialog';
discardDialog.setAttribute('aria-labelledby','discardTitle');
discardDialog.innerHTML='<h2 id="discardTitle">Kassér ændringer?</h2><p></p>'+
 '<button id="keepDraft" autofocus>Fortsæt</button><button id="dropDraft">Kassér</button>';
document.body.append(discardDialog);
const discardOpen=()=>discardDialog.open;
function confirmDiscard(changed,discard,message='Du har ændringer, som ikke er gemt.'){
 if(discardOpen())return;
 if(!changed)return discard();
 discardDialog.querySelector('p').textContent=message;
 const keep=document.getElementById('keepDraft'),drop=document.getElementById('dropDraft');
 keep.onclick=()=>discardDialog.close();
 drop.onclick=()=>{discardDialog.close();discard()};
 discardDialog.showModal()
}

// The installed app handles home, playback and native input. The web page
// owns navigation inside forms so it can follow changing fields and footers.
function dialogNavigation(app){
 const by=id=>document.getElementById(id);
 const shown=e=>e&&e.isConnected&&e.getClientRects().length&&!e.closest('[hidden],[inert]')&&
  !e.disabled&&getComputedStyle(e).visibility!=='hidden'&&
  (!e.closest('details:not([open])')||e.matches('summary'));
 const box=e=>e.matches('input[type=checkbox],input[type=radio]')?e.closest('label')||e:e;
 const target=e=>box(e).getBoundingClientRect();
 function scope(){
  if(discardOpen())return discardDialog;
  if(shown(by('smartHome')))return by('smartHome');
  if(shown(by('weekly'))||shown(by('book')))return by('overlay');
  if(shown(by('sConfig'))&&!shown(by('sConfirm')))return by('sound');
  return null
 }
 const listOf=root=>[...root.querySelectorAll('button,summary,select,textarea,input:not([type=file])')].filter(shown);
 let current,root,screen,restore;
 function select(el){
  if(current){
   box(current).classList.remove('tvSelected');
   if(current!==el&&current===document.activeElement)current.blur()
  }
  current=el;
  document.body.classList.toggle('tvForm',!!el);
  if(!el)return;
  const item=box(el);
  item.classList.add('tvSelected');
  if(el.matches('button,summary'))el.focus({preventScroll:true});
  item.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  const sheet=item.closest('.sheet');
  if(!sheet)return;
  // A sticky footer can cover controls that scrollIntoView considers visible.
  for(const bar of sheet.querySelectorAll('#bookFoot,#weekFooter,.action,#weekAlert')){
   if(!shown(bar)||bar.contains(item)||getComputedStyle(bar).position!=='sticky')continue;
   const r=target(el),edge=bar.getBoundingClientRect();
   if(bar.id==='weekAlert'){
    if(r.top<edge.bottom&&(bar.compareDocumentPosition(item)&Node.DOCUMENT_POSITION_FOLLOWING))
     sheet.scrollTop-=edge.bottom-r.top+8
   }else if(r.bottom>edge.top-6)sheet.scrollTop+=r.bottom-edge.top+8
  }
 }
 function sync(){
  const next=scope();
  if(!next){if(current)select(null);root=screen=restore=null;return}
  if(next===discardDialog&&root!==next)restore=current;
  const controls=listOf(next);
  const marker=next===discardDialog||next===by('smartHome')?next:next===by('sound')?by('sConfig'):
   shown(by('weekly'))?by('weekBody').firstElementChild:by('bookContent').firstElementChild;
  const restored=root===discardDialog&&controls.includes(restore)?restore:null;
  if(next!==root||marker!==screen||!controls.includes(current)){
   const same=next===root,old=current;
   root=next;screen=marker;
   const first=selectors=>selectors.map(s=>controls.find(e=>e.matches(s))).find(Boolean);
   const preferred=first(['#keepDraft','#dishname','#recipeSearch','#recipeLink','#stapleName','#budgetAmount','#lineAmount',
    '#activityName','#tripDate','#planMode','.recipePage summary','#sPrefs']);
   const previous=same&&old&&controls.find(e=>old.id?e.id===old.id:
    old.dataset.week&&e.dataset.week===old.dataset.week&&e.dataset.n===old.dataset.n);
   const house=next===by('smartHome')&&(controls.find(e=>e===document.activeElement)||first(['#birdOpen']));
   select(house||restored||preferred||previous||first(['#weekNav [aria-pressed=true]','#bookTabs [aria-pressed=true]','button.close'])||controls[0])
  }
 }
 // Keep vertical movement within each column. Enter sticky actions only
 // after the last row, even when they are already visible over the list.
 function move(key){
  const list=listOf(root),vertical=key==='Up'||key==='Down',forward=key==='Down'||key==='Right';
  const foot='#weekFooter,#bookFoot,.action',inFoot=current.closest(foot);
  // A recipe can contain several screens of instructions with no buttons.
  // Keep the footer selection visible while paging through the text.
  if(vertical&&inFoot&&shown(by('book'))&&by('bookContent').querySelector('.recipePage')){
   const sheet=current.closest('.sheet');
   const room=forward?sheet.scrollHeight-sheet.clientHeight-sheet.scrollTop:sheet.scrollTop;
   if(room>1){
    sheet.scrollTop+=(forward?1:-1)*Math.max(80,(sheet.clientHeight-inFoot.offsetHeight)*.75);
    return
   }
  }
  const axis=r=>vertical?[r.top,r.bottom,r.left,r.right]:[r.left,r.right,r.top,r.bottom];
  const [a,b,x,y]=axis(target(current));
  let best=Infinity,winner;
  for(const e of list){
   if(e===current)continue;
   const footer=e.closest(foot);
   const [c,d,u,v]=axis(target(e));
   const cross=Math.max(0,u-y,x-v),offset=Math.abs(u+v-x-y)/2;
   let distance=forward?c-b:a-d,penalty=0;
   if(footer!==inFoot){
    if(!vertical||forward!==!!footer)continue;
    penalty=100000;
    distance=footer?0:-d
   }else if(distance< -Math.min(d-c,b-a)*.45)continue;
   if(!vertical&&cross>0)continue;
   const score=penalty+distance+cross*2+offset*.32;
   if(score<best){best=score;winner=e}
  }
  if(winner)select(winner)
 }
 function key(k){
  const garden=by('gardenPanel');
  if(garden?.open)return garden.gardenKey(k);
  const bird=by('birdPanel');
  if(bird?.open)return bird.birdKey(k);
  sync();
  if(root===by('smartHome')&&k==='Back'){by(by('houseBack').hidden?'houseClose':'houseBack').click();sync();return true}
  if(discardOpen()&&k==='Back'){discardDialog.close();sync();return true}
  if(k==='Back'&&shown(by('overlay'))){closeSheet();sync();return true}
  if(!current||k==='Back'){
   const result=app.key(k);sync();return result
  }
  if(k==='OK'){
   if(current.matches('select,textarea,input:not([type=checkbox]):not([type=radio])')){
    current.focus({preventScroll:true});return 'native'
   }
   current.click()
  }else move(k);
  sync();return true
 }
 const observer=new MutationObserver(sync);
 for(const id of ['overlay','sonosPanel','discardDialog','smartHome']){
  observer.observe(by(id),{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','disabled']})
 }
 sync();
 return {key,get selected(){return current||app.selected}}
}
