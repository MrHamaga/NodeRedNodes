'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {isIPv4} = require('node:net');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n/g, '\n');

function substitutions(site) {
  const {people, rooms, calendarSources, weather, server, display, dataDir} = site;
  const [ip, port] = server.split(':');
  assert(server === ip + ':' + port && isIPv4(ip) && /^\d{1,5}$/.test(port) && +port > 0 && +port <= 65535);
  const prefix = ip.slice(0, ip.lastIndexOf('.') + 1);
  assert(isIPv4(display) && display.startsWith(prefix), 'Display must be on the server /24');
  assert(/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(dataDir) &&
    !dataDir.split('/').some(s => s === '..' || s === '.'), 'Use a dedicated absolute POSIX data directory');
  const label = s => {
    assert(typeof s === 'string' && /^[\p{L}\d ·-]{1,60}$/u.test(s) && s.trim(), 'Invalid label');
    return s;
  };
  assert(Number.isFinite(weather.latitude) && Math.abs(weather.latitude) <= 90);
  assert(Number.isFinite(weather.longitude) && Math.abs(weather.longitude) <= 180);
  const birdcamPort = site.birdcamHttpsPort ?? 8444;
  assert(Number.isInteger(birdcamPort) && birdcamPort >= 1 && birdcamPort <= 65535, 'Invalid Birdcam HTTPS port');
  const values = {
    BIRDURL: new URL('https://' + ip + ':' + birdcamPort + '/familie/birdcam/').href,
    HOST: server, DISPLAY: display, NETWORK: prefix.replaceAll('.', '\\.'), DATA: dataDir,
    BLUETITLE: label(site.blueTitle ?? 'Familie'),
    CITY: label(weather.label), LAT: weather.latitude, LON: weather.longitude,
    // Only the approximate location is needed by the display's daylight calculation.
    SUNLAT: weather.latitude.toFixed(1), SUNLON: weather.longitude.toFixed(1)
  };
  assert(people.length === 4 && new Set(people.map(p => p.id)).size === 4);
  people.forEach(({id, name, hint}, i) => {
    assert(/^[a-z][a-z0-9]{0,20}$/.test(id) && !['takeaway','ude','constructor'].includes(id)
      && !/^b[a-f0-9]{10,24}$/.test(id), 'Invalid profile key');
    values['KEY' + i] = id;
    values['NAME' + i] = label(name);
    values['HINT' + i] = label(hint);
  });
  assert(rooms.length === 7 && new Set(rooms).size === 7);
  rooms.forEach((s, i) => values['ROOM' + i] = label(s));
  assert(calendarSources.length === 5);
  calendarSources.forEach((s, i) => values['SOURCE' + (i + 1)] = label(s));
  const hueKeys=site.knownHue??[];
  assert(Array.isArray(hueKeys)&&hueKeys.every(s=>typeof s==='string'&&/^[a-f0-9]{24}$/.test(s)));
  values.KNOWNHUE=JSON.stringify(hueKeys);
  const tadoRooms=site.tadoRooms ?? [];
  assert(Array.isArray(tadoRooms) && new Set(tadoRooms.map(r=>r[0])).size===tadoRooms.length);
  values.TADOROOMS=JSON.stringify(tadoRooms.map(([suffix,room])=>{
    assert(typeof suffix==='string' && /^\d{4}$/.test(suffix));
    return [suffix,label(room)];
  }));
  const sensorRooms=site.sensorRooms ?? ['Spisestue','Køkken','Bryggers','Fuglerum'];
  const validRoom=s=>typeof s==='string'&&/^[\p{L}\d][\p{L}\d .()'-]{0,23}$/u.test(s)&&s.trim()===s;
  assert(Array.isArray(sensorRooms)&&sensorRooms.every(validRoom));
  assert(site.motionRoom==null||validRoom(site.motionRoom));
  values.MOTIONROOM=JSON.stringify(site.motionRoom??'');
  values.SENSORROOMS=JSON.stringify([...new Set([...tadoRooms.map(pair=>pair[1]),...sensorRooms])]);
  return values;
}

function build(site = JSON.parse(read('site.example.json'))) {
  const values = substitutions(site);
  const render = text => text.replace(/__([A-Z0-9]+)__/g, (_, key) => {
    assert(Object.hasOwn(values, key), 'Unknown placeholder ' + key);
    return values[key];
  });
  const html = render(read('web/dashboard.html').replace(/@@([a-z]+\.(?:js|css|svg))@@/g,
    (_, file) => '\n' + read('web/' + file)));
  assert(!html.includes('@@'));
  const nodes = JSON.parse(read('flow.json'));
  for (const n of nodes) {
    if (n.type === 'template') n.template = html;
    if (n.headers?.['Content-Security-Policy']) {
      n.headers['Content-Security-Policy'] = render(n.headers['Content-Security-Policy']);
    }
    if (n.type === 'function') {
      n.func = render(read('functions/' + n.source)
        .replace('// @journal', () => read('functions/journal.js'))
        .replace('// @weekly', () => read('functions/weekly.js'))
        .replace('// @nutrition', () => read('web/nutrition.js'))
        .replace('// @taste', () => read('web/taste.js'))
        .replace('// @planner', () => read('functions/planner.js'))
        .replace('// @market', () => read('functions/market.js'))
        .replace('// @basket', () => read('functions/basket.js'))
        .replace('// @shopping', () => read('functions/shopping.js'))
        .replace('// @schedule', () => read('functions/schedule.js'))
        .replace('// @recipes', () => read('functions/recipes.js'))
        .replace('/* @starters */', () => JSON.stringify(JSON.parse(read('recipes.json')))));
      delete n.source;
    }
    if (n.type === 'exec' && n.source === 'import-recipe.js') {
      const script=read('functions/import-recipe.js');
      assert(!script.includes("'") && n.addpay === true && !n.append);
      n.command = "node -e '" + script + "' family-import";
      delete n.source;
    } else if (n.type === 'exec' && n.source === 'market-feed.cjs') {
      const script=read('functions/market-feed.cjs');
      assert(!script.includes("'") && !n.addpay && !n.append);
      n.command = "node -e '" + script + "' family-market " + values.DATA + "/familie-priser-v1.json";
      delete n.source;
    } else if (n.type === 'exec' && n.source === 'hue.cjs') {
      const script=read('functions/hue.cjs').replace('// @deviceTimers',()=>read('functions/device-timers.cjs'));
      assert(!script.includes("'") && n.addpay === true && !n.append);
      n.command = "node -e '" + script + "' family-hue " + values.DATA;
      delete n.source;
    } else if (n.type === 'exec') {
      const script = render(read('functions/list-photos.js'));
      assert(!script.includes("'") && !n.addpay && !n.append);
      n.command = "node -e '" + script + "'";
    }
    for (const key of ['filename', 'url', 'name']) if (n[key]) n[key] = render(n[key]);
  }
  const sonos = {};
  for (const name of ['handler','cover','get','set','restore','save']) {
    sonos[name] = render(read('sonos/' + name + '.js'));
  }
  return {nodes, html, sonos};
}

if (require.main === module) {
  const local = process.argv[2] === '--local';
  assert(process.argv.length === (local ? 3 : 2), 'Usage: node build.cjs [--local]');
  const {nodes, html, sonos} = build(local ? JSON.parse(read('site.local.json')) : undefined);
  const dir = path.join(__dirname, 'dist', local ? 'local' : 'example');
  fs.mkdirSync(dir, {recursive:true});
  fs.writeFileSync(path.join(dir, 'dashboard.html'), html);
  fs.writeFileSync(path.join(dir, 'flows.json'), JSON.stringify(nodes, null, 2) + '\n');
  fs.writeFileSync(path.join(dir, 'sonos-functions.json'), JSON.stringify(sonos, null, 2) + '\n');
  console.log('Built', nodes.length, 'nodes in', dir);
}
module.exports = {build};
