const assert=require("assert");
async function simulate(handlerSource,opts){
 const calls=[],status={},queue='x-rincon-queue:leader#0';
 const g={ID:'test',Coordinator:'leader',ZoneGroupMember:[
  {UUID:'leader',ZoneName:'A',Location:'http://127.0.0.10:1400/'},
  {UUID:'child',ZoneName:'B',Location:'http://127.0.0.11:1400/'}]};
 const msg={req:{method:'POST',socket:{remoteAddress:'127.0.0.15'},headers:{host:'127.0.0.1:1880','x-familie':'1','content-type':'application/json'}},
 payload:{action:opts.radio?'radio':'list',room:'B',key:JSON.stringify(['test','leader',['child','leader']]),value:opts.radio?'s45455':opts.person||0,id:opts.id}};
 let track,mode=opts.initialMode||'NORMAL',checks=0,size=opts.prior;
 const external='x-sonos-vli:spotify:demo';
 let source=opts.connect?external:queue,delay=opts.delay||0;
 let state=opts.state||'playing';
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

async function test(nodes,selected){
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
 req.query.v="mix4";assert.equal(run(pulse,{req}).payload,"ok");
 const scenario=o=>simulate(handler.src,Object.assign({extra,id:selected[1][1],count:7,prior:5,random:0.6},o));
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
