import './storage.mjs';
import {ServerNode, Logger, LogLevel} from '@matter/main';
import {SwitchClient} from '@matter/main/behaviors/switch';
import {BridgedDeviceBasicInformationClient as Info} from '@matter/main/behaviors/bridged-device-basic-information';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {controllerConfig, readCode} from './config.mjs';
import {createTrigger, bindSwitch} from './trigger.mjs';
import {queueWheel} from './wheel.mjs';
import {publishAqara} from './aqara.mjs';

const action = process.argv[2];
if (!['pair','list','listen'].includes(action)) throw Error('Usage: node matter.mjs pair|list|listen');
Logger.defaultLogLevel = LogLevel.FATAL;
const controller = await ServerNode.create(ServerNode.RootEndpointWithoutGroupcast, {id:'family-dashboard'});

async function pair() {
  if (controller.peers.get('bridge')) throw Error('Already paired. Use list to inspect switches.');
  const pairingCode = await readCode('Matter pairing code');
  if (!/^\d{11}(?:\d{10})?$/.test(pairingCode)) throw Error('Expected 11 or 21 digits');
  try {
    await controller.peers.commission({id:'bridge', pairingCode});
  } catch {
    throw Error('Matter pairing failed. Check the pairing window and network.');
  }
}

async function launch(count) {
  if (count === 2) await queueWheel();
  // A separate process bounds the lifetime of reconnects and TV sockets.
  const cli = fileURLToPath(new URL('remote.mjs', import.meta.url));
  const {stdout} = await promisify(execFile)(process.execPath, [cli,'show'], {timeout:25000});
  console.log(stdout.trim());
}

async function listen(hub, switches) {
  const {button, aqara} = controllerConfig();
  const ep = switches.find(item => item.number === button.endpoint);
  if (!ep) throw Error('Selected switch unavailable. Check the endpoint list.');
  const info = ep.maybeStateOf(Info);
  if ((button.productName && info?.productName !== button.productName) ||
      (button.uniqueId && info?.uniqueId !== button.uniqueId)) {
    throw Error('The selected device changed');
  }
  const trigger = createTrigger(launch);
  hub.lifecycle.connectionStateChanged.on(() => trigger.reconnect());
  // Matter.js NodeConnectionState.Connected is 0.
  bindSwitch(ep.eventsOf(SwitchClient), button.event, trigger, () => hub.lifecycle.connectionState === 0);
  console.log('Listening for', button.event, 'on endpoint', ep.number);
  const stop = aqara && publishAqara(hub, {...aqara, button:button.endpoint});
  await new Promise(resolve => {
    process.once('SIGINT', resolve);
    process.once('SIGTERM', resolve);
  });
  stop?.();
}

try {
  if (action === 'pair') await pair();
  const hub = controller.peers.get('bridge');
  if (!hub) throw Error('Use pair to commission a Matter bridge or switch first');
  await hub.start();
  const switches = [];
  hub.visit(ep => {
    if (ep.maybeStateOf(SwitchClient)) switches.push(ep);
  });
  if (action === 'listen') {
    await listen(hub, switches);
  } else {
    for (const ep of switches) {
      const info = ep.maybeStateOf(Info);
      console.log({
        endpoint: ep.number, productName: info?.productName, uniqueId: info?.uniqueId,
        features: ep.maybeStateOf(SwitchClient).featureMap
      });
    }
    if (!switches.length) console.log('No switches exposed by this device.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await controller.close();
}
