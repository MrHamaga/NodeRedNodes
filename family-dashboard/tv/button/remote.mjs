import {createAndroidRemote, RemoteKeyCode} from '@kud/androidtv-remote';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {controllerConfig, readCode} from './config.mjs';
import {networkWake, onConnected} from './wake.mjs';

const action = process.argv[2];
if (!['pair','check','show'].includes(action)) throw Error('Usage: node remote.mjs pair|check|show');
const {tv, wake} = controllerConfig();
const dir = join(homedir(), '.family-dashboard-tv');
const file = join(dir, 'remote.json');
const options = {service_name:'Family Dashboard'};
process.umask(0o077);

function fail() {
  console.error('TV remote unavailable. Check connectivity and pairing.');
  process.exit(1);
}

async function pair() {
  if (existsSync(file)) throw Error('Already paired. Use check to test the remote.');
  mkdirSync(dir, {recursive:true, mode:0o700});
  const remote = createAndroidRemote(tv, options);
  let submitted = false;
  setTimeout(fail, 150000);
  remote.on('error', fail);
  remote.on('unpaired', fail);
  remote.once('secret', async () => {
    const code = await readCode('TV remote code');
    if (!/^[0-9a-f]{6}$/i.test(code)) fail();
    submitted = remote.sendCode(code.toUpperCase());
    if (!submitted) fail();
  });
  remote.once('ready', () => {
    if (!submitted) fail();
    writeFileSync(file, JSON.stringify(remote.getCertificate()), {mode:0o600, flag:'wx'});
    console.log('TV paired');
    process.exit(0);
  });
  if (!await remote.start()) fail();
}

function connect(cert, wakeNetwork) {
  const remote = createAndroidRemote(tv, {...options, cert});
  let closed = false, ready = false;
  function retry() {
    if (closed) return;
    closed = true;
    clearTimeout(wait);
    remote.stop();
    if (action !== 'show' || ready) fail();
    wakeNetwork();
    setTimeout(() => connect(cert, wakeNetwork), 900);
  }
  const wait = setTimeout(retry, 3200);
  remote.on('error', retry);
  remote.on('unpaired', retry);
  remote.once('ready', () => {
    if (closed) return;
    clearTimeout(wait);
    ready = true;
    if (action === 'check') {
      console.log('TV remote connected');
      process.exit(0);
    }
    onConnected(remote, RemoteKeyCode.KEYCODE_WAKEUP, wakeNetwork, confirmed => {
      console.log(confirmed ? 'Dashboard foreground confirmed' : 'Launch requested, foreground unconfirmed');
      process.exit(0);
    });
  });
  remote.start().then(ok => { if (!ok) retry(); }, retry);
}

if (action === 'pair') {
  await pair();
} else {
  if (!existsSync(file)) throw Error('Pair the TV remote first');
  const cert = JSON.parse(readFileSync(file, 'utf8'));
  if (!cert.key || !cert.cert) throw Error('Invalid TV remote pairing');
  setTimeout(fail, action === 'show' ? 20500 : 8000);
  connect(cert, networkWake(wake));
}
