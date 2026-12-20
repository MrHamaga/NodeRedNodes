const w=msg.payload,c=w&&w.current,h=w&&w.hourly;
if(msg.statusCode!==200||!c||!h||!Number.isFinite(c.temperature_2m)||!Array.isArray(h.time)||h.time.length<24){
 node.status({fill:"red",shape:"ring",text:"Vejr · "+String(msg.statusCode||"fejl").slice(0,40)});
 flow.set("wxIssue",String(msg.statusCode||"fejl").slice(0,48));return;
}
const ts=Date.now();
if(Math.abs(c.time*1000-ts)>7200000){flow.set("wxIssue","Tidsforskel");return}
const hours=h.time.map((t,i)=>[t,h.temperature_2m[i],h.weather_code[i],h.wind_speed_10m[i],h.precipitation_probability[i],h.precipitation[i],h.is_day[i]]).filter(a=>a[0]*1000>ts-3600000).slice(0,30);
flow.set("weather",{ts:ts,current:c,hours:hours});flow.set("wxIssue","");node.status({fill:"green",shape:"dot",text:"__CITY__ · "+c.temperature_2m+" °C"});return;
