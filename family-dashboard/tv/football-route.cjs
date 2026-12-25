'use strict';
// Register before the generic dashboard routes. No HTTP, cross-origin or non-TV access.
module.exports=function football(file,host,display){
 return function(req,res,tls){
  const h=req.headers;
  if(!tls||req.method!=='GET'||String(req.socket.remoteAddress).replace(/^::ffff:/,'')!==display||
     h.host!==host||h['x-familie']!=='1'||(h.origin&&h.origin!=='https://'+host)){
   res.writeHead(403);res.end();return
  }
  require('fs').readFile(file,(err,body)=>{
   res.writeHead(err?503:200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   res.end(err?'{}':body)
  })
 }
};
