import {createHash} from 'node:crypto';
import {BridgedDeviceBasicInformationClient as Info} from '@matter/main/behaviors/bridged-device-basic-information';
import {TemperatureMeasurementClient as Temperature} from '@matter/main/behaviors/temperature-measurement';
import {RelativeHumidityMeasurementClient as Humidity} from '@matter/main/behaviors/relative-humidity-measurement';
import {OccupancySensingClient as Motion} from '@matter/main/behaviors/occupancy-sensing';
import {PowerSourceClient as Power} from '@matter/main/behaviors/power-source';

// Read the existing Matter subscription. The T1 exposes its measurements on
// two child endpoints, but reachability and battery belong to their parent.
export function snapshot(hub, ids) {
  if (hub.lifecycle.connectionState !== 0) return {connected:false};
  const endpoints = new Map();
  hub.visit(ep => { endpoints.set(ep.number, ep); });
  const state = (id, type) => endpoints.get(id)?.maybeStateOf(type);
  function device(id, product) {
    const info = state(id, Info);
    if (info?.productName !== product || info.reachable !== true) return {online:false};
    const raw = state(id, Power)?.batPercentRemaining;
    return {online:true, battery:Number.isInteger(raw) && raw >= 0 && raw <= 200 ? Math.round(raw / 2) : null};
  }
  function climateSensor(id) {
    const climate = device(id, 'Aqara Temp/Humidity Sensor T1');
    if (!climate.online) return climate;
    for (const child of state(id, 'descriptor')?.partsList ?? []) {
      const t = state(child, Temperature)?.measuredValue;
      const h = state(child, Humidity)?.measuredValue;
      if (Number.isInteger(t) && t >= -27315 && t <= 32767) climate.temperature = t / 100;
      if (Number.isInteger(h) && h >= 0 && h <= 10000) climate.humidity = h / 100;
    }
    return climate;
  }
  const motion = device(ids.motion, 'Aqara Motion Sensor P1');
  if (motion.online) motion.occupied = state(ids.motion, Motion)?.occupancy?.occupied;
  // Only bridged parents have device information. Child endpoints supply
  // readings for their parent and must not appear as separate devices.
  const extra=[];
  const existing=new Set(Object.values(ids));
  for(const id of endpoints.keys()){
    if(!id||existing.has(id))continue;
    const info=state(id,Info);
    if(!info?.productName)continue;
    const name=String(info.productName).trim().slice(0,80);
    const key=createHash('sha256').update(String(info.uniqueId||id+':'+name)).digest('hex').slice(0,24);
    const kind=name==='Aqara Temp/Humidity Sensor T1'?'climate':
      name==='Aqara Motion Sensor P1'?'motion':/Switch|Button/i.test(name)?'switch':/Smoke/i.test(name)?'smoke':'unknown';
    const item=kind==='climate'?climateSensor(id):device(id,info.productName);
    if(kind==='motion'&&item.online)item.occupied=state(id,Motion)?.occupancy?.occupied;
    extra.push({key,name,kind,...item});
    if(extra.length===64)break
  }
  return {connected:true, ...(extra.length?{extra}:{}), climate:climateSensor(ids.climate), motion,
    ...(Number.isInteger(ids.climate2) && ids.climate2 !== ids.climate ? {climate2:climateSensor(ids.climate2)} : {}),
    smoke:device(ids.smoke, 'Aqara Smart Smoke Detector EU'),
    button:device(ids.button, 'Aqara Wireless Mini Switch T1')};
}

export function publishAqara(hub, ids, send = fetch) {
  let failed = false;
  async function update() {
    try {
      const response = await send('http://127.0.0.1:1880/familie/aqara', {
        method:'POST', headers:{'Content-Type':'application/json','X-Familie':'1'},
        body:JSON.stringify(snapshot(hub, ids)), redirect:'error', signal:AbortSignal.timeout(2500)
      });
      if (!response.ok) throw Error();
      failed = false;
    } catch {
      if (!failed) console.warn('Aqara update unavailable');
      failed = true;
    }
  }
  update();
  const timer = setInterval(update, 10000);
  return () => clearInterval(timer);
}
