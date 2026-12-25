// One day editor owns the unsaved menu. Recipes and votes are shared immediately.
const cookbook=(()=>{
 const panel=by('book'),body=by('bookContent'),actions=by('bookActions');
 const button=(act,label,n='',cls='')=>'<button class="'+cls+'" data-book="'+act+'" data-n="'+n+'">'+label+'</button>';
 const note=text=>by('bookMessage').textContent=text;
 const title=()=>desc(Date.parse(draft.date));
 const resetScroll=()=>panel.closest('.sheet').scrollTop=0;
 const categories=['Andet','Vegetar','Fisk','Fjerkræ','Oksekød','Gris'],prices=['Ukendt','Billig','Mellem','Dyr'];
 const blank=()=>({id:0,rev:0,name:'',minutes:30,servings:4,level:'Let',favorite:false,rating:0,cook:-1,ingredients:'',steps:''});
 const photo=r=>r.photo?'<img class="dishPhoto" alt="" src="data:image/jpeg;base64,'+r.photo+'">':'';
 let preferences=[],filter='',uploading=false,optionCount=0;
 let base,mode,list,selected,voter,round,query,editing,detail,origin,loading=0;
 let changed=false;
 const dirty=()=>!panel.hidden&&changed;
 body.addEventListener('input',()=>{if(mode==='form'||mode==='import')changed=true});
 function begin(){
  base={...draft};selected=[];voter=-1;round=0;query='';filter='';list=[];mode='';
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
  changed=false;loading++;panel.hidden=true;mealNavigation(false);by('mealEdit').hidden=false;by('editorDay').textContent=title();
  body.replaceChildren();resetScroll()
 }
 function back(){if(!saving)confirmDiscard(dirty(),goBack)}
 function goBack(){
  if(saving)return;
  if(mode==='import'){show('list');return}
  if(mode==='form'){show(editing.id?'detail':'list');return}
  if(mode==='detail'){show(origin);return}
  leave()
 }
 async function open(tab){
  if(!draft||saving)return;
  panel.hidden=false;mealNavigation(true);by('mealEdit').hidden=true;by('editorDay').textContent=title();
  const ticket=++loading;
  mode='loading';by('bookTabs').hidden=true;actions.replaceChildren();body.replaceChildren();
  by('backBook').textContent='Tilbage til dagen';note('Henter opskrifter…');resetScroll();
  try{
   const res=await fetch('/familie/madplan?book=1&from='+draft.date,{headers:{'X-Familie':'1'},cache:'no-store'});
   const data=await res.json();
   if(ticket!==loading)return;
   if(!res.ok||!Array.isArray(data.recipes))throw Error();
   preferences=data.preferences||[];list=data.recipes;round=0;selected=[];show(tab)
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
  changed=false;mode=target;note('');actions.replaceChildren();body.replaceChildren();
  by('bookTabs').hidden=mode==='detail'||mode==='form';
  by('backBook').textContent=by('bookTabs').hidden?'Tilbage':'Tilbage til dagen';
  ['ideas','list','poll'].forEach((name,i)=>by('bookTabs').children[i].setAttribute('aria-pressed',String(mode===name)));
  ({ideas:ideas,list:collection,poll:poll,form:form,detail:recipe})[mode]();
  resetScroll()
 }
 const sourceNote='<p class="nutritionSource">Skøn ud fra spiselig vægt før tilberedning. Portionsvægte og danske varenavne er tilpasset. '+
  '<a href="https://www.matvaretabellen.no" target="_blank" rel="noopener noreferrer">Matvaretabellen 2026</a>. Norwegian Food Safety Authority. '+
  '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>.</p>';
 const decimal=n=>String(Math.round(n*100)/100).replace('.',',');
 const dayFood=r=>nutritionFor(r,preferCorn(draft.home,preferences));
 function nutritionDetail(r){
  const {parts,serving,missing}=dayFood(r);
  const rows=parts.map(x=>'<div class="nutrientRow"><span>'+esc(x.name)+
   (x.grams?'<small>'+decimal(x.grams)+' g'+(x.custom?' · egne tal':(x.assumed?' · antaget mængde':'')+(x.note?' · '+esc(x.note):''))+'</small>':'')+
   '</span><b>'+(x.grams?Math.round(x.kcal*x.grams/100)+' kcal · '+decimal(x.protein*x.grams/100)+' g protein':'Mangler tal')+'</b></div>').join('');
  return '<details class="nutritionBox"><summary>'+nutritionText(serving)+'</summary>'+
   (serving&&serving.withoutBread?'<p>Uden brød · '+nutritionText(serving.withoutBread)+'</p>':'')+
   (missing||!parts.length?'<p>Ret de manglende tal i opskriften. Ufuldstændige opskrifter får ingen bonus for kalorier eller protein.</p>':'')+
   '<b>Hele opskriften · '+r.servings+' portioner</b>'+rows+sourceNote+'</details>'
 }
 // Keep corrections tied to the exact ingredient, including its amount.
 // An edited quantity therefore cannot reuse an old package weight silently.
 let readCorrections;
 function nutritionEditor(r){
  const inputs=by('nutrientInputs'),edits=new Map((r.nutritionEdits||[]).map(x=>[x.name,x]));
  const ingredients=()=>by('dishingredients').value.trim();
  const names=()=>new Set(nutritionLines(ingredients()).map(x=>x.name));
  readCorrections=()=>Array.from(names()).filter(name=>edits.has(name)).map(name=>edits.get(name));
  function refreshNumbers(){
   const data={ingredients:ingredients(),servings:Number(by('dishservings').value),nutritionEdits:readCorrections()};
   const n=nutritionFor(data,false);
   by('nutritionPreview').textContent=nutritionText(n.serving)+(n.missing?' · '+n.missing+' uafklarede':'')
  }
  function drawNumbers(){
   inputs.replaceChildren();
   for(const name of names()){
    const data=edits.get(name)||foodPortion(name)||{};
    const row=document.createElement('div');row.className='nutrientEdit';
    const keys=['grams','kcal','protein'];
    row.innerHTML='<b>'+esc(name)+'</b><button type="button">Nulstil</button>'+
     ['Gram i alt','Kcal / 100 g','Protein g / 100 g'].map((label,i)=>'<label>'+label+
      '<input inputmode="decimal" placeholder="?" value="'+(data[keys[i]]==null?'':decimal(data[keys[i]]))+'"></label>').join('');
    row.querySelector('button').onclick=()=>{changed=true;edits.delete(name);drawNumbers()};
    row.oninput=()=>{
     const updated={name};
     row.querySelectorAll('input').forEach((input,i)=>{
      const v=input.value.trim().replace(',','.');
      updated[keys[i]]=/^\d+(?:\.\d+)?$/.test(v)?Number(v):null
     });
     edits.set(name,updated);refreshNumbers()
    };
    inputs.append(row)
   }
   refreshNumbers()
  }
  by('dishingredients').oninput=drawNumbers;
  by('dishservings').oninput=refreshNumbers;
  drawNumbers()
 }
 function summary(r){
  return [r.minutes+' min',r.level,r.servings+' pers.',r.category,r.cuisine,r.protein?'Proteinfokus':'',r.light?'Lettere ret':'',r.rating?'★ '+r.rating+'/5':''].filter(Boolean).join(' · ')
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
   const taste=tasteMatch(r,draft.home,preferences);
   const score=taste.priority+taste.fans.length*22-taste.dislikes.length*36+Math.min(age,30)-(age<7?40:0)+(r.favorite?10:0)+r.rating*2+
    (goodFit?10:0)+(r.servings>=dinersNow()?3:0)-(quick&&r.minutes>25?30:0);
   return {r,score,goodFit,taste}
  }).filter(x=>!x.taste.avoid.length).sort((a,b)=>b.score-a.score||a.r.minutes-b.r.minutes);
  if(!ranked.length){selected=[];body.innerHTML='<p class="bookIntro">Ingen ret passer til madpræferencerne. Tjek opskrifterne.</p>';return}
  if(round>=ranked.length)round=0;
  const shown=ranked.concat(ranked).slice(round,round+Math.min(3,ranked.length));
  optionCount=ranked.length;
  selected=shown.map(x=>x.r.id);
  body.innerHTML='<p class="bookIntro">'+(quick?'Kort tid i dag · Hurtige retter først':'Forslag ud fra madplanen og familiens favoritter')+'</p>'+
   '<div class="dishes">'+shown.map(({r,goodFit,taste},i)=>
    '<article><div class="dishTop"><b>0'+(i+1)+'</b><strong>'+r.minutes+' min</strong></div>'+
    photo(r)+'<h2>'+esc(r.name)+'</h2><p>'+r.level+' · '+r.servings+' pers.</p><p>'+last(r)+'</p><p>'+nutritionText(taste.nutrition)+'</p>'+
    (taste.skipBread.length?'<p>Uden brød til '+taste.skipBread.map(i=>esc(chefs[people[i]])).join(', ')+'</p>':'')+
    '<strong>'+(taste.reasons.length?esc(taste.reasons.join(' · ')):taste.fans.length?'Matcher '+taste.fans.length+' ved bordet':goodFit?'Passer til '+chefs[draft.cook]:r.favorite?'♥ Favorit':r.rating?'★ '+r.rating+'/5':'')+'</strong>'+
    '<div>'+button('detail','Se opskrift',r.id)+button('choose','Vælg',r.id,'bookPrimary')+'</div></article>'
   ).join('')+'</div>';
  actions.innerHTML=(ranked.length>3?button('more','Tre nye forslag'):'')+button('poll',base.poll?'Se stemmer':'Til afstemning','','bookPrimary')
 }
 function collection(){
  body.innerHTML='<div class="bookSearch"><input id="recipeSearch" type="search" aria-label="Søg i opskrifter" placeholder="Søg efter ret eller ingrediens">'+
   button('new','+ Ny opskrift','','bookPrimary')+'</div>'+
   '<div class="bookSearch"><select aria-label="Filtrér opskrifter" id="recipeFilter"><option value="">Alle retter</option>'+
   [...categories,'Proteinfokus','Lettere ret','Højst 25 min','Gode til rester','Kan fryses','Kan forberedes','Billig'].map(x=>'<option>'+x+'</option>').join('')+'</select>'+
   button('import','Fra link')+'</div><div id="recipeRows"></div>';
  by('recipeFilter').value=filter;
  by('recipeFilter').onchange=e=>{filter=e.target.value;rows()};
  const search=by('recipeSearch');
  search.value=query;
  search.oninput=()=>{query=search.value;rows()};
  rows()
 }
 function rows(){
  const found=list.filter(r=>[r.name,r.ingredients,r.main,r.cuisine,r.category].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .filter(r=>!filter||filter===(r.category||'Andet')||filter==='Højst 25 min'&&r.minutes<=25||
     filter==='Proteinfokus'&&r.protein||filter==='Lettere ret'&&r.light||
     filter==='Gode til rester'&&r.batch||filter==='Kan fryses'&&r.freeze||filter==='Kan forberedes'&&r.prep||filter==='Billig'&&r.price===filter)
    .sort((a,b)=>Number(b.favorite)-Number(a.favorite)||a.name.localeCompare(b.name,'da'));
  by('recipeRows').innerHTML=found.map(r=>button('detail',photo(r)+'<strong>'+(r.favorite?'♥ ':'')+esc(r.name)+'</strong><span>'+esc(summary(r))+'</span>',r.id,'recipeRow')).join('')||'<p>Ingen opskrifter fundet.</p>'
 }
 function recipe(){
  const r=detail;
  const taste=tasteMatch(r,draft.home,preferences);
  body.innerHTML='<div class="recipePage"><h2>'+(r.favorite?'♥ ':'')+esc(r.name)+'</h2><p>'+esc(summary(r))+' · '+last(r)+'</p>'+
   nutritionDetail(r)+photo(r)+'<p>'+[esc(r.main||''),r.price,r.batch?'God til rester':'',r.freeze?'Kan fryses':'',r.prep?'Kan forberedes':''].filter(Boolean).join(' · ')+'</p>'+
   (r.source?'<p class="recipeSource">Kilde · '+esc(r.source)+'</p>':'')+
   (r.cook>=0?'<p>Favoritkok · '+esc(chefs[people[r.cook]])+'</p>':'')+
   (taste.skipBread.length?'<p>Uden brød til '+taste.skipBread.map(i=>esc(chefs[people[i]])).join(', ')+'</p>':'')+
   '<div><section><h3>Ingredienser</h3><p>'+esc((preferCorn(draft.home,preferences)?cornTortillas(r.ingredients):r.ingredients)||'Ikke angivet')+'</p></section>'+
   '<section><h3>Sådan gør du</h3><p>'+esc(r.steps||'Ikke angivet')+'</p></section></div></div>';
  actions.innerHTML=button('edit','Redigér',r.id)+button('choose','Vælg ret',r.id,'bookPrimary')
 }
 function importLink(){
  mode='import';resetScroll();body.innerHTML='<p class="bookIntro">Indsæt et link fra Arla, Valdemarsro eller Madens Verden. Vi henter opskriften til gennemsyn.</p>'+
   '<input id="recipeLink" type="url" aria-label="Opskriftslink" maxlength="500" placeholder="https://…">';
  actions.innerHTML=button('fetch','Hent opskrift','','bookPrimary');note('')
 }
 async function fetchLink(){
  const link=by('recipeLink').value.trim().split(/[?#]/)[0],ticket=++loading;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  note('Henter opskrift…');
  try{
   const res=await fetch('/familie/madplan',{method:'POST',headers:{'X-Familie':'1','Content-Type':'application/json'},
    body:JSON.stringify({action:'importRecipe',link}),signal:controller.signal});
   const data=await res.json();
   if(ticket!==loading||mode!=='import')return;
   if(!res.ok||!data.recipe)return note(data.error||'Ingen opskrift fundet.');
   editing={...blank(),...data.recipe,minutes:data.recipe.minutes||'',servings:data.recipe.servings||''};
   show('form');note('Tjek portioner, tid, ingredienser og trin, før du gemmer.')
  }catch{if(ticket===loading&&mode==='import')note('Kunne ikke hente linket. Tjek forbindelsen.')}
  finally{clearTimeout(timer)}
 }
 async function picture(file){
  if(!file||uploading)return;
  const item=editing;
  uploading=true;
  try{
   if(file.size>12000000||!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error();
   const img=await createImageBitmap(file);
   const c=document.createElement('canvas'),scale=Math.min(1,420/Math.max(img.width,img.height));
   c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));
   c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close();
   const jpeg=c.toDataURL('image/jpeg',.65).split(',')[1];
   if(jpeg.length>50000)throw Error();
   if(item===editing&&mode==='form'){item.photo=jpeg;by('dishPreview').innerHTML=photo(item);note('Billede klar')}
  }catch{if(item===editing&&mode==='form')note('Vælg et mindre JPG-, PNG- eller WebP-billede.')}
  finally{uploading=false}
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
   field('Kategori','category',select(categories))+
   field('Hovedråvare','main','<input maxlength="50">')+
   field('Køkken','cuisine','<input maxlength="50">')+
   field('Prisniveau','price',select(prices))+
   field('Proteinfokus','protein',select(['Nej','Ja']))+
   field('Lettere ret','light',select(['Nej','Ja']))+
   field('Brød kun som tilbehør','breadSide',select(['Nej','Ja']))+
   field('God til rester','batch',select(['Nej','Ja']))+
   field('Kan fryses','freeze',select(['Nej','Ja']))+
   field('Kan forberedes','prep',select(['Nej','Ja']))+
   field('Kilde','source','<input type="url" maxlength="500">')+
   field('Billede','photo','<input type="file" accept="image/jpeg,image/png,image/webp">')+
   '<div id="dishPreview">'+photo(r)+'</div>'+button('clearPhoto','Fjern foto')+
   field('Ingredienser','ingredients','<textarea rows="5" maxlength="2000"></textarea>')+
   field('Sådan gør du','steps','<textarea rows="5" maxlength="4000"></textarea>')+
   '<details id="nutritionEdit" class="nutritionBox"><summary id="nutritionPreview"></summary>'+
   '<p>Grundopskrift · Indtast vægt for hele linjen og værdier pr. 100 g fra pakken. Nulstil gendanner standardværdier. Retter du en ingrediens, skal egne tal for den linje angives igen. Majstortillas beregnes særskilt.</p>'+
   '<div id="nutrientInputs"></div>'+sourceNote+'</details></div>';
  for(const key of ['name','minutes','servings','ingredients','steps','cook','rating'])by('dish'+key).value=r[key];
  by('dishphoto').onchange=e=>picture(e.target.files[0]);
  for(const key of ['main','cuisine','source'])by('dish'+key).value=r[key]||'';
  for(const key of ['batch','freeze','prep','protein','light','breadSide'])by('dish'+key).value=Number(!!r[key]);
  by('dishcategory').value=Math.max(0,categories.indexOf(r.category));
  by('dishprice').value=Math.max(0,prices.indexOf(r.price));
  by('dishlevel').value=levels.indexOf(r.level);by('dishfavorite').value=Number(r.favorite);
  nutritionEditor(r);
  actions.innerHTML=button('saveRecipe','Gem opskrift','','bookPrimary')
 }
 function saveRecipe(){
  const read=k=>by('dish'+k).value.trim();
  if(!read('name'))return note('Giv retten et navn.');
  if(uploading)return note('Vent på billedet.');
  const nutritionEdits=readCorrections();
  if(nutritionEdits.some(x=>!x.grams||x.grams>1000000||x.kcal==null||x.kcal>1000||x.protein==null||x.protein>100)){
   by('nutritionEdit').open=true;return note('Tjek gram, kcal og protein, eller nulstil linjen.')
  }
  submit({nutritionEdits,category:categories[+read('category')],price:prices[+read('price')],main:read('main'),cuisine:read('cuisine'),
   protein:!!+read('protein'),light:!!+read('light'),breadSide:!!+read('breadSide'),batch:!!+read('batch'),freeze:!!+read('freeze'),prep:!!+read('prep'),source:read('source'),photo:editing.photo||'',action:'recipe',id:editing.id,rev:editing.rev,name:read('name'),minutes:+read('minutes'),servings:+read('servings'),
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
 function choose(recipe){
  draft.selectedRecipe=recipe.id;
  by('menu').value=recipe.name;leave();
  toast('Tryk Gem for at bekræfte menuen')
 }
 panel.addEventListener('click',e=>{
  const b=e.target.closest('button[data-book]');
  if(!b||saving)return;
  const act=b.dataset.book,n=+b.dataset.n;
  const day={date:draft.date,rev:base.rev};
  if(act==='import')importLink();
  if(act==='fetch')fetchLink();
  if(act==='clearPhoto'){changed=true;editing.photo='';by('dishphoto').value='';by('dishPreview').replaceChildren()}
  if(act==='choose')choose(list.find(r=>r.id===n));
  if(act==='more'){round=(round+3)%optionCount;show('ideas')}
  if(act==='poll')show('poll');
  if(act==='detail'){origin=mode;detail=list.find(r=>r.id===n);show('detail')}
  if(act==='new'){
   editing=blank();
   show('form')
  }
  if(act==='edit'){editing={...detail};show('form')}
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
  if(act==='winner')choose(list.find(r=>r.id===base.poll.options[n].id)||base.poll.options[n]);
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
 return {begin,open,back,sync,dirty,leave}
})();
