import {execFileSync} from 'node:child_process';
import {X509Certificate} from 'node:crypto';
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tvAssets} from './watch-config.mjs';
import {dashboardUrl} from './config.mjs';

const local = process.argv[2] === '--local';
if (process.argv.length !== (local ? 3 : 2)) throw Error('Usage: node build.mjs [--local]');
const here = fileURLToPath(new URL('.', import.meta.url));
const app = join(here, 'app');
const config = JSON.parse(readFileSync(join(here, local ? 'app.local.json' : 'app.example.json')));
const page = dashboardUrl(config.origin);
const sdk = process.env.ANDROID_HOME;
if (!sdk) throw Error('Set ANDROID_HOME to the Android SDK directory');
const android = join(sdk, 'platforms', 'android-34', 'android.jar');
const tools = process.env.ANDROID_BUILD_TOOLS || join(sdk, 'build-tools', '34.0.0');
const tool = name => join(tools, name + (process.platform === 'win32' ? '.exe' : ''));
const out = resolve(here, '../dist/tv', local ? 'local' : 'example');
mkdirSync(out, {recursive:true});

// Never reuse compiled resources or signing material across builds.
const tmp = mkdtempSync(join(out, 'tmp-'));
const run = (exe, ...args) => execFileSync(exe, args, {cwd:tmp, stdio:'inherit'});
try {
  for (const dir of ['res/xml','res/drawable-nodpi','assets','classes','dex']) {
    mkdirSync(join(tmp, dir), {recursive:true});
  }
  writeFileSync(join(tmp, 'assets/dashboard.txt'), page);
  copyFileSync(join(app, 'assets/remote.js'), join(tmp, 'assets/remote.js'));
  const catalog=JSON.parse(readFileSync(join(app,'assets/football.json'),'utf8'));
  const {guide,device}=tvAssets(catalog,local ? config.watch : undefined);
  for(const [name,value] of [['football',guide],['device',device]])
    writeFileSync(join(tmp,'assets',name+'.json'),JSON.stringify(value));
  copyFileSync(join(app,'assets/watch.js'), join(tmp,'assets/watch.js'));
  if (local && config.dinnerPrompts) {
    mkdirSync(join(tmp,'assets/dinner'));
    const files=['names.json','all.wav'];
    for(let d=0;d<7;d++) files.push('day'+d+'.wav');
    for(let i=0;i<4;i++){
      files.push('ask'+i+'.wav','group'+i+'.wav');
      for(let d=0;d<7;d++) files.push('ask'+i+'-'+d+'.wav');
    }
    const index=resolve(here,config.dinnerPrompts,'activities.json');
    if(existsSync(index)){
      files.push('activities.json');
      for(const key of Object.keys(JSON.parse(readFileSync(index,'utf8')))){
        if(!/^appointment[0-3]-[0-6]$/.test(key)) throw Error('Invalid activity clip');
        files.push(key+'.wav');
      }
    }
    for (const file of files) {
      copyFileSync(resolve(here,config.dinnerPrompts,file), join(tmp,'assets/dinner',file));
    }
  }
  let source = 'system';
  if (config.caFile) {
    if (!local) throw Error('A custom CA is only supported for local builds');
    const ca = new X509Certificate(readFileSync(resolve(here, config.caFile)));
    if (!ca.ca) throw Error('Expected a CA certificate');
    mkdirSync(join(tmp,'res/raw'));
    writeFileSync(join(tmp,'res/raw/dashboard_ca.cer'), ca.raw);
    source = '@raw/dashboard_ca';
  }
  writeFileSync(join(tmp,'res/xml/network.xml'), `<network-security-config>
    <base-config cleartextTrafficPermitted="false">
      <trust-anchors><certificates src="${source}"/></trust-anchors>
    </base-config>
    <domain-config cleartextTrafficPermitted="false">
      <domain>www.allente.dk</domain>
      <domain>campo.dk</domain>
      <domain>www.tvbolden.dk</domain>
      <domain>site.api.espn.com</domain>
      <trust-anchors><certificates src="system"/></trust-anchors>
    </domain-config>
  </network-security-config>`);
  run('java', '-Djava.awt.headless=true', join(app,'Artwork.java'), 'res/drawable-nodpi');
  run(tool('aapt2'), 'compile', '--dir', 'res', '-o', 'resources.zip');
  run(tool('aapt2'), 'link', '-I', android, '--manifest', join(app,'AndroidManifest.xml'),
      '-o', 'base.apk', 'resources.zip');
  // Keep WAVs seekable and use Android paths even on Windows.
  run('jar', 'u0f', 'base.apk', 'assets');
  run('javac', '--release', '11', '-encoding', 'UTF-8', '-cp', android,
      '-d', 'classes', join(app,'Dashboard.java'), join(app,'MicrophoneTest.java'),
      join(app,'DictationTest.java'), join(app,'DanishAnswers.java'), join(app,'DinnerRound.java'), join(app,'WeeklyRound.java'),
      join(app,'DinnerActivity.java'), join(app,'TvClock.java'),
      ...['Watch','MatchPlan','GuideResponse','Programmes','MatchListings','MatchAlerts','MatchCard','Pitch',
          'Lineups','LineupStore','LineupDialog'].map(name=>join(app,name+'.java')));
  run('jar', 'cf', 'classes.jar', '-C', 'classes', '.');
  run('java', '-cp', join(tools,'lib/d8.jar'), 'com.android.tools.r8.D8',
      '--min-api', '28', '--lib', android, '--output', 'dex', 'classes.jar');
  run('jar', 'uf', 'base.apk', '-C', 'dex', 'classes.dex');
  const apk = join(out,'Familie-unsigned.apk');
  run(tool('zipalign'), '-f', '4', 'base.apk', apk);
  console.log('Built', apk);
} finally {
  rmSync(tmp, {recursive:true, force:true});
}
