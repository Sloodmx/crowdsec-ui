'use strict';
// Accès au socket Docker pour exécuter cscli dans le conteneur CrowdSec (aucun shell : arguments en tableau).
const http = require('http');
const fs = require('fs');
const C = require('./config');
const { redact, bad } = require('./util');

const health = { ok: null, at: 0, err: '' };
const MAX_BODY = 32 * 1024 * 1024;     // sortie Docker maximale acceptée (hub list peut dépasser 1 Mo)

function dk(method, p, body, timeout = 60000) {
  return new Promise((ok, ko) => {
    const d = body ? JSON.stringify(body) : null;
    const r = http.request({
      socketPath: C.DOCKER_SOCKET, path: p, method,
      headers: { 'Content-Type': 'application/json', ...(d ? { 'Content-Length': Buffer.byteLength(d) } : {}) },
    }, res => {
      const chunks = [];
      let n = 0;
      res.on('data', c => {
        n += c.length;
        if (n > MAX_BODY) { r.destroy(new Error('Sortie Docker trop volumineuse')); return; }
        chunks.push(c);
      });
      res.on('error', ko);
      res.on('end', () => ok({ code: res.statusCode, body: Buffer.concat(chunks), headers: res.headers }));
    });
    r.setTimeout(timeout, () => r.destroy(new Error('Docker timeout')));
    r.on('error', ko);
    if (d) r.write(d);
    r.end();
  });
}

const socketExists = () => fs.existsSync(C.DOCKER_SOCKET);
const needSocket = () => { if (!socketExists()) throw bad('Socket Docker introuvable', 503); };
const cpath = suffix => { guard(C.CROWDSEC_CONTAINER); return `/containers/${encodeURIComponent(C.CROWDSEC_CONTAINER)}${suffix}`; };

/**
 * Démultiplexe un flux Docker (Tty:false) : trames [type(1) 0 0 0 taille(4, big-endian)] + données.
 * type 1 = stdout, 2 = stderr (0 = stdin, traité comme stdout). Si le flux ne ressemble pas à un flux
 * multiplexé (en-tête incohérent), il est renvoyé tel quel comme stdout.
 */
function demux(buf) {
  const out = [], err = [];
  let i = 0;
  while (i < buf.length) {
    if (i + 8 > buf.length) return null;
    const t = buf[i];
    if (t > 2 || buf[i + 1] || buf[i + 2] || buf[i + 3]) return null;
    const len = buf.readUInt32BE(i + 4);
    if (i + 8 + len > buf.length) return null;
    (t === 2 ? err : out).push(buf.subarray(i + 8, i + 8 + len));
    i += 8 + len;
  }
  return { stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') };
}

/* Au plus 3 exec cscli simultanés : un afflux de requêtes (même en lecture seule) ne peut pas saturer le conteneur CrowdSec. */
const EXEC_MAX = 3;
let execActive = 0;
const execQueue = [];
async function execSlot(fn) {
  if (execActive >= EXEC_MAX) await new Promise(r => execQueue.push(r));
  execActive++;
  try { return await fn(); } finally { execActive--; execQueue.shift()?.(); }
}
const pause = ms => new Promise(r => setTimeout(r, ms));

/** Crée et lance un exec cscli ; renvoie { body (Buffer brut), exitCode }. */
function execRaw(args, tty, timeout) { return execSlot(() => execRawNow(args, tty, timeout)); }
function execRawNow(args, tty, timeout) { return execCmd(C.CROWDSEC_CONTAINER, ['cscli', ...args], tty, timeout); }
/** Refuses any container outside ALLOWED_CONTAINERS, including values saved in connection.json before this check existed. */
function guard(container) {
  if (!C.conn.allowed(container)) throw bad(`Conteneur "${container}" non autorisé (ALLOWED_CONTAINERS)`, 403);
}
async function execCmd(container, cmd, tty, timeout) {
  guard(container);
  const c = await dk('POST', `/containers/${encodeURIComponent(container)}/exec`, { AttachStdout: true, AttachStderr: true, Tty: tty, Cmd: cmd }, timeout);
  if (c.code === 404) throw new Error(`Conteneur "${container}" introuvable (HTTP 404)`);
  if (c.code === 409) throw new Error(`Conteneur "${container}" arrêté`);
  if (c.code !== 201) throw new Error('Docker exec: ' + c.body.toString().slice(0, 300));
  const id = JSON.parse(c.body).Id;
  if (!/^[\w-]{1,128}$/.test(String(id || ''))) throw new Error('Docker exec: identifiant invalide');
  const s = await dk('POST', `/exec/${id}/start`, { Detach: false, Tty: tty }, timeout);
  // Le code de sortie peut ne pas être encore enregistré par Docker : on attend la fin réelle (max ~1 s).
  let i = {};
  for (let k = 0; k < 20; k++) {
    i = JSON.parse((await dk('GET', `/exec/${id}/json`, null, 10000)).body);
    if (i.Running === false || Number.isInteger(i.ExitCode) && i.Running !== true) break;
    await pause(50);
  }
  return { body: s.body, exitCode: Number.isInteger(i.ExitCode) ? i.ExitCode : -1 };
}

/** Exécution historique (Tty:true, stdout+stderr fusionnés) : lève une erreur 502 si le code de sortie ≠ 0. */
async function cscli(args) {
  try {
    const { body, exitCode } = await execRaw(args, true);
    const out = body.toString();
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
    if (exitCode !== 0) { const e = new Error(out.trim().slice(0, 500) || 'cscli code ' + exitCode); e.status = 502; throw e; }
    return out;
  } catch (e) {
    if (!e.status) Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) });
    throw e;
  }
}

/**
 * Exécution sans TTY : stdout et stderr séparés (stdout exploitable en JSON).
 * Ne lève PAS d'erreur sur un code de sortie ≠ 0 : renvoie { stdout, stderr, exitCode }.
 * Lève 503 si le socket est absent, une erreur Docker sinon.
 */
async function cscliJson(args, { timeout = 60000 } = {}) {
  needSocket();
  try {
    const { body, exitCode } = await execRaw(args, false, timeout);
    const d = demux(body) || { stdout: body.toString('utf8'), stderr: '' };
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
    return { ...d, exitCode };
  } catch (e) {
    if (!e.status) { Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) }); e.status = 502; }
    throw e;
  }
}

/**
 * Run a command (argument array, no shell) in any container, without TTY.
 * Returns { stdout, stderr, exitCode } and never throws on a non-zero exit code.
 */
async function execIn(container, cmd, { timeout = 60000 } = {}) {
  needSocket();
  const { body, exitCode } = await execSlot(() => execCmd(container, cmd, false, timeout));
  const d = demux(body) || { stdout: body.toString('utf8'), stderr: '' };
  return { ...d, exitCode };
}

/** Container environment as an object (Config.Env), or null if the container does not exist. */
async function containerEnv(container) {
  needSocket();
  guard(container);
  const r = await dk('GET', `/containers/${encodeURIComponent(container)}/json`, null, 10000);
  if (r.code === 404) return null;
  if (r.code !== 200) throw new Error(`Docker inspect ${container}: HTTP ${r.code}`);
  const env = {};
  for (const kv of JSON.parse(r.body).Config?.Env || []) { const i = kv.indexOf('='); if (i > 0) env[kv.slice(0, i)] = kv.slice(i + 1); }
  return env;
}

/**
 * Applique les changements de configuration en REDÉMARRANT le conteneur CrowdSec (API Docker « restart »).
 * Un SIGHUP au processus principal ne marche que si CrowdSec est le PID 1 : avec un script de démarrage,
 * le signal arrêtait le conteneur. « restart » fonctionne dans tous les cas, et relance aussi un conteneur arrêté.
 * Attend ensuite (max 60 s) que le conteneur tourne de nouveau.
 */
async function reload() {
  needSocket();
  const r = await dk('POST', cpath('/restart?t=20'), null, 60000).catch(e => { e.status = 502; throw e; });
  if (r.code !== 204 && r.code !== 200) {
    let m = '';
    try { m = JSON.parse(r.body).message || ''; } catch { m = r.body.toString().slice(0, 200); }
    throw bad(`Redémarrage de CrowdSec impossible (HTTP ${r.code}) ${m}`.trim(), 502);
  }
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    const j = await dk('GET', cpath('/json'), null, 5000).then(x => (x.code === 200 ? JSON.parse(x.body) : null)).catch(() => null);
    if (j?.State?.Running && !j.State.Restarting) { health.at = 0; return { ok: 1, restarted: true, startedAt: j.State.StartedAt || null }; }
    await new Promise(res => setTimeout(res, 1000));
  }
  throw bad('CrowdSec ne redémarre pas : vérifie « docker logs ' + C.CROWDSEC_CONTAINER + ' »', 502);
}

/**
 * Lit un fichier du conteneur via l'API archive (tar, sans shell) ; renvoie au plus `max` octets
 * en texte, ou null si absent. Le premier membre « fichier normal » de l'archive est retenu.
 */
async function readFile(p, max = 65536) {
  needSocket();
  const r = await dk('GET', cpath('/archive?path=' + encodeURIComponent(p)), null, 15000);
  if (r.code !== 200) return null;
  const b = r.body;
  for (let i = 0; i + 512 <= b.length;) {
    const h = b.subarray(i, i + 512);
    if (h.every(x => x === 0)) break;
    const size = parseInt(h.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim() || '0', 8) || 0;
    const type = String.fromCharCode(h[156] || 48);
    const start = i + 512;
    if (type === '0' || type === '\0') {
      const data = b.subarray(start, Math.min(start + size, b.length));
      return { content: data.subarray(0, max).toString('utf8'), truncated: data.length > max };
    }
    i = start + Math.ceil(size / 512) * 512;
  }
  return null;
}

/** Vérifie (avec cache 30 s) que le socket répond et que le conteneur CrowdSec tourne. */
async function check() {
  if (health.at && Date.now() - health.at < 30000) return health;
  if (!socketExists()) return Object.assign(health, { ok: false, at: Date.now(), err: 'Socket Docker introuvable' });
  try {
    const r = await dk('GET', cpath('/json'), null, 5000);
    if (r.code !== 200) throw new Error(`Conteneur "${C.CROWDSEC_CONTAINER}" introuvable (HTTP ${r.code})`);
    const j = JSON.parse(r.body);
    if (!j.State?.Running) throw new Error(`Conteneur "${C.CROWDSEC_CONTAINER}" arrêté`);
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
  } catch (e) {
    Object.assign(health, { ok: false, at: Date.now(), err: e.message.slice(0, 300) });
  }
  return health;
}

/** Vérifie qu'un conteneur existe et tourne (test du nom choisi dans Paramètres). */
async function probe(name) {
  if (!socketExists()) return { ok: false, code: 'socket', error: 'Socket Docker introuvable' };
  if (!C.conn.allowed(name)) return { ok: false, code: 'denied', error: 'non autorisé (ALLOWED_CONTAINERS)' };
  try {
    const r = await dk('GET', `/containers/${encodeURIComponent(name)}/json`, null, 5000);
    if (r.code === 404) return { ok: false, code: 'missing', error: 'introuvable' };
    if (r.code !== 200) return { ok: false, error: 'HTTP ' + r.code };
    const j = JSON.parse(r.body); return j.State?.Running ? { ok: true, image: j.Config?.Image || '' } : { ok: false, code: 'stopped', error: 'arrêté' };
  } catch (e) { return { ok: false, error: redact(e.message).slice(0, 120) }; }
}
module.exports = { cscli, cscliJson, execIn, containerEnv, reload, readFile, demux, socketExists, needSocket, check, probe, health };
