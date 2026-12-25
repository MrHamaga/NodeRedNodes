'use strict';
// A fresh local repo exercises real hooks and a local-only push. No network or family data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname,'..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(),'privacy-test-'));
const cwd = path.join(temp,'checkout');
fs.mkdirSync(cwd);
const env = {...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:path.join(temp,'empty')};
for (const key of Object.keys(env)) {
  if (/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|AUTHOR_.*|COMMITTER_.*|COMMON_DIR|PREFIX|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES)$/.test(key)) delete env[key];
}
function run(cmd,args,reject=false) {
  const result = spawnSync(cmd,args,{cwd,env,encoding:'utf8',windowsHide:true});
  const output = result.stdout+result.stderr;
  if (!reject) assert.equal(result.status,0,output);
  else {
    assert.ok(result.status>0 && output.includes('Privacy check blocked'), 'Expected privacy rejection');
    assert.ok(!output.includes('HiddenExample') && !output.includes('SensitiveFixture'), 'Leaked test value');
  }
  return output.trim();
}
const git = (...args) => run('git',args);
const write = (file,data) => fs.writeFileSync(path.join(cwd,file),data);
const check = (...args) => run(process.execPath,['scripts/privacy.cjs',...args],true);
const email = 'SensitiveFixture'+'@'+'mail.invalid-domain.org';
try {
  git('init','-q','-b','master');
  git('config','user.name','Example');
  git('config','user.email','123+demo@users.noreply.github.com');
  fs.mkdirSync(path.join(cwd,'scripts'));
  fs.copyFileSync(path.join(root,'scripts/privacy.cjs'),path.join(cwd,'scripts/privacy.cjs'));
  fs.cpSync(path.join(root,'.githooks'),path.join(cwd,'.githooks'),{recursive:true});
  git('config','core.hooksPath','.githooks');
  write('.git/privacy-terms','HiddenExample\n');
  write('demo.txt','192.0.2.1\n');
  git('add','demo.txt');
  git('commit','-qm','Initial example');
  const base = git('rev-parse','HEAD');
  const remote = path.join(temp,'remote.git');
  git('init','--bare','-q',remote);
  git('remote','add','origin',remote);
  git('push','-q','origin','master');
  const samples = [
    email, 'HiddenExample', ['192','168','1','23'].join('.'), ['ac','de','48','00','11','22'].join(':'),
    'password'+'="SensitiveFixture"', 'api_key'+'=SensitiveFixture', 'ghp_'+'a'.repeat(36),
    '-----BEGIN '+'PRIVATE KEY-----','rtsp:'+'//admin:SensitiveFixture@camera/',Buffer.from([0,1,2])
  ];
  for (const sample of samples) {
    write('demo.txt',sample);
    git('add','demo.txt');
    write('demo.txt','clean working copy');
    check('staged');
  }
  run('git',['commit','-qm','Should fail'],true);
  write('demo.txt','public example');
  git('add','demo.txt');
  write('demo.txt',email);
  run('git',['commit','-qm','HiddenExample'],true);
  git('config','user.email',email);
  check('staged');
  git('config','user.email','123+demo@users.noreply.github.com');
  git('commit','-qm','Only staged content matters');
  write('camera.json','{}');
  git('add','-f','camera.json');
  check('staged');
  git('restore','--staged','camera.json');
  git('add','demo.txt');
  git('commit','--no-verify','-qm','Simulate a bypassed hook');
  write('demo.txt','all clean again');
  git('add','demo.txt');
  git('commit','-qm','Remove fixture');
  const tip = git('rev-parse','HEAD');
  env.GITHUB_ACTIONS='true';
  check('range',base,tip);
  run('git',['push','-q','origin','master'],true);
  assert.equal(git('--git-dir='+remote,'rev-parse','refs/heads/master'),base);
  console.log('PASS staged blobs, private terms, credentials, paths, metadata, redaction, commit history and push rejection');
} finally {
  if (path.dirname(temp)===path.resolve(os.tmpdir()) && path.basename(temp).startsWith('privacy-test-')) {
    fs.rmSync(temp,{recursive:true,force:true});
  }
}
