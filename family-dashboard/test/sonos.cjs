const assert=require("assert");
async function simulate(handlerSource,opts){
 const calls=[],status={},queue='x-rincon-queue:leader#0';
 const g={ID:'test',Coordinator:'leader',ZoneGroupMember:[
  {UUID:'leader',ZoneName:'A',Location:'http://127.0.0.10:1400/'},
  {UUID:'child',ZoneName:'B',Location:'http://127.0.0.11:1400/'}]};
 const msg={req:{method:'POST',socket:{remoteAddress:'127.0.0.15'},headers:{host:'127.0.0.1:1880','x-familie':'1','content-type':'application/json'}},
 payload:{action:opts.radio?'radio':'list',room:'B',key:JSON.stringify(['test','leader',['child','leader']]),value:opts.radio?'s45455':opts.person||0,id:opts.id}};
 Object.assign(msg.payload,opts.quick);
 let track,mode=opts.initialMode||'NORMAL',checks=0,size=opts.prior;
 const external='x-sonos-vli:spotify:demo';
 let source=opts.connect?external:queue,delay=opts.delay||0;
 let state=opts.state||'playing',position=4;
 const volumes={A:13,B:17,...opts.volumes};
 const directory={Browse:o=>{assert.equal(o.ObjectID,"Q:0");return {TotalMatches:String(opts.race?size+1:size),UpdateID:"33"}}};
 const av={
  GetCurrentTransportActions:()=>({Actions:opts.actions||'Play, Pause, Stop, Next'}),
  AddURIToQueue:x=>{
   assert(x.EnqueuedURI.endsWith(opts.id));calls.push('add');
   if(opts.failAdd)throw Error('rejected');
   const first=mode.startsWith('SHUFFLE')||opts.interleave?1:size+1;
   size+=opts.count;
   if(opts.externalShuffle)mode='SHUFFLE_NOREPEAT';
   return {FirstTrackNumberEnqueued:String(first),NumTracksAdded:String(opts.count),NewQueueLength:String(size)};
  },
  RemoveTrackRangeFromQueue:x=>{
   assert.deepStrictEqual(x,{InstanceID:0,UpdateID:33,StartingIndex:1,NumberOfTracks:opts.prior});
   calls.push("remove");if(!opts.failedRemove)size-=x.NumberOfTracks;return {};
  },
  GetPositionInfo:()=>({Track:String(track)}),GetMediaInfo:()=>{
   if(opts.reclaim&&calls.includes('add'))source=external;
   if(source===queue&&opts.connect&&delay>0){delay--;return {CurrentURI:external,NrTracks:1}}
   return {CurrentURI:opts.radio?'x-sonosapi-stream:s45455?':source,NrTracks:source===external?1:size};
  }
 };
 const S={Helpers:{EncodeXml:s=>s},Sonos:function(ip){
   this.getAllGroups=()=>++checks===opts.change?[]:[g];
   const room=ip==='127.0.0.10'?'A':'B';
   this.getVolume=()=>volumes[room];
   this.setVolume=v=>{calls.push([room,v]);if(opts.failedRoom===room)throw Error('offline');volumes[room]=v};
   if(ip!=='127.0.0.10')return;
   Object.assign(this,{contentDirectoryService:()=>directory,avTransportService:()=>av,
    setAVTransportURI:x=>{
     assert.equal(x.uri,queue);assert(x.onlySetUri);calls.push('queue');
     if(!opts.refuse){source=queue;if(opts.queueMode)mode=opts.queueMode}
     return true;
    },
    selectTrack:t=>{calls.push('seek');track=t;return true},
    setPlayMode:m=>{if(!opts.stuck&&source!==external)mode=m;calls.push(m);return {}},
    getPlayMode:()=>opts.rejectMode||opts.modeLost&&calls.includes("play")?'NORMAL':mode,
    play:()=>{calls.push('play');state='playing';return true},playTuneinRadio:()=>{calls.push('radio');return true},
    pause:()=>{calls.push('pause');state='paused';return true},
    next:()=>{calls.push('next');if(!opts.ignored)position++;return true},
    currentTrack:()=>({queuePosition:position}),
    getCurrentState:()=>state});
 }};
 const globals={wakeUpExtra:opts.extra,sonos:S,wakeUpReady:true,sonosMonitorRoster:{at:Date.now(),rooms:{a:{ip:'127.0.0.10'}}}};
 const math=Object.create(Math);math.random=()=>opts.random;
 const run=new Function('msg','node','global','context','Math','setTimeout','clearTimeout',handlerSource);
 const reply=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error("No reply")),2000);
  function accept(r){clearTimeout(timer);resolve(r[0])}
  const out=run(msg,{send:accept,warn:()=>{}},{get:k=>globals[k]},{get:k=>status[k],set:(k,v)=>status[k]=v},math,(f,ms)=>setTimeout(f,ms===800||ms===300?0:ms),clearTimeout);
  if(out)accept(out);
 });
 assert(!status.busy);
 return {code:reply.statusCode,track,mode,calls,note:reply.payload.note,error:reply.payload.error};
}

async function testLyricsTransport(lookup, response, sync) {
 const {transport}=require('../sonos/lyrics-transport.cjs');
 const [route,exec,finish]=transport('node','tab','art','validate');
 const dispatch=new Function('msg',route.func),receive=new Function('msg',finish.func);
 const art={url:'http://127.0.0.10:1400/getaa?demo'};
 assert.deepStrictEqual(dispatch(art),[art,null]);
 assert.deepStrictEqual(route.wires,[['art'],[exec.id]]);
 assert.deepStrictEqual(exec.wires,[[finish.id],[],[]]);
 assert.deepStrictEqual(finish.wires,[['validate']]);
 const [local,msg]=dispatch({...lookup});
 assert.equal(local,null);
 assert.match(msg.payload,/^[A-Za-z0-9+/]+=*$/);
 assert(!msg.url);
 // Execute the actual inline program with an intercepted fetch.
 const [,program]=exec.command.match(/^node -e '([^']+)'$/);
 assert.strictEqual(exec.addpay,true);
 assert.strictEqual(exec.append,'');
 assert.strictEqual(exec.useSpawn,'false');
 const run=async reply=>{
   let payload='',code=0;
   const proc={argv:['node',msg.payload],stdout:{write:b=>{payload=b.toString()}},set exitCode(v){code=v}};
   await new Function('process','fetch','return '+program)(proc,async (url,options)=>{
     assert.equal(url.href,lookup.url.replaceAll('%20','+'));
     assert.equal(options.redirect,'error');
     assert(options.signal);
     return reply;
   });
   return response(receive({...msg,payload,rc:{code}}));
 };
 const json=body=>new Response(body,{headers:{'Content-Type':'application/json; charset=utf-8'}});
 const ok=await run(json(JSON.stringify([sync])));
 assert.equal(ok.statusCode,200);
 assert.equal(ok.payload.synced,sync.syncedLyrics);
 assert.deepStrictEqual((await run(json('[]'))).payload,{});
 for(const bad of [new Response('[]'),new Response('[]',{status:503,headers:{'Content-Type':'application/json'}}),
     json('invalid'),json('[]'+' '.repeat(2*1024*1024))]){
   assert.equal((await run(bad)).statusCode,502);
 }
 assert.equal(response(receive({...msg,payload:'[]',rc:{code:1}})).statusCode,502);
 console.log('PASS isolated lyrics HTTPS transport and unchanged artwork routing');
}
async function testArtwork(handler,cover){
 const context=new Map(),route=new Function('msg','node','global','context',handler);
 const response=new Function('msg',cover);
 let art='/getaa?s=1&u=demo';
 const song={artist:"A & B",title:"Sommer?",position:12,duration:201,queuePosition:5};
 const player={host:'127.0.0.10',getCurrentState:()=> 'playing',currentTrack:()=>({albumArtURI:art,...song}),
   getAllGroups:()=>[{ID:'test',Coordinator:'one',ZoneGroupMember:{UUID:'one',ZoneName:'A',Location:'http://127.0.0.10:1400/'}}]};
 const globals={wakeUpReady:true,sonos:{Sonos:function(){return player}},sonosMonitorRoster:{at:Date.now(),rooms:{a:{ip:player.host}}}};
 const get=(query={})=>new Promise(resolve=>{
   const req={query,method:"GET",socket:{remoteAddress:"127.0.0.50"},headers:{"x-familie":"1",host:"127.0.0.1:1880"}};
   const out=route({req},{send:resolve},{get:k=>globals[k]},context);
   if(out)resolve(out);
 });
 const status=async()=>{context.delete("cache");return (await get())[0].payload.groups[0]};
 const group=await status();assert(group.cover);assert(!JSON.stringify(group).includes("getaa"));
 assert.equal(group.elapsed,12);assert.equal(group.position,5);assert.equal(group.duration,201);
 assert(group.sampledAt<=(await get())[0].payload.serverTime);
 assert.equal((await get({lyrics:"https://bad.example"}))[0].statusCode,404);
 const lookup=(await get({lyrics:group.lyricsId}))[2];
 assert.equal(lookup.url,"https://lrclib.net/api/search?track_name=Sommer%3F&artist_name=A%20%26%20B");
 assert.equal(lookup.followRedirects,false);
 const lyricReply=(rows,type="application/json")=>response({...lookup,headers:{"content-type":type,"set-cookie":"bad"},
    statusCode:200,payload:Buffer.from(JSON.stringify(rows))});
 const plain={artistName:"A & B",trackName:"sommer?",duration:201,plainLyrics:"Hello"};
 const sync={...plain,syncedLyrics:"[00:02.30] Hello",private:"unused"};
 await testLyricsTransport(lookup,response,sync);
 const result=lyricReply([{...sync,artistName:"C"},{...sync,duration:222},plain,sync]);
 assert.deepStrictEqual(result.payload,{synced:sync.syncedLyrics,plain:"Hello",instrumental:false});
 assert(!result.url&&!result.lyricsSong&&!result.headers["set-cookie"]);
 assert.deepStrictEqual(lyricReply([{...sync,duration:210},{...sync,trackName:"Sommer? live"}]).payload,{});
 assert.equal(lyricReply([plain]).payload.plain,"Hello");
 assert.equal(lyricReply({}).statusCode,502);
 assert.equal(lyricReply([],"text/html").statusCode,502);
 song.position=25;
 context.get("cache").at-=4000;
 assert.equal((await get())[0].payload.groups[0].elapsed,12);
 const fresh=(await get({sync:"1"}))[0].payload.groups[0];
 assert.equal(fresh.elapsed,25);assert.equal(fresh.lyricsId,group.lyricsId);
 context.get("songs")[0].at=0;
 assert.equal((await get({lyrics:group.lyricsId}))[0].statusCode,404);
 console.log("PASS Sonos playback clock, lyrics matching, expiry and response filtering");
 assert.equal((await status()).cover,group.cover);
 const request=(await get({cover:group.cover}))[2];
 assert.equal(request.url,"http://127.0.0.10:1400"+art);
 assert.strictEqual(request.followRedirects,false);
 assert.equal((await get({cover:"invalid"}))[0].statusCode,404);
 for(art of [null,'https://example.test/cover','/other?u=demo','/getaa?x=1\r\n']){
   assert.equal((await status()).cover,null);
 }
 context.get("covers")[0].at=0;
 assert.equal((await get({cover:group.cover}))[0].statusCode,404);
 const jpeg=Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(24)]);
 function send(payload,statusCode=200,type='image/jpeg'){
    return response({payload,statusCode,headers:{'content-type':type,'set-cookie':'test'},responseCookies:{},url:'local'});
 }
 const image=send(jpeg);assert.equal(image.statusCode,200);assert.equal(image.payload,jpeg);
 assert(!image.headers['set-cookie']&&!image.responseCookies&&!image.url);
 for(const r of [send(jpeg,302),send(jpeg,200,"image/svg+xml"),send(Buffer.alloc(24)),send('offline')]){
   assert.equal(r.statusCode,404);assert.equal(r.payload,'');
 }
 console.log("PASS Sonos artwork lookup, expiry and binary responses");
}
async function test(nodes,selected){
 await testArtwork(nodes.handler.src,nodes.cover.src);
 const {handler,restore,set,save,get,pulse}=nodes;
 const data={},ctx={get:k=>data[k],set:(k,v)=>data[k]=v};
 const run=(n,msg)=>new Function('msg','node','global','flow',n.src)(msg,{error:m=>{throw Error(m)}},ctx,ctx);
 const req={query:{radio:"1"},socket:{remoteAddress:"127.0.0.50"},headers:{'x-familie':"1",host:"127.0.0.1:1880","content-type":"application/json"}};
 run(restore,{payload:JSON.stringify({mode:"pause",zones:[]})});
 data.wakeUpExtra=Object.assign({},data.wakeUpExtra,{lists:[["Demo","a".repeat(22)],["",""],["",""],["",""]],favs:["s45455"]});
 const before=run(get,{req}).payload;
 const extra=JSON.parse(JSON.stringify(before.extra));
 extra.lists=[[before.extra.lists[0]].concat(selected),[],[selected[0],selected[1]],[]];
 function change(e){return run(set,{req,res:{},_msgid:"a",payload:Object.assign({},before,{extra:e})})}
 for(const row of [[selected[0],selected[0]],[[1,selected[0][1]]],[["bad","abc"]],new Array(21).fill(selected[0])]){
   assert.equal(change(Object.assign({},extra,{lists:[row,[],[],[]]}))[0].statusCode,400);
 }
 const record=change(extra)[1],persisted=record.payload;
 assert.deepStrictEqual(run(save,record).payload.extra,extra);
 assert.equal(change(before.extra)[0].statusCode,409);
 data.wakeUpReady=false;
 run(restore,{payload:persisted});
 assert.deepStrictEqual(run(get,{req}).payload.extra,extra);
 assert.equal(run(pulse,{req}).payload,"ok");
 req.query.v="dag3";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="mix4";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="foto5";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="play6";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="art7";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="theme8";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="blue9";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="gray10";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="hub11";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="gray12";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="jul13";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="season14";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="motion15";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="days16";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="chef18";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="frame19";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="slides20";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="tvframe21";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="lyrics22";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="wheel23";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="volume24";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="volume24b";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="recipes25";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="weekly26";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="taste31";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="colours36";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="palette40";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="humidity41";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="compare49";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="ranges50";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="sound51";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="sund52";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="hjem53";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="hold54";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="skins55";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="amp56";assert.equal(run(pulse,{req}).payload,"reload");
 req.query.v="overview82";assert.equal(run(pulse,{req}).payload,"ok");
 assert.equal(run(pulse,{req}).headers,undefined);
 const hub={...req,socket:{remoteAddress:'::ffff:127.0.0.2'}};
 const response=new Function('msg','node','flow',pulse.src)({req:hub},{status(){}},ctx);
 assert.equal(response.headers['X-Familie-Display'],'hub');
 assert(data.seen);
 const scenario=o=>simulate(handler.src,Object.assign({extra,id:selected[1][1],count:7,prior:5,random:0.6},o));
 const quick=(action,body={},opts={})=>scenario({quick:{action,...body},...opts});
 for(const action of ['pause','play','next']){
   const state=action==='play'?'paused':'playing';
   const ok=await quick(action,{position:4},{state});
   assert.equal(ok.code,200);assert.deepStrictEqual(ok.calls,[action]);
   for(const fail of [{actions:'Stop'},{change:2},{state:'stopped'}]){
     const r=await quick(action,{position:4},{state,...fail});
     assert.equal(r.code,409);assert.deepStrictEqual(r.calls,[]);
   }
 }
 assert.deepStrictEqual((await quick('next',{position:3})).calls,[]);
 const ignored=await quick('next',{position:4},{ignored:true});
 assert.equal(ignored.code,503);assert.deepStrictEqual(ignored.calls,['next']);
 const adjust=(value,previous={B:17,A:13},opts)=>quick('groupVolume',{previous,value},opts);
 assert.deepStrictEqual((await adjust(-2)).calls,[['A',11],['B',15]]);
 assert.deepStrictEqual((await adjust(2)).calls,[['A',15],['B',19]]);
 for(const volumes of [{A:39,B:25},{A:0,B:1}]){
   const r=await adjust(volumes.A?2:-2,volumes,{volumes});
   assert.equal(r.code,200);assert.deepStrictEqual(r.calls,volumes.A?[['A',40],['B',27]]:[['B',0]]);
 }
 for(const r of [await adjust(20),await adjust(2,{A:13}),await adjust(2,{A:12,B:17}),
    await adjust(2,{A:40,B:17},{volumes:{A:40}}),await adjust(-2,undefined,{change:2})]){
   assert(r.code>=400);assert.deepStrictEqual(r.calls,[]);
 }
 assert.equal((await adjust(-2,undefined,{failedRoom:'B'})).code,503);
 for(const prior of [0,5])for(const count of [1,7])for(const random of [0,0.6,0.99999]){
   const r=await scenario({prior,count,random});
   assert.equal(r.code,200,JSON.stringify(r));assert.equal(r.track,1+Math.floor(random*count));assert.equal(r.mode,"SHUFFLE_NOREPEAT");
   assert.deepStrictEqual(r.calls,['add'].concat(prior?['remove']:[],['queue','SHUFFLE_NOREPEAT','seek','play']));
 }
 for(const o of [{count:0},{rejectMode:true},{change:3},{race:true},{failedRemove:true},{person:1},{id:'bad'},{id:undefined}]){
   const r=await scenario(o);
   assert(r.code>=400);assert(!r.calls.includes('play'));
   if(!o.rejectMode&&!o.failedRemove)assert(!r.calls.includes("remove"));
   if(r.code===400)assert.equal(r.calls.length,0);
 }
 assert.equal((await scenario({modeLost:true})).code,503);
 assert.equal((await scenario({person:2})).code,200);
 assert.equal((await scenario({extra:before.extra,id:before.extra.lists[0][1]})).code,200);
 const radio=await scenario({radio:true});assert.equal(radio.code,200);assert.deepStrictEqual(radio.calls,['radio']);
 for(const initialMode of ['SHUFFLE','SHUFFLE_NOREPEAT']){
   const r=await scenario({initialMode,prior:229,count:50});
   assert.equal(r.code,200,JSON.stringify(r));
   assert.deepStrictEqual(r.calls,['NORMAL','add','remove','queue','SHUFFLE_NOREPEAT','seek','play']);
   for(const failure of [{count:0},{failAdd:true},{interleave:true},{race:true},{change:4},{stuck:true}]){
     const failed=await scenario(Object.assign({initialMode},failure));
     assert.equal(failed.code,failure.change?409:503);
     assert.equal(failed.mode,initialMode);
     assert(!failed.calls.includes('remove')&&!failed.calls.includes('play'));
     if(failure.stuck)assert(!failed.calls.includes('add'));
   }
 }
 const connect={connect:true,initialMode:'SHUFFLE_NOREPEAT',prior:100,actions:'Set, Stop, Play'};
 for(const state of ['playing','paused']){
   const r=await scenario({...connect,state,delay:2});
   assert.equal(r.code,200,JSON.stringify(r));
   assert.deepStrictEqual(r.calls,['queue','NORMAL','add','remove','SHUFFLE_NOREPEAT','seek','play']);
 }
 const empty=await scenario({...connect,prior:0,queueMode:'NORMAL'});
 assert.equal(empty.code,200);
 assert.deepStrictEqual(empty.calls,['queue','add','SHUFFLE_NOREPEAT','seek','play']);
 for(const failure of [{refuse:true},{change:3},{stuck:true},{failAdd:true},{reclaim:true}]){
   const r=await scenario({...connect,...failure});
   assert(r.code>=400);
   assert(!r.calls.includes('remove')&&!r.calls.includes('play'));
   if(failure.refuse||failure.stuck||failure.change)assert(!r.calls.includes('add'));
   if(failure.change)assert.deepStrictEqual(r.calls,[]);
 }
 const raced=await scenario({externalShuffle:true});
 assert.equal(raced.code,503);assert(!raced.calls.includes('remove'));
 console.log("PASS settings, persistence, validation, shuffled queue replacement and failure recovery");
}
const {nodes,sonos}=require('../build.cjs').build();
const pulse=nodes.find(n=>n.id===nodes.find(x=>x.url==='/familie/puls').wires[0][0]);
const sources=Object.fromEntries(Object.entries({...sonos,pulse:pulse.func}).map(([name,src])=>[name,{src}]));
test(sources,require('./fixtures.cjs')).catch(e=>{console.error(e);process.exitCode=1});
