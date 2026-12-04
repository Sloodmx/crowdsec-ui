'use strict';
// Accès au socket Docker pour exécuter cscli dans le conteneur CrowdSec (aucun shell : arguments en tableau).
const http = require('http');
const fs = require('fs');
const C = require('./config');
const { redact } = require('./util');

const health = { ok: null, at: 0, err: '' };

function dk(method, p, body, timeout = 60000) {
  return new Promise((ok, ko) => {
    const d = body ? JSON.stringify(body) : null;
    const r = http.request({
      socketPath: C.DOCKER_SOCKET, path: p, method,
      headers: { 'Content-Type': 'application/json', ...(d ? { 'Content-Length': Buffer.byteLength(d) } : {}) },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('error', ko);
      res.on('end', () => ok({ code: res.statusCode, body: Buffer.concat(chunks) }));
    });
    r.setTimeout(timeout, () => r.destroy(new Error('Docker timeout')));
    r.on('error', ko);
    if (d) r.write(d);
    r.end();
  });
}

async function cscli(args) {
  try {
    const c = await dk('POST', `/containers/${encodeURIComponent(C.CROWDSEC_CONTAINER)}/exec`, { AttachStdout: true, AttachStderr: true, Tty: true, Cmd: ['cscli', ...args] });
    if (c.code !== 201) throw new Error('Docker exec: ' + c.body.toString().slice(0, 300));
    const id = JSON.parse(c.body).Id;
    const s = await dk('POST', `/exec/${id}/start`, { Detach: false, Tty: true });
    const i = JSON.parse((await dk('GET', `/exec/${id}/json`)).body);
    const out = s.body.toString();
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
    if (i.ExitCode !== 0) { const e = new Error(out.trim().slice(0, 500) || 'cscli code ' + i.ExitCode); e.status = 502; throw e; }
    return out;
  } catch (e) {
    if (!e.status) Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) });
    throw e;
  }
}

const socketExists = () => fs.existsSync(C.DOCKER_SOCKET);

/** Vérifie (avec cache 30 s) que le socket répond et que le conteneur CrowdSec tourne. */
async function check() {
  if (health.at && Date.now() - health.at < 30000) return health;
  if (!socketExists()) return Object.assign(health, { ok: false, at: Date.now(), err: 'Socket Docker introuvable' });
  try {
    const r = await dk('GET', `/containers/${encodeURIComponent(C.CROWDSEC_CONTAINER)}/json`, null, 5000);
    if (r.code !== 200) throw new Error(`Conteneur "${C.CROWDSEC_CONTAINER}" introuvable (HTTP ${r.code})`);
    const j = JSON.parse(r.body);
    if (!j.State?.Running) throw new Error(`Conteneur "${C.CROWDSEC_CONTAINER}" arrêté`);
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
  } catch (e) {
    Object.assign(health, { ok: false, at: Date.now(), err: e.message.slice(0, 300) });
  }
  return health;
}

module.exports = { cscli, socketExists, check, health };
