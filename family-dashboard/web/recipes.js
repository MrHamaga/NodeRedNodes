// One day editor owns the unsaved menu. Recipes and votes are shared immediately.
const cookbook=(()=>{
 const panel=by('book'),body=by('bookContent'),actions=by('bookActions');
 const button=(act,label,n='',cls='')=>'<button class="'+cls+'" data-book="'+act+'" data-n="'+n+'">'+label+'</button>';
 const note=text=>by('bookMessage').textContent=text;
 const title=()=>desc(Date.parse(draft.date));
 const resetScroll=()=>panel.closest('.sheet').scrollTop=0;
 let base,mode,list,selected,voter,round,query,editing,detail,origin,loading=0;
 function begin(){
  base={...draft};selected=[];voter=-1;round=0;query='';list=[];mode='';
  by('ideas').textContent=draft.poll?'Stem nu':'Madforslag'
 }
 function sync(){
  const latest=getDay(draft.date);
  if(latest.rev===base.rev)return;
  // Rebase poll-only changes. For a changed menu, cook or attendance, keep the day revision guard.
  if(draft.rev===base.rev&&latest.menu===base.menu&&latest.cook===base.cook&&latest.home===base.home){
   draft.rev=latest.rev;draft.poll=latest.poll;
  }else if(!panel.hidden)note('Dagen er ændret på en anden enhed. Åbn dagen igen før du gemmer.');
  if((latest.poll||{}).id!==(base.poll||{}).id)voter=-1;
  base={...latest};
  by('ideas').textContent=base.poll?'Stem nu':'Madforslag';
  if(!panel.hidden&&mode==='poll')show('poll')
 }
 function leave(){
  loading++;panel.hidden=true;by('mealEdit').hidden=false;by('editorDay').textContent=title();
  body.replaceChildren();resetScroll()
 }
 function back(){
  if(saving)return;
  if(mode==='form'){show(editing.id?'detail':'list');return}
  if(mode==='detail'){show(origin);return}
  leave()
 }
 async function open(tab){
  if(!draft||saving)return;
  panel.hidden=false;by('mealEdit').hidden=true;by('editorDay').textContent=title();
  const ticket=++loading;
  mode='loading';by('bookTabs').hidden=true;actions.replaceChildren();body.replaceChildren();
  by('backBook').textContent='Tilbage til dagen';note('Henter opskrifter…');resetScroll();
  try{
   const res=await fetch('/familie/madplan?book=1&from='+draft.date,{headers:{'X-Familie':'1'},cache:'no-store'});
   const data=await res.json();
   if(ticket!==loading)return;
   if(!res.ok||!Array.isArray(data.recipes))throw Error();
   list=data.recipes;round=0;selected=[];show(tab)
  }catch{
   if(ticket!==loading)return;
   if(base.poll)show('poll');
   note('Opskrifterne kunne ikke hentes. Luk og prøv igen.')
  }
 }
 function submit(payload,done){
  if(saving)return;
  saving=true;serial++;note('Gemmer…');
  request(payload,(status,result)=>{
   saving=false;
   if(status!==200){note(result.error||'Kunne ikke gemme. Prøv igen.');readPlan();return}
   if(result.day){data[result.day.date]=result.day;sync();render()}
   done(result);readPlan()
  })
 }
 function show(target){
  if(saving)return;
  mode=target;note('');actions.replaceChildren();body.replaceChildren();
  by('bookTabs').hidden=mode==='detail'||mode==='form';
  by('backBook').textContent=by('bookTabs').hidden?'Tilbage':'Tilbage til dagen';
  ['ideas','list','poll'].forEach((name,i)=>by('bookTabs').children[i].setAttribute('aria-pressed',String(mode===name)));
  ({ideas:ideas,list:collection,poll:poll,form:form,detail:recipe})[mode]();
  resetScroll()
 }
 function summary(r){
  return [r.minutes+' min',r.level,r.servings+' pers.',r.rating?'★ '+r.rating+'/5':''].filter(Boolean).join(' · ')
 }
 function last(r){
  if(!r.last)return 'Ikke tidligere på planen';
  const days=(Date.parse(draft.date)-Date.parse(r.last))/D;
  return days===1?'På planen dagen før':days+' dage siden sidst'
 }
 const dinersNow=()=>count(draft,'1')+count(draft,'0');
 function ideas(){
  const cook=people.indexOf(draft.cook);
  const quick=(draft.date===iso(today)&&reminderHour>=16)||(cook>=0&&dinnerConflict(draft.date,cook));
  const ranked=list.map(r=>{
   const age=r.last?(Date.parse(draft.date)-Date.parse(r.last))/D:30;
   const goodFit=r.cook>=0&&r.cook===cook;
   const score=Math.min(age,30)-(age<7?40:0)+(r.favorite?10:0)+r.rating*2+
    (goodFit?10:0)+(r.servings>=dinersNow()?3:0)-(quick&&r.minutes>25?30:0);
   return {r,score,goodFit}
  }).sort((a,b)=>b.score-a.score||a.r.minutes-b.r.minutes);
  const shown=ranked.concat(ranked).slice(round,round+Math.min(3,ranked.length));
  selected=shown.map(x=>x.r.id);
  body.innerHTML='<p class="bookIntro">'+(quick?'Kort tid i dag · Hurtige retter først':'Forslag ud fra madplanen og familiens favoritter')+'</p>'+
   '<div class="dishes">'+shown.map(({r,goodFit},i)=>
    '<article><div class="dishTop"><b>0'+(i+1)+'</b><strong>'+r.minutes+' min</strong></div>'+
    '<h2>'+esc(r.name)+'</h2><p>'+r.level+' · '+r.servings+' pers.</p><p>'+last(r)+'</p>'+
    '<strong>'+(goodFit?'Passer til '+chefs[draft.cook]:r.favorite?'♥ Favorit':r.rating?'★ '+r.rating+'/5':'')+'</strong>'+
    '<div>'+button('detail','Se opskrift',r.id)+button('choose','Vælg',r.id,'bookPrimary')+'</div></article>'
   ).join('')+'</div>';
  actions.innerHTML=(list.length>3?button('more','Tre nye forslag'):'')+button('poll',base.poll?'Se stemmer':'Til afstemning','','bookPrimary')
 }
 function collection(){
  body.innerHTML='<div class="bookSearch"><input id="recipeSearch" type="search" aria-label="Søg i opskrifter" placeholder="Søg efter ret eller ingrediens">'+
   button('new','+ Ny opskrift','','bookPrimary')+'</div><div id="recipeRows"></div>';
  const search=by('recipeSearch');
  search.value=query;
  search.oninput=()=>{query=search.value;rows()};
  rows()
 }
 function rows(){
  const found=list.filter(r=>(r.name+' '+r.ingredients).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>Number(b.favorite)-Number(a.favorite)||a.name.localeCompare(b.name,'da'));
  by('recipeRows').innerHTML=found.map(r=>button('detail','<strong>'+(r.favorite?'♥ ':'')+esc(r.name)+'</strong><span>'+summary(r)+'</span>',r.id,'recipeRow')).join('')||'<p>Ingen opskrifter fundet.</p>'
 }
 function recipe(){
  const r=detail;
  body.innerHTML='<div class="recipePage"><h2>'+(r.favorite?'♥ ':'')+esc(r.name)+'</h2><p>'+summary(r)+' · '+last(r)+'</p>'+
   (r.cook>=0?'<p>Favoritkok · '+esc(chefs[people[r.cook]])+'</p>':'')+
   '<div><section><h3>Ingredienser</h3><p>'+esc(r.ingredients||'Ikke angivet')+'</p></section>'+
   '<section><h3>Sådan gør du</h3><p>'+esc(r.steps||'Ikke angivet')+'</p></section></div></div>';
  actions.innerHTML=button('edit','Redigér',r.id)+button('choose','Vælg ret',r.id,'bookPrimary')
 }
 function form(){
  const r=editing;
  const field=(label,key,input)=>'<label>'+label+input.replace('>',' id="dish'+key+'">')+'</label>';
  const select=(options,start=0)=>'<select>'+options.map((s,i)=>'<option value="'+(i+start)+'">'+esc(s)+'</option>').join('')+'</select>';
  const levels=['Let','Mellem','Krævende'];
  body.innerHTML='<div class="bookForm">'+
   field('Ret','name','<input maxlength="90">')+
   field('Minutter','minutes','<input type="number" min="1" max="1440">')+
   field('Portioner','servings','<input type="number" min="1" max="50">')+
   field('Sværhedsgrad','level',select(levels))+
   field('Favoritkok','cook',select(['Alle',...people.map(k=>chefs[k])],-1))+
   field('Bedømmelse','rating',select(['Ingen','1 ★','2 ★','3 ★','4 ★','5 ★']))+
   field('Favorit','favorite',select(['Nej','Ja']))+
   field('Ingredienser','ingredients','<textarea rows="5" maxlength="2000"></textarea>')+
   field('Sådan gør du','steps','<textarea rows="5" maxlength="4000"></textarea>')+'</div>';
  for(const key of ['name','minutes','servings','ingredients','steps','cook','rating'])by('dish'+key).value=r[key];
  by('dishlevel').value=levels.indexOf(r.level);by('dishfavorite').value=Number(r.favorite);
  actions.innerHTML=button('saveRecipe','Gem opskrift','','bookPrimary')
 }
 function saveRecipe(){
  const read=k=>by('dish'+k).value.trim();
  if(!read('name'))return note('Giv retten et navn.');
  submit({action:'recipe',id:editing.id,rev:editing.rev,name:read('name'),minutes:+read('minutes'),servings:+read('servings'),
   level:by('dishlevel').selectedOptions[0].textContent,cook:+read('cook'),rating:+read('rating'),favorite:!!+read('favorite'),
   ingredients:read('ingredients'),steps:read('steps')},result=>{
    detail={...result.recipe,last:editing.name===result.recipe.name?editing.last:''};
    list=[...list.filter(r=>r.id!==detail.id),detail];origin='list';show('detail');note('Opskriften er gemt')
   })
 }
 function poll(){
  const ballot=base.poll;
  if(!ballot){
   if(base.menu||by('menu').value.trim()||['takeaway','ude'].includes(draft.cook)||draft.home==='2222'||draft.date<iso(today)){
    note('Vælg en kommende maddag uden menu for at starte en afstemning.');return
   }
   body.innerHTML='<p class="bookIntro">Vælg to eller tre retter til familiens afstemning.</p><div id="pollChoices">'+
    list.map(r=>button('toggle',esc(r.name),r.id)).join('')+'</div>';
   actions.innerHTML=button('start','Start afstemning','','bookPrimary');
   updateChoices();return
  }
  const counts=ballot.options.map((_,i)=>ballot.votes.filter(v=>v===i).length);
  const max=Math.max(...counts),total=ballot.votes.filter(v=>v>=0).length;
  const tie=max&&counts.filter(c=>c===max).length>1;
  body.innerHTML='<p class="bookIntro">Vælg dit navn og derefter en ret. Du kan ændre din stemme.</p>'+
   '<div id="voters">'+people.map((k,i)=>button('voter',avatar(i,'sm')+esc(chefs[k])+(ballot.votes[i]>=0?' ✓':''),i)).join('')+'</div>'+
   '<div id="ballot">'+ballot.options.map((r,i)=>'<div>'+button('vote','<strong>'+esc(r.name)+'</strong><span>'+counts[i]+' / 4</span>',i)+
    (max&&counts[i]===max?button('winner','Vælg ret',i,'bookPrimary'):'')+'</div>').join('')+'</div>'+
   '<p class="bookIntro">'+total+' af 4 har stemt.'+(tie?' Det står lige. Vælg mellem de førende retter.':max?' Vælg retten og tryk Gem for at afslutte.':'')+'</p>';
  actions.innerHTML=button('cancel','Afbryd afstemning');
  markVoter()
 }
 function markVoter(){
  for(const b of by('voters').children)b.setAttribute('aria-pressed',String(+b.dataset.n===voter));
  for(const b of body.querySelectorAll('[data-book=vote]')){
   b.disabled=voter<0;b.setAttribute('aria-pressed',String(base.poll.votes[voter]===+b.dataset.n))
  }
 }
 function updateChoices(){
  for(const b of by('pollChoices').children){
   const on=selected.includes(+b.dataset.n);
   b.setAttribute('aria-pressed',String(on));b.disabled=!on&&selected.length>=3
  }
  actions.firstElementChild.disabled=selected.length<2
 }
 function choose(name){
  by('menu').value=name;leave();
  toast('Tryk Gem for at bekræfte menuen')
 }
 panel.addEventListener('click',e=>{
  const b=e.target.closest('button[data-book]');
  if(!b||saving)return;
  const act=b.dataset.book,n=+b.dataset.n;
  const day={date:draft.date,rev:base.rev};
  if(act==='choose')choose(list.find(r=>r.id===n).name);
  if(act==='more'){round=(round+3)%list.length;show('ideas')}
  if(act==='poll')show('poll');
  if(act==='detail'){origin=mode;detail=list.find(r=>r.id===n);show('detail')}
  if(act==='new'){
   editing={id:0,rev:0,name:'',minutes:30,servings:4,level:'Let',favorite:false,rating:0,cook:-1,ingredients:'',steps:''};
   show('form')
  }
  if(act==='edit'){editing=detail;show('form')}
  if(act==='saveRecipe')saveRecipe();
  if(act==='toggle'){
   selected=selected.includes(n)?selected.filter(id=>id!==n):selected.concat(n);
   updateChoices()
  }
  if(act==='start')submit({...day,action:'poll',ids:selected},()=>show('poll'));
  if(act==='voter'){voter=n;markVoter()}
  if(act==='vote')submit({...day,action:'vote',pollId:base.poll.id,person:voter,choice:n},()=>{
   voter=-1;show('poll');note('Stemmen er gemt')
  });
  if(act==='winner')choose(base.poll.options[n].name);
  if(act==='cancel')actions.innerHTML=button('poll','Behold')+button('confirmCancel','Ja, afbryd');
  if(act==='confirmCancel')submit({...day,action:'cancelPoll',pollId:base.poll.id},()=>{
   show('ideas');note('Afstemningen er afbrudt')
  })
 });
 by('backBook').onclick=back;
 by('ideas').onclick=()=>open(base.poll?'poll':'ideas');
 by('recipes').onclick=()=>open('list');
 by('tabIdeas').onclick=()=>show('ideas');
 by('tabList').onclick=()=>show('list');
 by('tabPoll').onclick=()=>show('poll');
 return {begin,open,back,sync}
})();
