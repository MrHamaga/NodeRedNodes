const fs=require("fs"),dir="__DATA__/familie-fotos-v1/";
const items={};
if(fs.existsSync(dir))for(const f of fs.readdirSync(dir)){
 if(!/^(?:__KEY0__|__KEY1__|__KEY2__|__KEY3__|b[a-f0-9]{10,24})\.jpg$/.test(f))continue;
 const s=fs.lstatSync(dir+f);
 if(s.isFile()&&s.size>0&&s.size<=600000)items[f.slice(0,-4)]={v:Math.floor(s.mtime.getTime()),size:s.size};
}
console.log(JSON.stringify(items));
