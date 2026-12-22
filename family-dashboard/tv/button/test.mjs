import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {readFileSync} from 'node:fs';
import {RemoteKeyCode} from '@kud/androidtv-remote';
import {dashboardUrl} from '../config.mjs';
import {validate} from './config.mjs';
import {createTrigger, bindSwitch} from './trigger.mjs';
import {queueWheel} from './wheel.mjs';
import {appId, link, networkWake, onConnected} from './wake.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const example = JSON.parse(read('./controller.example.json'));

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

test('only a double press requests the wheel before launch', async () => {
  let now=0;
  const actions=[];
  const trigger=createTrigger(async count=>{
    if(count===2)await queueWheel(async (url,options)=>{
      assert.equal(url,'http://127.0.0.1:1880/familie/puls');
      actions.push(options.headers['X-Familie-Button']);
      return new Response('queued');
    });
    actions.push('show');
  },()=>now);
  for(const count of [1,2,3]){now+=7000;await trigger.press(count)}
  assert.deepEqual(actions,['show','wheel','show']);
  await assert.rejects(queueWheel(()=>new Response('ok')));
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
