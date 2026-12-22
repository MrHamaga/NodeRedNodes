// The same binary HTTP request node handles both allowlisted sources.
const bytes=msg.payload;
const type=String(msg.headers&&msg.headers["content-type"]||"").split(";")[0].trim().toLowerCase();
delete msg.responseCookies;
delete msg.responseUrl;
delete msg.url;
if(msg.lyricsSong){
 const song=msg.lyricsSong;
 delete msg.lyricsSong;
 msg.headers={"Content-Type":"application/json","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
 let rows;
 if(msg.statusCode===200&&type==="application/json"&&Buffer.isBuffer(bytes)&&bytes.length<=2*1024*1024){
   try{rows=JSON.parse(bytes.toString("utf8"))}catch(_){}
 }
 if(!Array.isArray(rows)){msg.statusCode=502;msg.payload={error:"Kunne ikke hente sangteksten"};return msg}
 const normalize=s=>typeof s==="string"?s.normalize("NFC").trim().replace(/\s+/g," ").toLowerCase():"";
 const text=s=>typeof s==="string"&&s.length<=100000?s.trim():"";
 const matches=rows.filter(r=>r&&normalize(r.trackName)===normalize(song.title)&&normalize(r.artistName)===normalize(song.artist)&&
    (!song.duration||Number.isFinite(r.duration)&&Math.abs(r.duration-song.duration)<=2));
 const match=matches.find(r=>text(r.syncedLyrics))||matches.find(r=>text(r.plainLyrics))||matches[0];
 msg.payload=match?{synced:text(match.syncedLyrics),plain:text(match.plainLyrics),instrumental:match.instrumental===true}:{};
 return msg;
}
const valid=msg.statusCode===200&&Buffer.isBuffer(bytes)&&bytes.length>=12&&bytes.length<=2*1024*1024&&(
  type==="image/jpeg"&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255||
  type==="image/png"&&bytes.slice(0,8).toString("hex")==="89504e470d0a1a0a"||
  type==="image/webp"&&bytes.slice(0,4).toString()==="RIFF"&&bytes.slice(8,12).toString()==="WEBP"
);
msg.headers={"Content-Type":valid?type:"text/plain","X-Content-Type-Options":"nosniff","Cache-Control":"private, no-store"};
if(!valid){msg.statusCode=404;msg.payload=""}
return msg;
