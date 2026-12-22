// Only forward an image, never speaker headers or error text.
const bytes=msg.payload;
const type=String(msg.headers&&msg.headers["content-type"]||"").split(";")[0].trim().toLowerCase();
const valid=msg.statusCode===200&&Buffer.isBuffer(bytes)&&bytes.length>=12&&bytes.length<=2*1024*1024&&(
  type==="image/jpeg"&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255||
  type==="image/png"&&bytes.slice(0,8).toString("hex")==="89504e470d0a1a0a"||
  type==="image/webp"&&bytes.slice(0,4).toString()==="RIFF"&&bytes.slice(8,12).toString()==="WEBP"
);
msg.headers={"Content-Type":valid?type:"text/plain","X-Content-Type-Options":"nosniff","Cache-Control":"private, no-store"};
delete msg.responseCookies;
delete msg.responseUrl;
delete msg.url;
if(!valid){msg.statusCode=404;msg.payload=""}
return msg;
