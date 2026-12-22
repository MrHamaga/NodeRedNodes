import {existsSync, readFileSync} from 'node:fs';
import {isIPv4} from 'node:net';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';

export function controllerConfig() {
  const file = new URL('controller.local.json', import.meta.url);
  if (!existsSync(file)) throw Error('Copy controller.example.json to controller.local.json and configure it first');
  let config;
  try { config = JSON.parse(readFileSync(file, 'utf8')); }
  catch { throw Error('Could not read controller.local.json as JSON'); }
  return validate(config);
}

export function validate(config) {
  const {tv, wake, button} = config;
  if (!isIPv4(tv)) throw Error('Expected the TV IPv4 address');
  if (wake != null) {
    if (!isIPv4(wake.broadcast) || !isIPv4(wake.interface) ||
        typeof wake.mac !== 'string' || !/^([a-f\d]{2}:){5}[a-f\d]{2}$/i.test(wake.mac)) {
      throw Error('Invalid Wake-on-LAN settings');
    }
  }
  if (!Number.isInteger(button?.endpoint) || button.endpoint < 1 || button.endpoint > 65534 ||
      !['multiPressComplete', 'shortRelease', 'initialPress'].includes(button.event)) {
    throw Error('Select one Matter switch endpoint and supported press event');
  }
  return config;
}

// Keep pairing codes out of shell arguments, terminal output and application logs.
export async function readCode(label) {
  const input = createInterface({
    input: process.stdin, terminal: Boolean(process.stdin.isTTY),
    output: new Writable({write(chunk, encoding, done) { done(); }})
  });
  input.on('SIGINT', () => process.exit(130));
  try {
    process.stderr.write(label + ' (hidden): ');
    return (await input.question('')).replace(/[\s-]/g, '');
  } finally {
    input.close();
    process.stderr.write('\n');
  }
}
