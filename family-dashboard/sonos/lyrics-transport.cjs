'use strict';
// Optional bridge for installations where Node-RED's own TLS client cannot reach LRCLIB.
// Only a base64 argument can reach the exec node. Album art stays on the local HTTP path.
function route(msg) {
  if (!msg.lyricsSong) return [msg, null];
  const {artist, title} = msg.lyricsSong;
  msg.payload = Buffer.from(JSON.stringify({artist, title})).toString('base64');
  delete msg.url;
  return [null, msg];
}

async function lookup(arg) {
  const {artist, title} = JSON.parse(Buffer.from(arg, "base64").toString("utf8"));
  const url = new URL("https://lrclib.net/api/search");
  url.searchParams.set("track_name", title);
  url.searchParams.set("artist_name", artist);
  const response = await fetch(url, {
    redirect: "error", signal: AbortSignal.timeout(9000),
    headers: {Accept: "application/json", "User-Agent": "FamilieDashboard/1.0"}
  });
  if (response.status !== 200 || response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    await response.body?.cancel();
    throw Error("Invalid lyrics response");
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > 2 * 1024 * 1024) throw Error("Lyrics response too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// Restore the binary HTTP response expected by cover.js, including its 502 handling.
function result(msg) {
  msg.payload = Buffer.from(msg.payload);
  msg.statusCode = msg.rc && msg.rc.code === 0 && msg.payload.length ? 200 : 502;
  msg.headers = {'content-type': 'application/json'};
  delete msg.rc;
  return msg;
}

function transport(runtime, tab, artwork, validate) {
  if (!/^(node|\/[a-zA-Z0-9_./-]+)$/.test(runtime)) throw Error('Invalid Node executable');
  const script = `(${lookup})(process.argv[1]).then(bytes => process.stdout.write(bytes), () => process.exitCode = 1)`;
  if (script.includes("'")) throw Error('Unsafe quoting in lyrics helper');
  const command = `${runtime} -e '${script}'`;
  const dispatch = 'fa19286a.1c5801', request = 'fa19286a.1c5802', response = 'fa19286a.1c5803';
  return [
    {id:dispatch, z:tab, type:'function', name:'Route Sonos media', x:620, y:1010, outputs:2,
      func:`return (${route})(msg);`, wires:[[artwork],[request]]},
    {id:request, z:tab, type:'exec', name:'LRCLIB', x:870, y:1070, command,
      addpay:true, append:'', useSpawn:'false', timer:'11', oldrc:'false', wires:[[response],[],[]]},
    {id:response, z:tab, type:'function', name:'Lyrics response', x:1100, y:1070, outputs:1,
      func:`return (${result})(msg);`, wires:[[validate]]}
  ];
}
module.exports = {transport};
