'use strict';
// Run from the repository root. Read blobs directly, never the unstaged versions.
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const git = (...args) => execFileSync('git', args, {
  encoding:'utf8', stdio:['ignore','pipe','pipe'], maxBuffer:16*1024*1024, windowsHide:true
});
const optional = file => fs.existsSync(file) ? fs.readFileSync(file,'utf8') : '';
const dashboard = 'family-dashboard/';
const noReply = /^(?:[^@\s]+@users\.noreply\.github\.com|noreply@github\.com)$/i;

function localTerms() {
  // Never send the household list to CI or include it in diagnostics.
  const terms = optional(git('rev-parse','--git-path','privacy-terms').trim()).split(/\r?\n/);
  const local = optional(dashboard+'site.local.json');
  if (local) for (const person of JSON.parse(local).people) terms.push(person.name);
  const html = optional(dashboard+'dist/local/dashboard.html');
  const chefs = html.match(/chefs=\{([^}]{1,500})/);
  if (chefs) {
    const people = [...chefs[1].matchAll(/\w+:'([^']+)'/g)].slice(0,4);
    for (const person of people) terms.push(person[1]);
  }
  return [...new Set(terms.map(s=>s.trim().toLowerCase()).filter(Boolean))];
}

const privateFile = /(?:^|\/)(?:\.env(?:\..*)?|[^/]+\.local\.[^/]+|(?:camera|account|positions|cages|credentials|settings|controller|site|flows[^/]*|[^/]+_cred)\.json(?:\..*)?|settings\.js|privacy-terms|id_(?:rsa|ed25519)|[^/]+\.(?:pem|cer|key|p12|pfx|jks|keystore|jsonl|jpe?g|png|webp|mp4|mov|m3u8|wav|zip|bak)|dist\/.*|node_modules\/.*)$/i;
const rules = [
  ['private key', /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/],
  ['access token', /\b(?:gh[pousr]_[\w]{25,}|github_pat_[\w]{30,}|AKIA[A-Z0-9]{16}|AIza[\w-]{32,}|sk-[\w-]{25,}|xox[baprs]-[\w-]{12,}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,})\b/],
  ['embedded credential', /\b(?:password|passwd|secret|(?:api|access|private)[_-]?key|(?:access[_-]?|refresh[_-]?)?token)["']?\s*[:=]\s*["'][^"'$\r\n]{1,512}["']|\bBearer\s+[a-z0-9_.-]{12,}/i],
  ['credential URL', /(?:https?|rtsps?|mqtts?|ftp):\/\/[^\/\s"'<>]+@/i],
  ['plain credential', /(?:^|[\s?&])(?:password|passwd|secret|api[_-]?key|(?:access[_-]?|refresh[_-]?)?token)\s*=\s*[a-z0-9_+./-]{8,}/im],
  ['private network address', /\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/],
  ['hardware address', /\b(?!02:00:00:00:00:01\b)(?:[a-f0-9]{2}[:-]){5}[a-f0-9]{2}\b/i],
  ['personal path', /(?:[a-z]:[\\/]+Users[\\/]+|\/(?:home|Users)\/)[\w.-]+/i]
];

function reason(s, file, terms) {
  if (s.includes('\0') || s.includes('\uFFFD')) return 'binary or non-UTF-8 data';
  const words = s.toLowerCase();
  for (const term of terms) {
    const i = words.indexOf(term);
    if (i < 0) continue;
    const letter = c => /[\p{L}\p{N}]/u.test(c || '');
    for (let j=i; j>=0; j=words.indexOf(term,j+1)) {
      if (!letter(words[j-1]) && !letter(words[j+term.length])) return 'private household term';
    }
  }
  for (const m of s.matchAll(/[\w.+-]{1,128}@[\w.-]+\.[a-z]{2,}\b/ig)) {
    if (!noReply.test(m[0]) && !/@(?:example\.(?:org|net|com)|[\w.-]+\.(?:test|invalid))$/i.test(m[0])) return 'email address';
  }
  // Existing mock sockets in the two Birdcam tests. All other addresses still count.
  if (/^family-dashboard\/test\/birdcam(?:-controls)?\.cjs$/.test(file)) {
    s = s.replace(/remoteAddress:'(?:192\.168\.0\.2|10\.0\.0\.4)'/g,'');
  }
  if (file==='family-dashboard/test/recipes.cjs' || file==='family-dashboard/tv/button/test.mjs') {
    s = s.replace(/https?:\/\/[^/'"\s]+@(?:other\.test|example\.invalid)\b/g,'');
  }
  for (const [label, pattern] of rules) if (pattern.test(s)) return label;
}

let failed = false;
function report(where, label) {
  failed = true;
  console.error('Privacy check blocked '+where+' ('+label+').');
}
function identity(email) {
  if (!noReply.test(email)) report('Git identity','use a GitHub no-reply address');
}
const checked = new Set();
function scanTree(commit, terms) {
  const parent = commit && git('rev-list','--parents','-n','1',commit).trim().split(' ')[1];
  const paths = commit && !parent ? git('ls-tree','-r','-z','--name-only',commit) :
    git('diff','--no-renames','--name-only','--diff-filter=ACMT','-z',...(commit ? [parent,commit] : ['--cached']),'--');
  const files = [];
  for (const file of paths.split('\0').filter(Boolean)) {
    const nameIssue = reason(file,'',terms);
    const where = (commit ? commit.slice(0,9)+' ' : '') +
      (nameIssue ? '[redacted path]' : JSON.stringify(file));
    if (nameIssue || privateFile.test(file)) {
      report(where,nameIssue || 'private or generated file');
      continue;
    }
    if (/[\r\n]/.test(file)) throw Error();
    files.push({file,where});
  }
  if (!files.length) return;
  const blobs = execFileSync('git',['cat-file','--batch'],{
    input:files.map(({file})=>(commit || '')+':'+file+'\n').join(''),
    stdio:['pipe','pipe','pipe'], maxBuffer:16*1024*1024, windowsHide:true
  });
  let offset = 0;
  for (const {file,where} of files) {
    const header = blobs.indexOf(10,offset);
    const match = blobs.toString('ascii',offset,header).match(/^[0-9a-f]+ blob (\d+)$/);
    if (!match) throw Error();
    const end = header+1+Number(match[1]);
    if (blobs[end]!==10) throw Error();
    const issue = reason(blobs.toString('utf8',header+1,end),file,terms);
    offset = end+1;
    if (issue) report(where,issue);
  }
}
function scanRange(tip, exclude, terms) {
  if (!/^[a-f0-9]{40,64}$/.test(tip)) throw Error();
  const commits = git('rev-list',tip,...exclude,'--').trim().split('\n').filter(Boolean);
  for (const commit of commits) {
    if (checked.has(commit)) continue;
    checked.add(commit);
    const [author,committer,message] = git('show','-s','--format=%ae%x00%ce%x00%an%n%cn%n%B',commit).split('\0');
    identity(author);
    identity(committer);
    const issue = reason(message,'',terms);
    if (issue) report(commit.slice(0,9)+' metadata',issue);
    scanTree(commit,terms);
  }
}

function main([mode,a,b]) {
  const terms = mode==='range' && process.env.GITHUB_ACTIONS==='true' ? [] : localTerms();
  if (mode==='staged') {
    for (const key of ['GIT_AUTHOR_IDENT','GIT_COMMITTER_IDENT']) {
      const ident = git('var',key);
      identity(ident.match(/<([^<>]+)>/)?.[1] || '');
      const issue = reason(ident,'',terms);
      if (issue) report('Git identity',issue);
    }
    scanTree(null,terms);
  } else if (mode==='message') {
    const issue = reason(fs.readFileSync(a,'utf8'),'',terms);
    if (issue) report('commit message',issue);
  } else if (mode==='range' && /^[a-f0-9]{40,64}$/.test(a)) {
    scanRange(b,['^'+a],terms);
  } else if (mode==='push') {
    for (const line of fs.readFileSync(0,'utf8').split(/\r?\n/).filter(Boolean)) {
      const [,tip,,old] = line.split(' ');
      if (/^0+$/.test(tip)) continue;
      if (!/^[a-f0-9]{40,64}$/.test(old)) throw Error();
      const exclude = /^0+$/.test(old) ? ['--not','--remotes='+a] : ['^'+old];
      scanRange(tip,exclude,terms);
    }
  } else throw Error();
  if (failed) process.exitCode = 1;
  else console.log('Privacy check passed'+(checked.size ? ' for '+checked.size+' commits' : '')+'.');
}
try { main(process.argv.slice(2)); }
catch {
  console.error('Privacy check incomplete. Check Git history, local config and file sizes. No values printed.');
  process.exitCode = 1;
}
