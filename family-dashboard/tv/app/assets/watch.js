(() => {
  const tv = window.familieTv, ball = document.getElementById('tvFootball');
  const picker = document.getElementById('tvProfiles'), tab = document.getElementById('daytab');
  if (!tv || !ball || !picker || !tab || document.getElementById('seTv')) return false;
  const catalog=window.tvCatalog;
  if(!catalog)return false;
  const footballProfile=()=>tv.footballProfile??(ball.open&&fromFootball);
  const menu = document.createElement('dialog');
  menu.id = 'seTv';
  menu.setAttribute('aria-label','Se TV');
  const style = document.createElement('style');
  style.textContent = `
    #seTv:not([open]){display:none}
    #seTv::backdrop{background:#091e28}
    #seTv[open]{position:fixed;inset:0;box-sizing:border-box;width:100vw;height:100vh;max-width:none;max-height:none;
      margin:0;padding:4.6vh 5vw;border:0;background:radial-gradient(ellipse at 14% 0%,#155958,#0b212d 72%);
      color:#f6faf8;font:500 1.6vw/1.2 system-ui,sans-serif;display:flex;flex-direction:column;align-items:stretch;justify-content:space-between;
      overflow:hidden;text-align:left;font-variant-numeric:tabular-nums}
    #seTv>div,#seTv header,#seTv footer{width:100%;margin:0;max-width:none}
    #seTv header,#seTv footer{display:flex;align-items:center;justify-content:space-between;font:inherit;background:none;padding:0;position:static}
    #seTv header strong{font-size:3vw;letter-spacing:-.04em}
    #seTv header span,#seTv footer{color:#c4dbdf;font-size:1.45vw}
    #seTv h3{margin:0 0 .8vh;font:700 1.23vw system-ui;color:#98e9cc;text-transform:uppercase;letter-spacing:.11em}
    #seTv .choices{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1.15vh 1.15vw}
    #seTv button{box-sizing:border-box;display:flex;align-items:center;justify-content:flex-start;gap:.85vw;
      padding:0 1.1vw;width:100%;height:6.7vh;min-height:0;border-radius:1vw;background:#ffffff10;
      border:.12vw solid #ffffff24;color:inherit;font:620 1.65vw system-ui;white-space:nowrap;letter-spacing:-.02em}
    #seTv button b{min-width:2.1vw;text-align:center;color:#95e6ce;font:650 1.3vw system-ui}
    #seTv .apps b{height:.76vw;min-width:.76vw;border-radius:50%;background:var(--brand)}
    #seTv button[aria-disabled=true]{opacity:.5}
    #seTv button[data-watch=ps5]{background:#244779}
    #seTv button[data-watch=profiles]{background:transparent}
    #seTv button.chosen{background:#24615f;border-color:#ffdc65;box-shadow:0 0 0 .23vw #ffdc65}
    #seTv button.chosen b{color:#ffdc65}
    #seTv[open]:not(.inGuide){padding:2.7vh 5vw}
    #seTv .stations button{height:11.8vh}
    #seTv .station{position:relative;display:block;text-align:left;overflow:hidden;padding:.6vh 1vw 1vh}
    #seTv .station small{display:block;color:#b8d7dc;font:600 1.18vw/1.25 system-ui}
    #seTv .station b{display:inline-block;text-align:left;font-size:inherit;min-width:1.9vw;padding-right:.35vw}
    #seTv .station strong{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;
      white-space:normal;overflow:hidden;overflow-wrap:anywhere;font:650 1.48vw/1.13 system-ui;height:2.26em;margin-top:.32vh}
    #seTv .station i{position:absolute;bottom:.6vh;left:1vw;right:1vw;height:.43vh;
      background:#ffffff24;border-radius:1vw;overflow:hidden}
    #seTv .station i::after{content:"";display:block;width:var(--elapsed);height:100%;background:#90e7c7}
    #seTv .station.idle strong,#seTv .station.idle i{display:none}
    #seTv .station.idle small{font-size:1.55vw;color:inherit}
    #seTv .programme{display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:center;
      gap:.38vh 1.4vw;height:7.7vh;padding-top:.7vh;box-sizing:border-box;font-size:1.46vw}
    #seTv .programme>*{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #seTv .programme span{color:#98e9cc}
    #seTv .programme small{grid-column:1/-1;color:#c4dbdf;font-size:1.32vw}
    #seTv .footballTools{display:flex;gap:1vw}
    #seTv .footballTools button{width:auto;height:7.2vh;gap:.9vw;background:#16565a;padding:0 1.6vw}
    #seTv .footballTools button.chosen{background:#206a61}
    #seTv .footballTools button b{font-size:1.75vw}
    #seTv.inGuide>:not(#matchGuide),#seTv #matchGuide[hidden]{display:none}
    #seTv #matchGuide{display:flex;height:100%;flex-direction:column;justify-content:space-between}
    #matchGuide .fixture.unavailable{background:#ffffff07}
    #matchGuide .fixture.unavailable>span{opacity:.52}
    #matchGuide .fixture.unavailable.active{background:#203943}
    #matchGuide .fixture.unavailable.active>span{opacity:.72}
    #matchGuide .fixture .star{color:#ffdc65;margin-right:.55vw}
    #matchGuide .fixtures.teams{grid-template-columns:repeat(3,minmax(0,1fr));gap:1.05vh 1vw}
    #matchGuide .team,#matchGuide .manage{display:flex;align-items:center;padding:0 1.15vw;border-radius:1vw;background:#ffffff0d;gap:.8vw;font-size:1.64vw}
    #matchGuide .team span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #matchGuide .team b{font-size:2vw;color:#9eb8bc}
    #matchGuide .team.saved b,#matchGuide .manage b{color:#ffdc65}
    #matchGuide .team.active,#matchGuide .manage.active{box-shadow:0 0 0 .23vw #ffdc65;background:#24615f}
    #matchGuide .manage{justify-content:space-between}
    #matchGuide .manage span{color:#bce9da;font-size:1.4vw}
    #matchGuide .manage+.empty{grid-row:3/7}
    #matchGuide .tabs{display:flex;gap:.65vw}
    #matchGuide .tabs span{border-radius:1vw;padding:1.15vh 1.35vw;background:#ffffff0d;font-size:1.55vw}
    #matchGuide .tabs .on{background:#b1efd6;color:#0c3836;font-weight:700}
    #matchGuide .stamp,#matchGuide .note{display:flex;justify-content:space-between;align-items:center;color:#c0d5da;font-size:1.3vw}
    #matchGuide .fixtures{height:61vh;display:grid;grid-template-rows:repeat(6,1fr);gap:1vh}
    #matchGuide .fixture{background:#ffffff0d;display:grid;align-items:center;grid-template-columns:12vw 7vw minmax(0,1fr) 25vw;
      padding:0 1.3vw;gap:.7vw;border-radius:1vw;line-height:1.2}
    #matchGuide .fixture.active{background:#1b5858;box-shadow:0 0 0 .23vw #ffdc65}
    #matchGuide .fixture span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #matchGuide .kick,#matchGuide .clubs{font-weight:680;font-size:1.8vw}
    #matchGuide .clubs small{display:block;color:#b9d1d6;font-size:1.28vw;font-weight:500;overflow:hidden;text-overflow:ellipsis}
    #matchGuide .where{color:#a7f4ce;font-weight:680;font-size:1.6vw;text-align:right}
    #matchGuide .where.other{color:#d5dfe5}
    #matchGuide .fixture .date{color:#d5e6e9;font-size:1.47vw}
    #matchGuide .note{height:4vh;gap:1vw;color:#bce9da}
    #matchGuide .note span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #matchGuide .note b{white-space:nowrap;color:#ffdc65}
    #matchGuide .empty{grid-row:1/7;display:grid;align-content:center;justify-items:center;gap:2vh}
    #matchGuide .empty strong{font-size:2.1vw}
    #matchGuide .empty span{color:#c8dbdd}
    #tvFootball .watchHint,#tvProfiles p::after{color:#ffdc65;font-weight:700}
    #tvProfiles p::after{content:"　 ·　 ↓ Se TV"}
    #watchOpen{white-space:nowrap}
    @media(max-width:1100px){
      header:has(#watchOpen) .nav{gap:1vw}
      header:has(#watchOpen) .nav button{padding-inline:.6vw}
    }
  `;
  document.head.append(style);
  const stations=['TV2 SportX','TV3 Sport','TV 2 Sport','See','TV3+','DR1','TV 2 (Kosmopol)','DR2','DR Ramasjang','TV 2 Fri','TV3 MAX'];
  const apps=[
    ['disney','Disney+','#69e3ea'],['netflix','Netflix','#ff4e53'],['max','HBO Max','#a39aff'],['dr','DRTV','#fafafa'],
    ['youtube','YouTube','#ff7165'],['pluto','Pluto TV','#ffcc48'],['spotify','Spotify','#59dc93'],['remoteplay','PS Remote Play','#75afff']
  ];
  const available=id=>id.startsWith('ch')?catalog.channels.includes(id):id!=='ps5'||catalog.ps5;
  const tile=(id,title,badge='')=>`<button data-watch="${id}" aria-disabled="${!available(id)}">${badge}${title}</button>`;
  menu.innerHTML=`
    <header><strong>Se TV</strong><div class="footballTools"><button id="matchOpen"><b>⚽</b>Fodbold i TV</button><button id="lineupsOpen"><b>XI</b>Startopstillinger</button><button id="footballOpen">Fodbold</button></div><span>TV</span></header>
    <div><h3>TV-kanaler · Lige nu</h3><div class="choices stations">
      ${stations.map((s,i)=>`<button class="station idle" aria-disabled="${!available('ch'+(i+1))}" data-watch="ch${i+1}"><small><b>${i+1}</b>${s}</small><strong></strong><i></i></button>`).join('')}
      ${tile('guide','TV-guide','<b>☷</b>')}
    </div><div class="programme"><strong></strong><span></span><small></small></div></div>
    <div><h3>Apps</h3><div class="choices apps">
      ${apps.map(([id,s,c])=>tile(id,s,'<b style="--brand:'+c+'"></b>')).join('')}
    </div></div>
    <div><h3>TV’et</h3><div class="choices">
      ${tile('ps5','PlayStation 5')}${tile('inputs','Indgange')}${tile('live','Live-TV')}${tile('profiles','Skift profil')}
    </div></div>
    <footer><span>← ↑ ↓ →　Vælg　　 OK　Åbn</span><span id="watchHelp"></span><span>Tilbage　Fodbold</span></footer>`;
  document.body.append(menu);
  // Broadcast facts are text only. Destinations come exclusively from this local map.
  const mappings=new Map(catalog.stations);
  const clean=s=>String(s).replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|nbsp|oslash|aring|aelig);/gi,(m,k)=>{
    if(k[0]!=='#')return ({amp:'&',quot:'"',apos:"'",nbsp:' ',oslash:'ø',aring:'å',aelig:'æ'})[k]||m;
    const c=k[1]==='x'?parseInt(k.slice(2),16):+k.slice(1);
    return c>31&&c<=0x10ffff?String.fromCodePoint(c):'';
  }).trim();
  const zone='Europe/Copenhagen';
  const dateFmt=new Intl.DateTimeFormat('da-DK',{timeZone:zone,weekday:'short',day:'numeric',month:'short'});
  const timeFmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const dayFmt=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
  const normal=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bunited\b/g,'utd').replace(/[\s.&-]+/g,'');
  const aliases=new Map(Object.entries(catalog.aliases));
  const club=s=>aliases.get(normal(s))||normal(s);
  function combine(feeds){
    const games=new Map();
    for(const feed of feeds)for(const row of feed.rows){
      if(!Array.isArray(row)||row.length<5||!Number.isFinite(+row[0]))continue;
      const [stamp,home,away,league,...raw]=row.map(clean);
      const key=[dayFmt.format(+stamp),club(home),club(away)].join('|');
      const game=games.get(key)||{key,home,away,stamp:+stamp,title:home+' – '+away,sources:[],channels:new Map()};
      if(league)game.league=league;
      const names=new Set();
      for(const text of raw){
        const [name,action]=mappings.get(text.toLowerCase().replace(/[\s.]/g,''))||[text];
        if(!name)continue;
        game.channels.set(name,action);names.add(name);
      }
      if(!names.size)continue;
      const summary=[...names].sort().join(' / ');
      if(!game.sources.some(s=>s.name===feed.name&&s.names===summary&&s.stamp===+stamp))
        game.sources.push({name:feed.name,names:summary,channels:names,stamp:+stamp});
      games.set(key,game);
    }
    // Prefer a confirmed linear station over an overlapping, single-source claim.
    // Streaming services can show several matches at once.
    const confirmed=new Map();
    for(const g of games.values())for(const [station,action] of g.channels){
      if(!action?.startsWith('ch'))continue;
      const votes=g.sources.filter(s=>s.channels.has(station)&&s.stamp===g.stamp);
      if(new Set(votes.map(s=>s.name)).size>=2)confirmed.set([g.stamp,station].join('|'),g);
    }
    for(const game of games.values()){
      for(const station of game.channels.keys()){
        const other=confirmed.get([game.stamp,station].join('|'));
        if(other&&other!==game&&!game.sources.every(s=>s.channels.has(station)))game.channels.delete(station);
      }
      game.conflict=game.sources.some(s=>s.names!==game.sources[0].names||s.stamp!==game.stamp);
      game.names=[...game.channels.keys()].sort((a,b)=>Number(!!game.channels.get(b))-Number(!!game.channels.get(a)));
    }
    return [...games.values()].filter(g=>g.names.length).sort((a,b)=>a.stamp-b.stamp||a.title.localeCompare(b.title,'da'));
  }
  const panel=document.createElement('div');
  panel.id='matchGuide';panel.hidden=true;
  panel.innerHTML='<header><strong>Fodbold i TV</strong><div class="tabs"><span>Mine kanaler inkl. Disney+</span><span>Kun Disney+</span><span>Alle kampe</span><span>★ Mine hold</span></div></header>'+
    '<div class="stamp"><span></span><span></span></div><div class="fixtures"></div>'+
    '<div class="note"><span></span><b></b></div><footer><span>← →　Filter　　 ↑ ↓　Kamp</span><span>Tilbage　Se TV</span></footer>';
  menu.append(panel);
  const list=panel.querySelector('.fixtures'), tabs=panel.querySelectorAll('.tabs span');
  let feeds=[],games=[],filter=0,cursor=0,pending=false,loaded=0,refreshTimer,activeGame;
  const text=(node,value)=>{node.textContent=value};
  const part=(parent,tag,cls,value)=>{
    const el=document.createElement(tag);el.className=cls;text(el,value);parent.append(el);return el
  };
  let reminders=window.tvReminders!==false;
  const stars=new Map((window.tvStars||catalog.defaults).map(name=>[club(name),name]));
  const favourite=g=>stars.has(club(g.home))||stars.has(club(g.away));
  const keysHelp=panel.querySelector('footer span'),backHelp=panel.querySelector('footer span:last-child');
  let picking=false,teams=[],teamIndex=0;
  function chooseTeams(){
    const choices=new Map(stars);
    for(const name of [...catalog.teams,...games.flatMap(g=>[g.home,g.away])]){
      if(name&&!choices.has(club(name)))choices.set(club(name),name)
    }
    const order=name=>{const i=catalog.defaults.indexOf(name);return i===-1?100:i};
    teams=[...choices.values()].sort((a,b)=>Number(stars.has(club(b)))-Number(stars.has(club(a)))||
      (stars.has(club(a))?order(a)-order(b):0)||a.localeCompare(b,'da'));
    picking=true;teamIndex=0;render();
  }
  function drawTeams(){
    text(panel.querySelector('.stamp span'),'Vælg favorithold　 ·　 '+stars.size+' valgt');
    text(panel.querySelector('.stamp span:last-child'),'Side '+(1+Math.floor(teamIndex/18))+' / '+Math.ceil(teams.length/18));
    text(keysHelp,'← ↑ ↓ →　Vælg hold　　 OK　Tilføj / fjern');
    text(backHelp,'Tilbage　Mine hold');
    list.classList.add('teams');list.replaceChildren();
    const start=Math.floor(teamIndex/18)*18;
    teams.slice(start,start+18).forEach((team,i)=>{
      const saved=stars.has(club(team));
      const el=part(list,'div','team'+(saved?' saved':'')+(start+i===teamIndex?' active':''),'');
      part(el,'b','',saved?'★':'☆');part(el,'span','',team);
    });
    text(panel.querySelector('.note span'),teams[teamIndex]+'　 ·　 '+(!reminders?'Påmindelser er slået fra':window.tvOverlay===false?'Tillad visning over andre apps i Skærmur':'Påmindelse 15 min. før kampstart'));
    text(panel.querySelector('.note b'),stars.has(club(teams[teamIndex]))?'OK　Fjern':'OK　Tilføj');
  }
  function teamKey(k){
    if(k==='Back'){picking=false;cursor=-1}
    else if(k==='OK'){
      const name=teams[teamIndex],id=club(name);
      if(stars.has(id))stars.delete(id);else stars.set(id,name);
      window.tvStars=[...stars.values()];
      render();return 'stars:'+encodeURIComponent(JSON.stringify(window.tvStars));
    }else{
      const next=teamIndex+({Right:1,Left:-1,Down:3,Up:-3}[k]||0);
      teamIndex=next<0?teams.length-1:next>=teams.length?(teamIndex===teams.length-1?0:teams.length-1):next;
    }
    render();return true
  }
  const visibleGames=now=>games.filter(g=>g.stamp>now-135*60000&&
      (filter===3?favourite(g):filter===2||(filter===1?g.channels.has('Disney+'):g.names.some(n=>g.channels.get(n)))));
  function render(){
    if(panel.hidden)return;
    tabs.forEach((t,i)=>t.classList.toggle('on',i===filter));
    if(picking){drawTeams();return}
    list.classList.remove('teams');
    text(keysHelp,'← →　Filter　　 ↑ ↓　Kamp');text(backHelp,'Tilbage　Se TV');
    const mine=filter===3&&footballProfile();
    const now=Date.now(),today=dayFmt.format(now);
    const matches=visibleGames(now);
    cursor=Math.max(mine?-2:0,Math.min(cursor,matches.length-1));
    activeGame=matches[cursor];
    const size=mine?4:6;
    const start=Math.floor(Math.max(cursor,0)/size)*size;
    const summary=feeds.map(f=>f.name+' '+(now-f.saved>=3600000?'· gemt '+dateFmt.format(f.saved)+' ':'')+timeFmt.format(f.saved));
    text(panel.querySelector('.stamp span'),pending?'Opdaterer…':summary.length?summary.join('　 ·　 ')+(feeds.length<2?'　 ·　 Delvis oversigt':''):'Ingen forbindelse');
    text(panel.querySelector('.stamp span:last-child'),'Dansk tid　 ·　 14 dage　 ·　 '+(cursor<0?matches.length+' kampe':(matches.length?cursor+1:0)+' / '+matches.length));
    list.replaceChildren();
    if(mine){
      const toggle=part(list,'div','manage alerts'+(cursor===-2?' active':''),'');
      part(toggle,'b','','Påmindelser　 ·　 '+(reminders?'Til':'Fra'));
      part(toggle,'span','','Alle profiler　 ·　 15 min. før kampstart');
      const manage=part(list,'div','manage'+(cursor===-1?' active':''),'');
      part(manage,'b','','★　Vælg hold　 ·　 '+stars.size+' valgt');
      part(manage,'span','','★　Favoritter på TV’et');
    }
    for(const g of matches.slice(start,start+size)){
      const el=part(list,'div','fixture'+(activeGame===g?' active':'')+(g.names.some(n=>g.channels.get(n))?'':' unavailable'),'');
      const date=dayFmt.format(g.stamp)===today?'I dag':dateFmt.format(g.stamp);
      part(el,'span','date',date);
      part(el,'span','kick',timeFmt.format(g.stamp));
      const clubs=part(el,'span','clubs',g.title);
      if(favourite(g)){const star=part(clubs,'b','star','★');clubs.prepend(star)}
      part(clubs,'small','',[g.league,g.stamp<=now?'Planlagt start passeret':'',g.conflict?'Kilderne er uenige':''].filter(Boolean).join('  ·  '));
      const label=filter===1?'Disney+':g.names[0];
      part(el,'span','where'+(g.channels.get(label)?'':' other'),(g.conflict?'* ':'')+[label,...g.names.filter(n=>n!==label)].join(' · '));
    }
    let note='',action='';
    if(mine&&cursor<0){
      note=!reminders?'Dine favoritter er gemt, selv om påmindelser er slået fra':
        window.tvOverlay===false?'Tillad visning over andre apps i Skærmur':
        !stars.size?'Vælg hold for at få påmindelser':'Vises på alle profiler, når TV’et er tændt';
      action=cursor===-1?'OK　Vælg hold':reminders?'OK　Slå fra':'OK　Slå til';
      if(!matches.length){
        const empty=part(list,'div','empty','');
        part(empty,'strong','',!stars.size?'Vælg de hold, du følger':pending?'Henter kampe…':!feeds.length?'Kampguiden er ikke tilgængelig':'Ingen annoncerede kampe for dine hold');
        part(empty,'span','','Bekræftede startopstillinger vises i påmindelsen, når de er tilgængelige.');
      }
    }else if(!activeGame){
      const empty=part(list,'div','empty','');
      part(empty,'strong','',pending?'Henter kampe…':!feeds.length?'Kampguiden er ikke tilgængelig':filter===1?'Ingen annoncerede kampe på Disney+':'Ingen annoncerede kampe i denne visning');
      part(empty,'span','',pending?'':!feeds.length?'Prøv igen om et minut.':'Skift filter med ← →');
      action=pending?'':'OK　Opdatér';
    }else{
      const g=activeGame;
      note=g.sources.map(s=>s.name+' '+timeFmt.format(s.stamp)+' · '+s.names).join('　　 ');
      if(!g.conflict)note=g.title+'　 ·　 '+g.sources.map(s=>s.name).join(' / ');
      const dest=filter===1?'Disney+':g.names[0];
      action=g.channels.get(dest)?'OK　Åbn '+dest:'Ingen genvej på TV’et';
    }
    text(panel.querySelector('.note span'),note);text(panel.querySelector('.note b'),action);
  }
  async function refreshGuide(){
    if(pending||panel.hidden||document.hidden)return;
    pending=true;render();
    const results=await Promise.all(['campo','tvbolden'].map(async site=>{
      const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),18000);
      try{
        const r=await fetch('/familie/tv-guide/'+site,{signal:ctrl.signal,cache:'no-store'});
        if(!r.ok)return;
        const data=await r.json();
        if(data.saved&&Array.isArray(data.rows))return {...data,name:site==='campo'?'Campo':'TVbolden'};
      }catch{}finally{clearTimeout(timeout)}
    }));
    const selected=activeGame?.key;
    feeds=results.filter(Boolean);
    games=combine(feeds);
    pending=false;loaded=Date.now();
    if(selected){
      const visible=visibleGames(loaded);
      cursor=Math.max(0,visible.findIndex(g=>g.key===selected));
    }
    render()
  }
  function showGuide(open){
    clearInterval(refreshTimer);picking=false;
    menu.classList.toggle('inGuide',open);panel.hidden=!open;
    if(!open){if(menu.open){highlight(-1);refreshProgrammes()}return}
    filter=cursor=0;render();
    refreshGuide();
    refreshTimer=setInterval(()=>{
      if(document.hidden)return;
      if(Date.now()-loaded>=15*60000)refreshGuide();else render()
    },60000);
  }
  document.addEventListener('visibilitychange',()=>{
    if(!panel.hidden&&!document.hidden){if(Date.now()-loaded>=15*60000)refreshGuide();else render()}
  });
  function guideKey(k){
    if(picking)return teamKey(k);
    if(k==='Back')showGuide(false);
    else if(k==='Right'||k==='Left'){filter=(filter+(k==='Right'?1:3))%4;cursor=filter===3&&footballProfile()?-1:0;render()}
    else if(k==='Up'||k==='Down'){cursor+=k==='Down'?1:-1;render()}
    else if(k==='OK'){
      if(filter===3&&footballProfile()&&cursor===-2){
        reminders=!reminders;render();
        return reminders?'alerts:on':'alerts:off';
      }
      if(filter===3&&footballProfile()&&cursor===-1)chooseTeams();
      else if(!activeGame)refreshGuide();
      else{
        const action=activeGame.channels.get(filter===1?'Disney+':activeGame.names[0]);
        if(action)return 'watch:'+action
      }
    }
    return true
  }
  const footballTools=menu.querySelectorAll('.footballTools button');
  const buttons = [...menu.querySelectorAll('button[data-watch]')], previous = tv.key;
  let index=-1;
  const current=()=>index<0?footballTools[-index-1]:buttons[index];
  const stationButtons=[...menu.querySelectorAll('.station')];
  const [programmeTitle,programmeTime,programmeNext]=menu.querySelector('.programme').children;
  let schedule={},programmeTimer,checked=0,fetching=false;
  function drawProgrammes(){
    clearTimeout(programmeTimer);
    if(!menu.open||!panel.hidden||document.hidden)return;
    const now=Date.now();
    let delay=30000,selected,next;
    stationButtons.forEach((button,i)=>{
      const slots=schedule[button.dataset.watch]||[];
      const show=slots.find(([start,end])=>start<=now&&now<end);
      const upcoming=slots.find(([start])=>start>now);
      if(i===index){selected=show;next=upcoming}
      button.classList.toggle('idle',!show);
      text(button.querySelector('strong'),show?.[2]||'');
      if(show){
        const [start,end]=show;
        button.style.setProperty('--elapsed',100*(now-start)/(end-start)+'%');
        delay=Math.min(delay,end-now);
      }
      if(upcoming)delay=Math.min(delay,upcoming[0]-now);
    });
    const station=stations[index];
    text(programmeTitle,station?station+'　·　'+(selected?.[2]||(fetching?'Henter program…':'Intet program oplyst')):'');
    text(programmeTime,selected?timeFmt.format(selected[0])+' – '+timeFmt.format(selected[1])+
      '　·　'+Math.ceil((selected[1]-now)/60000)+' min tilbage':'');
    text(programmeNext,next?'Næste kl. '+timeFmt.format(next[0])+'　'+next[2]:'');
    programmeTimer=setTimeout(refreshProgrammes,delay);
  }
  async function refreshProgrammes(){
    const now=Date.now();
    if(!menu.open||!panel.hidden||document.hidden||fetching||now>=checked&&now-checked<60000){
      drawProgrammes();return
    }
    checked=now;fetching=true;drawProgrammes();
    const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),18000);
    try{
      const response=await fetch('/familie/tv-programmes',{cache:'no-store',signal:ctrl.signal});
      if(!response.ok)return;
      const data=await response.json();
      const valid={};
      for(const button of stationButtons){
        const id=button.dataset.watch,slots=data?.[id];
        if(Array.isArray(slots))valid[id]=slots.filter(s=>Array.isArray(s)&&Number.isFinite(s[0])&&
          Number.isFinite(s[1])&&s[0]<s[1]&&typeof s[2]==='string').sort((a,b)=>a[0]-b[0]);
      }
      schedule=valid;
    }catch{ /* Keep the last schedule until its slots expire. */ }
    finally{clearTimeout(timeout);fetching=false;drawProgrammes()}
  }
  document.addEventListener('visibilitychange',refreshProgrammes);
  function highlight(next) {
    current().classList.remove('chosen');
    index=next;
    current().classList.add('chosen');
    current().focus({preventScroll:true});
    drawProgrammes();
    menu.querySelector('#watchHelp').textContent=index===-3?'Påsætninger, resultater og stilling':index===-2?'Bekræftede hold på banen':index===-1?'Kampstart, TV og Disney+':!available(current().dataset.watch)?'Ingen genvej på TV’et':current().dataset.watch==='ps5'?'Skift til PlayStation 5':'';
  }
  const shortcut=document.createElement('button');
  shortcut.id='watchOpen';shortcut.textContent='Se TV';
  shortcut.setAttribute('aria-haspopup','dialog');
  tab.before(shortcut);
  let fromFootball=false;
  function openMenu(){
    fromFootball=ball.open;
    const back=fromFootball?'Fodbold':document.getElementById('home').hidden?'Madplan':'I dag';
    menu.querySelector(':scope > footer span:last-child').textContent='Tilbage　'+back;
    menu.classList.add('overlay');menu.showModal();highlight(-1);
    refreshProgrammes();
    return true
  }
  shortcut.onclick=openMenu;
  function close(){if(!panel.hidden)showGuide(false);clearTimeout(programmeTimer);menu.close();menu.classList.remove('overlay')}
  menu.oncancel=e=>{e.preventDefault();close()};
  function update(){
    if(!ball.open)return;
    const help=ball.querySelector(':scope > p,.tvScore > p');
    if(help){
      const label=menu.open&&!fromFootball?'Se TV':'I dag';
      const original=help.dataset.original||help.textContent;
      help.dataset.original=original;
      const hint=document.createElement('span');
      hint.className='watchHint';hint.textContent='OK Se TV';
      const [before,after]=original.replace('Tilbage I dag','Tilbage '+label).split('OK Skift profil');
      help.replaceChildren(after===undefined?'':before,hint,after===undefined?'　 ·　 '+before:after);
    }
  }
  const changes = new MutationObserver(update);
  changes.observe(ball,{attributes:true,attributeFilter:['open'],childList:true});
  update();
  tv.key=k=>{
    if(document.querySelector('dialog[open]:not(#tvFootball):not(#seTv):not(#tvProfiles)'))return previous(k);
    if(picker.open){
      if(k!=='Down')return previous(k);
      previous('Back');return openMenu()
    }
    if(!menu.open){
      if(k==='OK'&&ball.open)return openMenu();
      return previous(k);
    }
    // The dashboard owns the football dialog and its league/fixture navigation.
    if(ball.open&&!fromFootball){
      return previous(k==='OK'?'Back':k);
    }
    if(!panel.hidden)return guideKey(k);
    if(k==='Back')close();
    else if(k==='OK'){
      if(index===-3){
        if(fromFootball){close();return true}
        if(tv.openFootball){tv.openFootball();return true}
        ball.classList.add('overlay');ball.showModal();
        // On the installed dashboard Up loads the feed when no data exists.
        // Reopening retains the selected league and assignment.
        if(!ball.querySelector('.tvScore'))previous('Up');
        return true
      }
      if(index===-2)return 'lineups';
      if(index===-1){showGuide(true);return true}
      const id=current().dataset.watch;
      if(!available(id))return true;
      if(id==='profiles'){
        close();
        if(tv.chooseProfile){tv.chooseProfile();return true}
        if(tv.selected===shortcut)previous(document.getElementById('home').hidden?'Back':'Right');
        return previous('OK')
      }
      return 'watch:'+id;
    }else if(k==='Left'||k==='Right'){
      if(index<0)highlight(-1-((-index-1+(k==='Left'?2:1))%3));
      else highlight(index-index%4+(index%4+(k==='Left'?3:1))%4);
    }else if(k==='Up'||k==='Down'){
      const next=index+(k==='Up'?-4:4);
      const columns=[0,2,3];
      highlight(index<0?(k==='Up'?20:0)+columns[-index-1]:(next<0||next>=buttons.length?[-1,-1,-2,-3][index%4]:next));
    }
    return true;
  };
  return true;
})()
