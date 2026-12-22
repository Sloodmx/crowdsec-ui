'use strict';
/*
 * Backend Kubernetes : même interface que docker.js, mais cscli est exécuté dans le pod
 * CrowdSec via l'API du serveur (pods/exec), avec le service account du pod.
 *
 * C'est le mode utilisé quand l'UI tourne dans un cluster (k3s = containerd, donc pas de
 * socket Docker). Aucun binaire externe : le protocole exec est un WebSocket
 * `v5.channel.k8s.io` (WebSocket natif de Node >= 22), et le CA du service account est
 * ajouté au magasin de confiance par défaut pour que fetch/WebSocket le vérifient.
 *
 * `docker.js` reste le backend par défaut hors cluster ; `runtime.js` choisit.
 */
const fs = require('fs');
const https = require('https');
const tls = require('tls');
const C = require('./config');
const { redact, bad } = require('./util');

const health = { ok: null, at: 0, err: '' };
const MAX_BODY = 32 * 1024 * 1024;   // même plafond que le backend Docker (hub list peut dépasser 1 Mo)
const PAUSE = ms => new Promise(r => setTimeout(r, ms));

const SA_DIR = '/var/run/secrets/kubernetes.io/serviceaccount';
const TOKEN_FILE = SA_DIR + '/token';
const CA_FILE = SA_DIR + '/ca.crt';
const NS_FILE = SA_DIR + '/namespace';

const NAMESPACE = C.K8S_NAMESPACE || (() => {
  try { return fs.readFileSync(NS_FILE, 'utf8').trim() || 'default'; } catch { return 'default'; }
})();

const API = process.env.KUBERNETES_SERVICE_HOST
  ? `https://${process.env.KUBERNETES_SERVICE_HOST}:${process.env.KUBERNETES_SERVICE_PORT_HTTPS || 443}`
  : (process.env.K8S_API || '');

let CA = null;
try { CA = fs.readFileSync(CA_FILE); } catch {}
// fetch/WebSocket (undici) utilisent le magasin CA par défaut du processus : on y ajoute
// celui du service account, sinon la connexion wss:// vers l'API échoue (CA auto-signé).
try {
  if (CA && typeof tls.setDefaultCACertificates === 'function') {
    tls.setDefaultCACertificates([...tls.rootCertificates, CA.toString('utf8')]);
  }
} catch (e) { console.error('k8s: CA du service account non chargé :', e.message); }

let tok = { v: '', at: 0 };
function token() {
  if (tok.v && Date.now() - tok.at < 60000) return tok.v;
  tok = { v: fs.readFileSync(TOKEN_FILE, 'utf8').trim(), at: Date.now() };
  return tok.v;
}

const socketExists = () => { try { return !!API && fs.existsSync(TOKEN_FILE); } catch { return false; } };
const needSocket = () => { if (!socketExists()) throw bad('Service account Kubernetes introuvable (pods/exec indisponible)', 503); };

/** Appel JSON à l'API Kubernetes ; renvoie { code, body (Buffer) }. */
function api(method, p, { body = null, timeout = 15000 } = {}) {
  return new Promise((ok, ko) => {
    if (!API) return ko(bad('API Kubernetes introuvable', 503));
    const d = body ? JSON.stringify(body) : null;
    const u = new URL(API + p);
    const headers = { Authorization: 'Bearer ' + token(), Accept: 'application/json' };
    if (d) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(d); }
    const r = https.request({ method, hostname: u.hostname, port: u.port || 443, path: u.pathname + u.search, headers, ca: CA || undefined }, res => {
      const chunks = []; let n = 0;
      res.on('data', c => {
        n += c.length;
        if (n > MAX_BODY) { r.destroy(new Error('Réponse Kubernetes trop volumineuse')); return; }
        chunks.push(c);
      });
      res.on('error', ko);
      res.on('end', () => ok({ code: res.statusCode, body: Buffer.concat(chunks) }));
    });
    r.setTimeout(timeout, () => r.destroy(new Error('API Kubernetes : délai dépassé')));
    r.on('error', ko);
    if (d) r.write(d);
    r.end();
  });
}

const snip = b => b.toString('utf8').replace(/\s+/g, ' ').trim().slice(0, 200);
const meta = p => p?.metadata || {};
const isRunning = p => p?.status?.phase === 'Running';
const ready = p => isRunning(p) && (p.status.containerStatuses || []).length > 0 && p.status.containerStatuses.every(c => c.ready);

async function listPods(selector) {
  const qs = selector ? '?labelSelector=' + encodeURIComponent(selector) : '';
  const r = await api('GET', `/api/v1/namespaces/${encodeURIComponent(NAMESPACE)}/pods${qs}`);
  if (r.code !== 200) throw new Error(`Liste des pods : HTTP ${r.code} ${snip(r.body)}`.trim());
  return JSON.parse(r.body).items || [];
}

async function getPod(name) {
  const r = await api('GET', `/api/v1/namespaces/${encodeURIComponent(NAMESPACE)}/pods/${encodeURIComponent(name)}`);
  if (r.code === 404) return null;
  if (r.code !== 200) throw new Error(`Pod "${name}" : HTTP ${r.code} ${snip(r.body)}`.trim());
  return JSON.parse(r.body);
}

/* Le nom du pod change à chaque redémarrage : on mémorise la résolution quelques secondes
 * pour ne pas faire un GET/list à chaque exec (l'UI en lance jusqu'à 3 en parallèle).
 * Un nom de pod explicite peut venir de CROWDSEC_POD, ou de CROWDSEC_CONTAINER (réglage
 * « conteneur » de l'interface, réutilisé comme nom de pod en mode Kubernetes). */
let resolved = { name: '', at: 0 };
async function resolvePod() {
  const explicit = C.CROWDSEC_POD || '';
  if (explicit) return explicit;
  if (resolved.name && Date.now() - resolved.at < 10000) return resolved.name;
  const items = await listPods(C.CROWDSEC_LABEL_SELECTOR);
  const running = items.filter(isRunning);
  if (!running.length) throw bad(`Aucun pod CrowdSec en cours (sélecteur "${C.CROWDSEC_LABEL_SELECTOR}", namespace "${NAMESPACE}")`, 503);
  const pin = C.CROWDSEC_CONTAINER;
  const p = running.find(x => meta(x).name === pin) || running.find(ready) || running[0];
  resolved = { name: meta(p).name, at: Date.now() };
  return resolved.name;
}

/** Nom du conteneur cible dans le pod : configuré, puis crowdsec / crowdsec-lapi / lapi, puis le premier. */
function containerName(pod) {
  const names = (pod?.spec?.containers || []).map(c => c.name);
  for (const n of [C.CROWDSEC_K8S_CONTAINER, C.CROWDSEC_CONTAINER, 'crowdsec', 'crowdsec-lapi', 'lapi']) {
    if (n && names.includes(n)) return n;
  }
  return names[0];
}

function exitCodeOf(status) {
  if (!status || status.status === 'Success') return 0;
  for (const c of status.details?.causes || []) if (c.reason === 'ExitCode') return Number(c.message);
  return 1;
}

/* Au plus 3 exec simultanés, comme le backend Docker. */
const EXEC_MAX = 3;
let execActive = 0;
const execQueue = [];
async function execSlot(fn) {
  if (execActive >= EXEC_MAX) await new Promise(r => execQueue.push(r));
  execActive++;
  try { return await fn(); } finally { execActive--; execQueue.shift()?.(); }
}

/** Exécute une commande (tableau d'arguments, pas de shell) dans un conteneur d'un pod. */
function wsExec(pod, container, cmd, tty, timeout) {
  return new Promise((ok, ko) => {
    if (typeof WebSocket === 'undefined') return ko(bad('WebSocket indisponible : Node.js >= 22 requis pour le backend Kubernetes', 500));
    const q = new URLSearchParams({ stdout: '1', stderr: '1', stdin: '0', tty: tty ? '1' : '0' });
    if (container) q.set('container', container);
    for (const c of cmd) q.append('command', c);
    const url = `${API}/api/v1/namespaces/${encodeURIComponent(NAMESPACE)}/pods/${encodeURIComponent(pod)}/exec?${q}`;
    const out = { 1: [], 2: [] };
    let status = null, n = 0, done = false, ws;
    const finish = (e, v) => { if (done) return; done = true; clearTimeout(timer); try { ws?.close(); } catch {} ; e ? ko(e) : ok(v); };
    const timer = setTimeout(() => finish(new Error('kubectl exec : délai dépassé')), timeout);
    try {
      // Le protocole multiplexe : chaque message binaire = canal(1 octet) + données.
      // canal 1 = stdout, 2 = stderr, 3 = statut JSON (code de sortie).
      ws = new WebSocket(url, { protocols: ['v5.channel.k8s.io', 'v4.channel.k8s.io'], headers: { Authorization: 'Bearer ' + token() } });
    } catch (e) { finish(new Error('kubectl exec : ' + e.message)); return; }
    ws.binaryType = 'arraybuffer';
    ws.onmessage = ev => {
      const b = Buffer.from(ev.data), ch = b[0], payload = b.subarray(1);
      if (ch === 1 || ch === 2) {
        n += payload.length;
        if (n > MAX_BODY) return finish(new Error('Sortie Kubernetes trop volumineuse'));
        out[ch].push(payload);
      } else if (ch === 3) {
        try { status = JSON.parse(payload.toString('utf8')); } catch {}
      }
    };
    ws.onerror = ev => {
      const why = ev?.error?.message || ev?.message || '';
      finish(new Error(`Connexion à l'API Kubernetes impossible (droits pods/exec ?)${why ? ' : ' + why : ''}`));
    };
    ws.onclose = () => finish(null, { stdout: Buffer.concat(out[1]), stderr: Buffer.concat(out[2]), exitCode: exitCodeOf(status) });
  });
}

/** Lance une commande dans le pod résolu (ou dans un pod nommé) ; renvoie { stdout, stderr, exitCode }. */
async function execPod(name, cmd, tty, timeout) {
  needSocket();
  const pod = name || await resolvePod();
  const p = await getPod(pod);
  if (!p) throw bad(`Pod "${pod}" introuvable`, 404);
  if (!isRunning(p)) throw bad(`Pod "${pod}" arrêté`, 409);
  return execSlot(() => wsExec(pod, containerName(p), cmd, tty, timeout || C.K8S_TIMEOUT));
}

const cscliRaw = (args, tty, timeout) => execPod(null, ['cscli', ...args], tty, timeout);

/** Exécution TTY (stdout+stderr fusionnés) : lève une erreur 502 si le code de sortie ≠ 0. */
async function cscli(args) {
  try {
    const { stdout, stderr, exitCode } = await cscliRaw(args, true);
    const out = stdout.toString() + stderr.toString();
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
 */
async function cscliJson(args, { timeout = C.K8S_TIMEOUT } = {}) {
  needSocket();
  try {
    const { stdout, stderr, exitCode } = await cscliRaw(args, false, timeout);
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
    return { stdout: stdout.toString('utf8'), stderr: stderr.toString('utf8'), exitCode };
  } catch (e) {
    if (!e.status) { Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) }); e.status = 502; }
    throw e;
  }
}

/** Exécute une commande dans un pod donné (DB_CONTAINER, etc.) sans TTY. */
async function execIn(pod, cmd, { timeout = C.K8S_TIMEOUT } = {}) {
  const r = await execPod(pod, cmd, false, timeout);
  return { stdout: r.stdout.toString('utf8'), stderr: r.stderr.toString('utf8'), exitCode: r.exitCode };
}

/** Variables d'environnement d'un pod (printenv), ou null si le pod n'existe pas. */
async function containerEnv(pod) {
  const p = await getPod(pod);
  if (!p) return null;
  const r = await execPod(pod, ['printenv'], false, 10000);
  const env = {};
  for (const line of r.stdout.toString('utf8').split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) env[line.slice(0, i)] = line.slice(i + 1);
  }
  return env;
}

/**
 * Redémarre CrowdSec en supprimant le pod : le Deployment (ou le StatefulSet) le recrée.
 * (Un conteneur ne peut pas être relancé seul via l'API Kubernetes.)
 * Attend ensuite (max 60 s) qu'un pod prêt soit de nouveau là.
 */
async function reload() {
  needSocket();
  const name = await resolvePod();
  const pod = await getPod(name);
  if (!pod) throw bad(`Pod "${name}" introuvable`, 404);
  const r = await api('DELETE', `/api/v1/namespaces/${encodeURIComponent(NAMESPACE)}/pods/${encodeURIComponent(name)}`, { body: { gracePeriodSeconds: 10 }, timeout: 30000 });
  if (r.code !== 200 && r.code !== 202) throw bad(`Redémarrage de CrowdSec impossible (HTTP ${r.code}) ${snip(r.body)}`.trim(), 502);
  resolved = { name: '', at: 0 };
  const uid = meta(pod).uid;
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    const items = await listPods(C.CROWDSEC_LABEL_SELECTOR).catch(() => []);
    const up = items.find(p => ready(p) && meta(p).uid !== uid);
    if (up) { health.at = 0; resolved = { name: meta(up).name, at: Date.now() }; return { ok: 1, restarted: true, startedAt: up.status?.startTime || null }; }
    await PAUSE(1000);
  }
  throw bad(`CrowdSec ne redémarre pas : vérifie le pod du namespace "${NAMESPACE}"`, 502);
}

/** Lit un fichier du conteneur CrowdSec (cat) ; renvoie au plus `max` octets, ou null si absent. */
async function readFile(p, max = 65536) {
  const r = await execPod(null, ['cat', p], false, 15000).catch(() => null);
  if (!r || r.exitCode !== 0) return null;
  return { content: r.stdout.subarray(0, max).toString('utf8'), truncated: r.stdout.length > max };
}

/** Vérifie (avec cache 30 s) que le service account répond et qu'un pod CrowdSec tourne. */
async function check() {
  if (health.at && Date.now() - health.at < 30000) return health;
  if (!socketExists()) return Object.assign(health, { ok: false, at: Date.now(), err: 'Service account Kubernetes introuvable' });
  try {
    const p = (await listPods(C.CROWDSEC_LABEL_SELECTOR)).find(ready);
    if (!p) throw new Error(`Aucun pod "${C.CROWDSEC_LABEL_SELECTOR}" prêt dans "${NAMESPACE}"`);
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
  } catch (e) {
    Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) });
  }
  return health;
}

/** Vérifie qu'un pod (ou un nom de workload/label) existe et tourne — bouton « Test » des Paramètres. */
async function probe(name) {
  if (!socketExists()) return { ok: false, code: 'socket', error: 'Service account Kubernetes introuvable' };
  const image = p => p?.spec?.containers?.[0]?.image || '';
  try {
    if (name) {
      const p = await getPod(name);
      if (p) return isRunning(p) ? { ok: true, image: image(p) } : { ok: false, code: 'stopped', error: 'arrêté' };
      for (const sel of [`app=${name}`, `k8s-app=${name}`, `app.kubernetes.io/name=${name}`]) {
        const up = (await listPods(sel)).find(ready);
        if (up) return { ok: true, image: image(up) };
      }
      return { ok: false, code: 'missing', error: 'introuvable' };
    }
    const up = (await listPods(C.CROWDSEC_LABEL_SELECTOR)).find(ready);
    return up ? { ok: true, image: image(up) } : { ok: false, code: 'missing', error: 'introuvable' };
  } catch (e) { return { ok: false, error: redact(e.message).slice(0, 120) }; }
}

module.exports = { cscli, cscliJson, cscliRaw, execIn, containerEnv, reload, readFile, socketExists, needSocket, check, probe, health };
