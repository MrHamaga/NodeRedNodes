function createLyricsView($,refresh){
 const view=$("lyrics"),lines=$("lyricLines"),pages=$("lyricPages"),message=$("lyricMessage");
 const controls=[$("quickToggle"),$("quickNext"),$("quickVolume")];
 let group,request,song,timer,poll,source,cues=[],current=-1,clock;
 const active=()=>!view.hidden;
 function cover(url){
   view.style.setProperty("--art",active()&&url?'url("'+url+'")':"none");
 }
 function open(g){
   group=g.key;
   // Use the existing modal and close button so installed TV remotes keep their Back and focus behavior.
   $("sound").hidden=true;
   $("lyricHeader").append($("sClose"));
   $("sClose").setAttribute("aria-label","Luk sangtekst");
   $("lyricControls").append(...controls);
   view.hidden=false;
   $("sonosPanel").hidden=false;
   $("sClose").focus();
   cover($("playingCover").hidden?"":$("playingCover").src);
   heading(g);
   message.textContent="Henter sangtekst…";
   timer=setInterval(tick,120);
   poll=setInterval(refresh,3000);
 }
 function close(){
   clearInterval(poll);clearInterval(timer);
   reset();
   view.hidden=true;
   cover("");
   $("sound").querySelector(".bar").append($("sClose"));
   $("sClose").setAttribute("aria-label","Luk Sonos");
   $("nowPlaying").append(...controls);
   $("sound").hidden=false;
 }
 function reset(){
   const previous=request;
   request=null;song=null;clock=null;source=null;current=-1;cues=[];
   if(previous)previous.abort();
   lines.replaceChildren();lines.className="";lines.scrollTop=0;
   pages.hidden=true;
   $("lyricTime").textContent=$("lyricSource").textContent=message.textContent="";
 }
 function heading(g){
   $("lyricTitle").textContent=g?.title||"Sangtekst";
   $("lyricArtist").textContent=g?[g.artist,g.rooms.map(r=>r.name).join(" + ")].filter(Boolean).join(" · "):"";
   $("lyricControls").hidden=!g;
 }
 function parse(text){
   const result=[];
   const offset=Number(/\[offset:([+-]?\d+)\]/i.exec(text)?.[1]||0)/1000;
   for(const row of text.split(/\r?\n/)){
     const stamps=/\[(\d{1,3}):([0-5]\d(?:\.\d+)?)\]/g;
     const words=row.replace(stamps,"").trim();
     for(const m of row.matchAll(stamps)){
       result.push({at:Number(m[1])*60+Number(m[2])-offset,words:words||"♪"});
     }
   }
   return result.sort((a,b)=>a.at-b.at);
 }
 function render(){
   const timed=clock&&cues.length>0;
   const plain=source.plain||cues.map(c=>c.words).join("\n");
   if(!timed&&!plain){
     message.textContent=source.instrumental?"Instrumentalnummer":"Ingen sangtekst til dette nummer";
     return;
   }
   message.textContent="";
   $("lyricSource").textContent=timed?"LRCLIB":"LRCLIB · Uden timing";
   lines.className=timed?"timed":"plain";
   current=-1;lines.replaceChildren();
   if(timed){
     const fragment=document.createDocumentFragment();
     for(const cue of cues){
       const p=document.createElement("p");p.textContent=cue.words;fragment.append(p);
     }
     lines.append(fragment);
   }else lines.textContent=plain;
   lines.scrollTop=0;
   layout();tick();
 }
 function layout(){
   if(!active())return;
   pages.hidden=lines.className!=="plain"||lines.scrollHeight<=lines.clientHeight;
   current=-2;
 }
 window.addEventListener("resize",layout);
 Array.from(pages.children).forEach((button,i)=>{
   button.onclick=()=>lines.scrollBy(0,(i?1:-1)*lines.clientHeight*.8);
 });
 function update(g,serverTime){
   heading(g);
   const id=g?.lyricsId;
   if(!id){
     reset();
     message.textContent=g?"Ingen sangtekst til dette nummer":"Afventer afspilning i den valgte gruppe";
     return;
   }
   if(song!==id)reset();
   const playing=g.state==="playing",hadClock=!!clock;
   const age=Number.isFinite(serverTime-g.sampledAt)?Math.max(0,serverTime-g.sampledAt):0;
   clock=Number.isFinite(g.elapsed)&&g.duration>0?
     {start:g.elapsed+(playing?age/1000:0),at:performance.now(),playing,duration:g.duration}:null;
   if(song===id){
     if(source&&hadClock!==!!clock)render();
     tick();return;
   }
   song=id;
   message.textContent="Henter sangtekst…";
   const x=request=new XMLHttpRequest();
   x.open("GET","/SmartSettings?sonos=1&lyrics="+encodeURIComponent(id));
   x.setRequestHeader("X-Familie","1");x.responseType="json";x.timeout=12000;
   x.onloadend=()=>{
     if(request!==x)return;
     request=null;
     if(x.status!==200||!x.response){
       message.textContent="Kunne ikke hente sangteksten. Luk og prøv igen.";return;
     }
     source=x.response;
     cues=parse(source.synced||"");
     render();
   };
   x.send();
 }
 const format=n=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
 function tick(){
   if(document.hidden)return;
   const elapsed=clock?Math.min(clock.duration,clock.start+(clock.playing?(performance.now()-clock.at)/1000:0)):0;
   const time=clock?format(elapsed)+" / "+format(clock.duration):"";
   if($("lyricTime").textContent!==time)$("lyricTime").textContent=time;
   if(!clock||!cues.length)return;
   let i=cues.length-1;
   while(i>=0&&cues[i].at>elapsed)i--;
   if(current===i)return;
   lines.querySelector("[aria-current]")?.removeAttribute("aria-current");
   current=i;
   const p=lines.children[Math.max(i,0)];
   if(i>=0)p.setAttribute("aria-current","true");
   lines.scrollTo({top:p.offsetTop+(p.offsetHeight-lines.clientHeight)/2,
     behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
 }
 return {open,close,update,active,cover,group:()=>group};
}
