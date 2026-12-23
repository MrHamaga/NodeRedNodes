// File nodes append a newline after each write. Preserve a torn final object
// in place. The next append seals it with RS (never legal inside JSON).
let recovered=false;
function* journal(key){
 const text=String(msg.payload||""),lines=text.split("\n");
 let prefix=text&&!text.endsWith("\n")?"\n":"";
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(!line.trim())continue;
  const sealed=line.endsWith("\x1e"),raw=sealed?line.slice(0,-1):line;
  let entry;
  try{entry=JSON.parse(raw)}
  catch(e){
   // Node's JSON parser reports EOF or a position just past the last
   // character. A syntax error earlier in the row is not a torn append.
   const position=/at position (\d+)/.exec(e.message);
   const truncated=e.message==="Unexpected end of JSON input"||(position&&Number(position[1])===raw.length);
   if(!raw.startsWith("{")||!truncated||(!sealed&&i!==lines.length-1))throw e;
   if(!sealed){
    prefix="\x1e\n";
    recovered=true
   }
   continue
  }
  if(sealed)throw Error("Unexpected record separator");
  yield entry
 }
 flow.set(key+"Prefix",prefix)
}
function journalStatus(label){
 node.status(recovered?{fill:"yellow",shape:"ring",text:label+" · ufuldstændig sidste linje"}:
  {fill:"green",shape:"dot",text:label+" klar"})
}
