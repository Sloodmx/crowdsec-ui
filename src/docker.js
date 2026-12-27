'use strict';
// Accès au socket Docker pour exécuter cscli dans le conteneur CrowdSec (aucun shell : arguments en tableau).
const http = require('http');
const fs = require('fs');
const C = require('./config');
const { redact, bad, singleFlight } = require('./util');

const health = { ok: null, at: 0, err: '' };
const MAX_BODY = 32 * 1024 * 1024;     // sortie Docker maximale acceptée (hub list peut dépasser 1 Mo)

/** Erreurs socket / timeout / JSON Docker → erreurs HTTP contrôlées (503, 504, 502). */
function mapErr(e) {
  if (e && e.status) return e;
  const c = e && e.code;
  if (c === 'ENOENT' || c === 'EACCES' || c === 'ECONNREFUSED' || c === 'ENOTSOCK') return bad('Socket Docker introuvable', 503);
  if (c === 'ETIMEDOUT' || /timeout/i.test(String((e && e.message) || ''))) return bad('Docker timeout', 504);
  return bad(redact((e && e.message) || 'Erreur Docker').slice(0, 300), 502);
}

function dk(method, p, body, timeout = 60000) {
  return new Promise((resolve, reject) => {
    const d = body ? JSON.stringify(body) : null;
    let settled = false, req = null, res = null, chunks = [], n = 0;

    const cleanup = () => {
      if (req) {
        try { req.setTimeout(0); } catch {}
        req.removeListener('error', onReqError);
        req.removeListener('response', onResponse);
        req.on('error', () => {});             // erreur tardive après destroy() : évitée sans rejet non géré
      }
      if (res) {
        res.removeListener('data', onData);
        res.removeListener('end', onEnd);
        res.removeListener('error', onResError);
        res.removeListener('aborted', onAborted);
        res.removeListener('close', onResClose);
        res.on('error', () => {});
      }
    };
    const finish = (fn, v) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn(v);
    };
    const fail = e => {
      if (settled) return;
      const err = mapErr(e);
      finish(reject, err);
      try { if (req) req.destroy(); } catch {}
      try { if (res) res.destroy(); } catch {}
    };
    function onReqError(e) { fail(e); }
    function onResponse(r) {
      res = r;
      res.on('data', onData);
      res.on('end', onEnd);
      res.on('error', onResError);
      res.on('aborted', onAborted);
      res.on('close', onResClose);
    }
    function onData(c) {
      if (settled) return;
      n += c.length;
      if (n > MAX_BODY) { fail(bad('Sortie Docker trop volumineuse', 502)); return; }
      chunks.push(c);
    }
    function onEnd() {
      if (settled) return;
      finish(resolve, { code: res.statusCode, body: Buffer.concat(chunks), headers: res.headers });
    }
    function onResError(e) { fail(e); }
    function onAborted() { fail(bad('Réponse Docker interrompue', 502)); }
    function onResClose() { if (!settled && res && !res.complete) fail(bad('Réponse Docker interrompue', 502)); }

    try {
      req = http.request({
        socketPath: C.DOCKER_SOCKET, path: p, method,
        headers: { 'Content-Type': 'application/json', ...(d ? { 'Content-Length': Buffer.byteLength(d) } : {}) },
      });
      req.on('response', onResponse);
      req.on('error', onReqError);
      req.setTimeout(timeout, () => { if (!settled) fail(bad('Docker timeout', 504)); });
      if (d) req.write(d);
      req.end();
    } catch (e) { fail(e); }
  });
}

/** Extrait un message Court et masqué d'une réponse d'erreur Docker. */
function bodyMsg(buf, max = 300) {
  let s = '';
  if (Buffer.isBuffer(buf) || typeof buf === 'string') {
    const t = Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf);
    try { const j = JSON.parse(t); s = typeof j === 'string' ? j : (j && (j.message || j.error || j.err)) || t; }
    catch { s = t; }
  }
  return redact(String(s || '').replace(/\s+/g, ' ').trim()).slice(0, max);
}
function parseJsonBody(r, what) {
  try { return JSON.parse(r.body.toString('utf8')); }
  catch { throw bad(`${what} : réponse JSON invalide`, 502); }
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

/* Au plus 3 exec cscli simultanés : un afflux de requêtes (même en lecture seule) ne peut pas saturer le conteneur CrowdSec.
 * Le permis est transféré directement du titulaire au waiter suivant (jamais plus de EXEC_MAX actifs) et la file est bornée. */
const EXEC_MAX = 3;
const EXEC_QUEUE_MAX = 100;
let execActive = 0;
const execQueue = [];
function acquireSlot() {
  if (execActive < EXEC_MAX) { execActive++; return Promise.resolve(); }
  if (execQueue.length >= EXEC_QUEUE_MAX) return Promise.reject(bad('Trop de commandes Docker en attente', 429));
  return new Promise((resolve, reject) => execQueue.push({ resolve, reject }));
}
function releaseSlot() {
  const next = execQueue.shift();
  if (next) next.resolve();            // transfert du permis : execActive inchangé
  else execActive--;
}
async function execSlot(fn) {
  await acquireSlot();
  try { return await fn(); } finally { releaseSlot(); }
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
  if (c.code === 404) throw bad(`Conteneur "${container}" introuvable (HTTP 404)`, 404);
  if (c.code === 409) throw bad(`Conteneur "${container}" arrêté`, 409);
  if (c.code !== 201) { const m = bodyMsg(c.body); throw bad(`Docker exec impossible (HTTP ${c.code})${m ? ' : ' + m : ''}`, 502); }
  const j = parseJsonBody(c, 'Docker exec');
  const id = j && typeof j === 'object' ? j.Id : null;
  if (!/^[\w-]{1,128}$/.test(String(id || ''))) throw bad('Docker exec : identifiant invalide', 502);
  const s = await dk('POST', `/exec/${id}/start`, { Detach: false, Tty: tty }, timeout);
  if (s.code !== 200 && s.code !== 101) {
    const m = bodyMsg(s.body);
    throw bad(`Docker exec start (HTTP ${s.code})${m ? ' : ' + m : ''}`, 502);
  }
  // Le code de sortie peut ne pas être encore enregistré par Docker : on attend la fin réelle (max ~1 s).
  let info = {};
  for (let k = 0; k < 20; k++) {
    const r = await dk('GET', `/exec/${id}/json`, null, 10000);
    if (r.code !== 200) { const m = bodyMsg(r.body); throw bad(`Docker exec inspect (HTTP ${r.code})${m ? ' : ' + m : ''}`, 502); }
    const i = parseJsonBody(r, 'Docker exec inspect');
    if (!i || typeof i !== 'object' || Array.isArray(i)) throw bad('Docker exec inspect : réponse invalide', 502);
    info = i;
    if (info.Running === false || (Number.isInteger(info.ExitCode) && info.Running !== true)) break;
    await pause(50);
  }
  return { body: s.body, exitCode: Number.isInteger(info.ExitCode) ? info.ExitCode : -1 };
}

/** Exécution historique (Tty:true, stdout+stderr fusionnés) : lève une erreur 502 si le code de sortie ≠ 0. */
async function cscli(args) {
  try {
    needSocket();
    const { body, exitCode } = await execRaw(args, true);
    const out = body.toString();
    if (exitCode !== 0) {
      const msg = redact(out).trim().slice(0, 500) || 'cscli code ' + exitCode;
      Object.assign(health, { ok: false, at: Date.now(), err: msg.slice(0, 300) });
      throw bad(msg, 502);
    }
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
    return out;
  } catch (e) {
    if (!e.status) e.status = 502;
    Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message || '').slice(0, 300) });
    throw e;
  }
}

/**
 * Exécution sans TTY : stdout et stderr séparés (stdout exploitable en JSON).
 * Ne lève PAS d'erreur sur un code de sortie ≠ 0 : renvoie { stdout, stderr, exitCode }.
 * Lève 503 si le socket est absent, une erreur Docker sinon.
 */
async function cscliJson(args, { timeout = 60000 } = {}) {
  try {
    needSocket();
    const { body, exitCode } = await execRaw(args, false, timeout);
    const d = demux(body) || { stdout: body.toString('utf8'), stderr: '' };
    if (exitCode !== 0) {
      const msg = redact((d.stderr || '') + '\n' + (d.stdout || '')).trim().replace(/\s+/g, ' ').slice(0, 500) || 'cscli code ' + exitCode;
      Object.assign(health, { ok: false, at: Date.now(), err: msg.slice(0, 300) });
    } else {
      Object.assign(health, { ok: true, at: Date.now(), err: '' });
    }
    return { ...d, exitCode };
  } catch (e) {
    if (!e.status) e.status = 502;
    Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message || '').slice(0, 300) });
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
  if (r.code !== 200) { const m = bodyMsg(r.body); throw bad(`Docker inspect ${container} (HTTP ${r.code})${m ? ' : ' + m : ''}`, 502); }
  const j = parseJsonBody(r, 'Docker inspect');
  const env = {};
  for (const kv of j?.Config?.Env || []) { if (typeof kv !== 'string') continue; const i = kv.indexOf('='); if (i > 0) env[kv.slice(0, i)] = kv.slice(i + 1); }
  return env;
}

/**
 * Applique les changements de configuration en REDÉMARRANT le conteneur CrowdSec (API Docker « restart »).
 * Un SIGHUP au processus principal ne marche que si CrowdSec est le PID 1 : avec un script de démarrage,
 * le signal arrêtait le conteneur. « restart » fonctionne dans tous les cas, et relance aussi un conteneur arrêté.
 * Attend ensuite (max ~65 s) que le conteneur tourne de nouveau avec un nouveau StartedAt.
 */
async function reload() {
  needSocket();
  // État avant redémarrage : permet de ne pas confondre « encore en train de tourner » avec « redémarré ».
  let before = null;
  try {
    const cur = await dk('GET', cpath('/json'), null, 5000);
    if (cur.code === 200) {
      const j = parseJsonBody(cur, 'Docker inspect');
      before = typeof j?.State?.StartedAt === 'string' && j.State.StartedAt ? j.State.StartedAt : null;
    }
  } catch (e) { if (e.status === 503) throw e; }
  const r = await dk('POST', cpath('/restart?t=20'), null, 60000);
  if (r.code !== 204 && r.code !== 200) {
    const m = bodyMsg(r.body, 200);
    throw bad(`Redémarrage de CrowdSec impossible (HTTP ${r.code})${m ? ' ' + m : ''}`, 502);
  }
  const deadline = Date.now() + 65000;
  while (Date.now() < deadline) {
    const left = deadline - Date.now();
    const x = await dk('GET', cpath('/json'), null, Math.min(5000, Math.max(1000, left))).catch(e => { if (e.status === 503) throw e; return null; });
    let j = null;
    if (x && x.code === 200) {
      try { j = JSON.parse(x.body.toString('utf8')); } catch { j = null; }
    }
    const started = typeof j?.State?.StartedAt === 'string' && j.State.StartedAt ? j.State.StartedAt : null;
    const restarted = !before || (!!started && started !== before);
    if (j?.State?.Running && !j.State.Restarting && restarted) {
      health.at = 0;
      return { ok: 1, restarted: true, startedAt: started };
    }
    await pause(Math.min(1000, Math.max(0, deadline - Date.now())));
  }
  throw bad('CrowdSec ne redémarre pas : vérifie « docker logs ' + C.CROWDSEC_CONTAINER + ' »', 504);
}

/**
 * Lit un fichier du conteneur via l'API archive (tar, sans shell) ; renvoie au plus `max` octets
 * en texte, ou null si absent. Le premier membre « fichier normal » de l'archive est retenu.
 */
async function readFile(p, max = 65536) {
  needSocket();
  const r = await dk('GET', cpath('/archive?path=' + encodeURIComponent(p)), null, 15000);
  if (r.code === 404) return null;
  if (r.code !== 200) { const m = bodyMsg(r.body); throw bad(`Lecture Docker (HTTP ${r.code})${m ? ' : ' + m : ''}`, 502); }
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
const checkNow = singleFlight(async () => {
  if (health.at && Date.now() - health.at < 30000) return health;
  if (!socketExists()) { Object.assign(health, { ok: false, at: Date.now(), err: 'Socket Docker introuvable' }); return health; }
  try {
    const r = await dk('GET', cpath('/json'), null, 5000);
    if (r.code !== 200) throw bad(`Conteneur "${C.CROWDSEC_CONTAINER}" introuvable (HTTP ${r.code})`, r.code === 404 ? 404 : 502);
    const j = parseJsonBody(r, 'Docker inspect');
    if (!j?.State?.Running) throw bad(`Conteneur "${C.CROWDSEC_CONTAINER}" arrêté`, 502);
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
  } catch (e) {
    Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message || '').slice(0, 300) });
  }
  return health;
});
function check() { return checkNow(); }

/** Vérifie qu'un conteneur existe et tourne (test du nom choisi dans Paramètres). */
async function probe(name) {
  if (!socketExists()) return { ok: false, code: 'socket', error: 'Socket Docker introuvable' };
  if (!C.conn.allowed(name)) return { ok: false, code: 'denied', error: 'non autorisé (ALLOWED_CONTAINERS)' };
  try {
    const r = await dk('GET', `/containers/${encodeURIComponent(name)}/json`, null, 5000);
    if (r.code === 404) return { ok: false, code: 'missing', error: 'introuvable' };
    if (r.code !== 200) return { ok: false, error: 'HTTP ' + r.code };
    const j = parseJsonBody(r, 'Docker inspect');
    return j?.State?.Running ? { ok: true, image: j.Config?.Image || '' } : { ok: false, code: 'stopped', error: 'arrêté' };
  } catch (e) { return { ok: false, error: redact(e.message || '').slice(0, 120) }; }
}
module.exports = { cscli, cscliJson, execIn, containerEnv, reload, readFile, demux, socketExists, needSocket, check, probe, health };
