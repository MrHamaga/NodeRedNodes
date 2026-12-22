import {createSocket} from 'node:dgram';

export const link = 'family-dashboard://dashboard/home';
export const appId = 'org.noderednodes.familydashboard';

export function magicPacket(mac) {
  const address = Buffer.from(mac.replaceAll(':', ''), 'hex');
  return Buffer.concat([Buffer.alloc(6, 255), ...Array(16).fill(address)]);
}

export function networkWake(wake, socket = () => createSocket('udp4')) {
  let sent = false;
  return () => {
    if (!wake || sent) return;
    sent = true;
    const udp = socket();
    udp.once('error', () => {
      console.warn('Wake packet unavailable');
      udp.close();
    });
    udp.bind(0, wake.interface, () => {
      udp.setBroadcast(true);
      udp.send(magicPacket(wake.mac), 9, wake.broadcast, err => {
        if (err) console.warn('Wake packet failed');
        udp.close();
      });
    });
  };
}

// A power toggle could turn off a TV that woke between two messages.
// Use only the wake key and send the app link once per button press.
export function onConnected(remote, wakeKey, wakeNetwork, finish, later = setTimeout) {
  let powered, waking = false, sent = false, foreground = false;
  remote.on('current_app', app => { foreground = app === appId; });
  function show() {
    if (sent) return;
    sent = true;
    remote.sendAppLink(link);
    later(() => finish(foreground && powered === true), 3500);
  }
  function wake() {
    if (waking || sent || powered === true) return;
    waking = true;
    wakeNetwork();
    remote.sendKey(wakeKey);
    // Some remotes do not report the power change.
    later(show, 3400);
  }
  remote.on('powered', on => {
    powered = on;
    if (on) later(show, waking ? 1200 : 500);
    else wake();
  });
  later(wake, 950);
}
