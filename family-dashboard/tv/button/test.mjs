import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {readFileSync} from 'node:fs';
import {RemoteKeyCode} from '@kud/androidtv-remote';
import {dashboardUrl} from '../config.mjs';
import {validate} from './config.mjs';
import {createTrigger, bindSwitch} from './trigger.mjs';
import {queueButton} from './wheel.mjs';
import {snapshot} from './aqara.mjs';
import {appId, link, networkWake, onConnected} from './wake.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const example = JSON.parse(read('./controller.example.json'));

test('Aqara uses the T1 children, respects availability and reports battery in percent', () => {
  const ids={climate:2,smoke:5,motion:6,button:7};
  const device=productName=>({bridgedDeviceBasicInformation:{productName,reachable:true},powerSource:{batPercentRemaining:174}});
  const states={
    2:{...device('Aqara Temp/Humidity Sensor T1'),descriptor:{partsList:[3,4]}},
    3:{temperatureMeasurement:{measuredValue:2134}},
    4:{relativeHumidityMeasurement:{measuredValue:4820}},
    5:device('Aqara Smart Smoke Detector EU'),
    6:{...device('Aqara Motion Sensor P1'),occupancySensing:{occupancy:{occupied:false}}},
    7:device('Different product'),8:{temperatureMeasurement:{measuredValue:999}}
  };
  const hub={lifecycle:{connectionState:0},visit(fn){
    for(const [id,values] of Object.entries(states))fn({number:+id,maybeStateOf:type=>values[type.id||type]});
  }};
  assert.equal(snapshot(hub,ids).climate2,undefined);
  Object.assign(states,{
    8:{...device('Aqara Temp/Humidity Sensor T1'),descriptor:{partsList:[10,9]}},
    9:{temperatureMeasurement:{measuredValue:2504}},
    10:{relativeHumidityMeasurement:{measuredValue:5355}}
  });
  ids.climate2=8;
  const data=snapshot(hub,ids);
  assert.deepEqual(data.climate2,{online:true,battery:87,temperature:25.04,humidity:53.55});
  states[8].bridgedDeviceBasicInformation.reachable=false;
  assert.deepEqual(snapshot(hub,ids).climate2,{online:false});
  assert.deepEqual(data.climate,{online:true,battery:87,temperature:21.34,humidity:48.2});
  assert.equal(data.motion.occupied,false);
  assert.deepEqual(data.button,{online:false});
  states[2].bridgedDeviceBasicInformation.reachable=false;
  assert.deepEqual(snapshot(hub,ids).climate,{online:false});
  hub.lifecycle.connectionState=1;
  assert.deepEqual(snapshot(hub,ids),{connected:false});
});

test('example builds only use the configured dashboard and launcher', () => {
  const {origin} = JSON.parse(read('../app.example.json'));
  assert.equal(dashboardUrl(origin), 'https://dashboard.example.invalid/familie');
  for (const bad of ['http://example.invalid', origin+'?target=x', origin+'/other',
                     'https://user:pass@example.invalid', origin+'#fragment']) {
    assert.throws(() => dashboardUrl(bad));
  }
  const manifest = read('../app/AndroidManifest.xml');
  const url = new URL(link);
  assert.ok(manifest.includes('package="'+appId+'"'));
  assert.ok(manifest.includes('android:scheme="'+url.protocol.slice(0,-1)+'"'));
  assert.ok(manifest.includes('android:host="'+url.host+'"'));
  assert.ok(manifest.includes('android:path="'+url.pathname+'"'));
});

test('reject invalid addresses and switch settings', () => {
  assert.equal(validate(example), example);
  validate({...example, wake:null});
  for (const bad of [{tv:'invalid'}, {wake:{...example.wake, mac:'broken'}},
                     {button:{endpoint:0,event:'initialPress'}}, {button:{endpoint:2,event:'toggle'}}]) {
    assert.throws(() => validate({...example, ...bad}));
  }
});

test('ignore stale, disconnected, unsupported, overlapping and repeated presses', async () => {
  let now = 0, connected = false, calls = 0, release, emit;
  const trigger = createTrigger(() => new Promise(resolve => {calls++; release = resolve;}), () => now);
  const event = {on: cb => {emit = count => cb({totalNumberOfPressesCounted:count});}};
  bindSwitch({multiPressComplete:event}, 'multiPressComplete', trigger, () => connected);
  assert.throws(() => bindSwitch({}, 'shortRelease', trigger, () => true));
  now = 5000;
  emit(1);
  connected = true;
  trigger.reconnect();
  emit(1);
  now += 3100;
  emit(3);
  assert.equal(calls, 0);
  emit(1);
  now += 8000;
  emit(1);
  assert.equal(calls, 1);
  release();
  await Promise.resolve();
  emit(1);
  release();
  await Promise.resolve();
  emit(1);
  assert.equal(calls, 2);
});

test('double press queues the wheel and a hold queues Birdcam before launch', async () => {
  let now=0;
  const actions=[];
  const trigger=createTrigger(async count=>{
    await queueButton(count,async (url,options)=>{
      assert.equal(url,'http://127.0.0.1:1880/familie/puls');
      actions.push(options.headers['X-Familie-Button']);
      return new Response('queued');
    });
    actions.push('show');
  },()=>now);
  for(const count of [1,2,3,'long']){now+=7000;await trigger.press(count)}
  assert.deepEqual(actions,['show','wheel','show','birdcam','show']);
  await assert.rejects(queueButton('long',()=>new Response('ok')));
});

test('a long press launches once even if the switch also reports a completed tap', async () => {
  const callbacks={}, gestures=[];
  const events=Object.fromEntries(['initialPress','multiPressComplete','longPress'].map(name=>
    [name,{on:cb=>{callbacks[name]=cb}}]));
  let now=0;
  bindSwitch(events,'multiPressComplete',createTrigger(p=>gestures.push(p),()=>now),()=>true);
  now+=4000;
  callbacks.initialPress();
  callbacks.longPress();
  await Promise.resolve();
  now+=9000;
  callbacks.longPress();
  callbacks.multiPressComplete({totalNumberOfPressesCounted:1});
  callbacks.initialPress();
  callbacks.multiPressComplete({totalNumberOfPressesCounted:2});
  assert.deepEqual(gestures,['long',2]);
});

test('release busy state after a failed launch', async () => {
  let now = 0, calls = 0;
  const trigger = createTrigger(async () => { if (!calls++) throw Error('offline'); }, () => now);
  now = 4000;
  await assert.rejects(trigger.press(1));
  now += 7000;
  await trigger.press(1);
  assert.equal(calls, 2);
});

test('only one targeted magic packet, optional on networks without wake', () => {
  const {wake} = example;
  let sent = 0;
  const udp = new EventEmitter();
  udp.bind = (port, addr, cb) => {assert.equal(addr,wake.interface); cb();};
  udp.setBroadcast = value => assert.equal(value,true);
  udp.send = (packet, port, dest, cb) => {
    sent++;
    assert.equal(packet.toString('hex'), 'ff'.repeat(6)+'020000000001'.repeat(16));
    assert.equal(port,9);
    assert.equal(dest,wake.broadcast);
    cb();
  };
  udp.close = () => {};
  const send = networkWake(wake, () => udp);
  send();
  send();
  networkWake(null, () => udp)();
  assert.equal(sent,1);
});

for (const [name, states, expected] of [
  ['already awake', [[60,true]], ['open']],
  ['standby', [[50,false],[500,true],[800,true]], ['packet','wake','open']],
  ['no wake confirmation', [[55,false],[120,false]], ['packet','wake','open']],
  ['missing power report', [], ['packet','wake','open']],
  ['late report', [[1500,true]], ['packet','wake','open']]
]) test('launch once when ' + name, () => {
  const remote = new EventEmitter(), sent = [], queue = [];
  let now = 0, confirmed;
  const later = (fn, ms) => queue.push({at:now+ms,fn});
  remote.sendKey = key => { assert.equal(key,224); sent.push('wake'); };
  remote.sendAppLink = url => {
    assert.equal(url,link);
    sent.push('open');
    remote.emit('current_app',appId);
  };
  onConnected(remote, RemoteKeyCode.KEYCODE_WAKEUP, () => sent.push('packet'),
              ok => {confirmed = ok;}, later);
  for (const [ms,state] of states) later(() => remote.emit('powered',state),ms);
  while (queue.length) {
    queue.sort((a,b) => a.at-b.at);
    const event = queue.shift();
    now = event.at;
    event.fn();
  }
  assert.deepEqual(sent,expected);
  assert.equal(confirmed,states.at(-1)?.[1] === true);
});

test('new bridged parents are separate devices, never sensor children or raw identifiers',()=>{
 const values={
  11:{bridgedDeviceBasicInformation:{uniqueId:'not-for-ui',reachable:true,productName:'Aqara Temp/Humidity Sensor T1'},descriptor:{partsList:[12,13]}},
  12:{temperatureMeasurement:{measuredValue:2201}},13:{relativeHumidityMeasurement:{measuredValue:5678}},
  14:{bridgedDeviceBasicInformation:{productName:'Other device',reachable:false}}
 };
 const hub={lifecycle:{connectionState:0},visit(fn){
  for(const [id,v] of Object.entries(values))fn({number:+id,maybeStateOf:t=>v[t.id||t]})
 }};
 const result=snapshot(hub,{climate:2,motion:6,button:7,smoke:5}).extra;
 assert.equal(result.length,2);
 assert.equal(result[0].temperature,22.01);
 assert.equal(result[0].humidity,56.78);
 assert.equal(result[1].kind,'unknown');
 assert.equal(result[1].online,false);
 assert(!JSON.stringify(result).includes('not-for-ui'))
});
