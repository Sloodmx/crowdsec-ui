'use strict';
// Journal d'audit des actions (fichier JSON lines + stdout), secrets masqués, écritures sérialisées.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { AUDIT_FILE } = require('./config');
const { redact } = require('./util');

const SENSITIVE = /^(?:password|pass|passwd|machine_?password|token|access_token|refresh_token|secret|client_secret|key|api_?key|apikey|bouncer_?key|authorization|cookie|set-cookie)$/i;
function scrub(v, depth = 0) {
  if (depth > 6) return '…';
  if (typeof v === 'string') return redact(v);
  if (Array.isArray(v)) return v.map(x => scrub(x, depth + 1));
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = SENSITIVE.test(k) ? '***' : scrub(val, depth + 1);
    return out;
  }
  return v;
}

let chain = Promise.resolve();
let dirReady = null, fileReady = null;
function prepare() {
  if (!AUDIT_FILE) return null;
  if (!dirReady) dirReady = fsp.mkdir(path.dirname(AUDIT_FILE), { recursive: true }).catch(() => {});
  if (!fileReady) fileReady = fsp.open(AUDIT_FILE, 'a', 0o600).then(fh => fh.close()).then(() => fsp.chmod(AUDIT_FILE, 0o600)).catch(() => {});
  return Promise.all([dirReady, fileReady]);
}

function audit(action, details = {}) {
  const line = JSON.stringify(scrub({ t: new Date().toISOString(), a: action, ...details }));
  console.log('AUDIT ' + line);
  if (!AUDIT_FILE) return;
  chain = chain.then(async () => {
    await prepare();
    await fsp.appendFile(AUDIT_FILE, line + '\n', { mode: 0o600 });
  }).catch(e => console.error('audit:', redact(e.message)));
}
const flush = () => chain;

module.exports = { audit, flush };
