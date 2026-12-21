'use strict';
/*
 * Client du broker cscli (src/broker.js) : même interface que docker.js / k8s.js,
 * mais aucun accès à l'API Kubernetes depuis le conteneur de l'interface — tout passe
 * par le sidecar broker qui monte dans le même pod et ne répond qu'en localhost.
 *
 * Activé quand BROKER_URL est défini (voir runtime.js).
 */
const C = require('./config');
const { redact, bad } = require('./util');

const health = { ok: null, at: 0, err: '' };
const BASE = C.BROKER_URL;
const TOKEN = process.env.BROKER_TOKEN || '';

const socketExists = () => !!BASE;
const needSocket = () => { if (!BASE) throw bad('Broker cscli introuvable (BROKER_URL)', 503); };

async function call(path, body, timeoutMs) {
  needSocket();
  const r = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(j.error || ('Broker cscli : HTTP ' + r.status));
    e.status = r.status;
    throw e;
  }
  return j;
}

/** Exécution TTY (stdout+stderr fusionnés) : lève une erreur 502 si le code de sortie ≠ 0. */
async function cscli(args) {
  try {
    const r = await call('/cscli', { args, tty: true }, C.K8S_TIMEOUT + 5000);
    const out = (r.stdout || '') + (r.stderr || '');
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
    if (r.exitCode !== 0) { const e = new Error(out.trim().slice(0, 500) || 'cscli code ' + r.exitCode); e.status = 502; throw e; }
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
async function cscliJson(args, { timeout = 60000 } = {}) {
  needSocket();
  try {
    const r = await call('/cscli', { args, tty: false, timeout }, timeout + 5000);
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
    return { stdout: r.stdout || '', stderr: r.stderr || '', exitCode: r.exitCode };
  } catch (e) {
    if (!e.status) { Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) }); e.status = 502; }
    throw e;
  }
}

/** Runs an allowlisted local database client (psql or mysql/mariadb) in the broker container.
 *  The broker validates the exact argv and supplies the password from DB_PASSWORD_FILE itself. */
async function runLocal(cmd, { timeout = 60000 } = {}) {
  needSocket();
  const r = await call('/run', { cmd, timeout }, timeout + 5000);
  return { stdout: r.stdout || '', stderr: r.stderr || '', exitCode: r.exitCode };
}

/** Redémarre CrowdSec (le broker supprime le pod, son contrôleur le recrée). */
async function reload() {
  needSocket();
  return call('/reload', {}, 95000);
}

/** Lit un fichier du conteneur CrowdSec ; renvoie au plus `max` octets, ou null si absent. */
async function readFile(p, max = 65536) {
  needSocket();
  const r = await call('/read-file', { path: p, max }, 20000);
  return r.file || null;
}

/** Vérifie (avec cache 30 s) que le broker répond et qu'un pod CrowdSec tourne. */
async function check() {
  if (health.at && Date.now() - health.at < 30000) return health;
  if (!socketExists()) return Object.assign(health, { ok: false, at: Date.now(), err: 'Broker cscli introuvable' });
  try {
    const r = await fetch(BASE + '/health', {
      headers: { Authorization: 'Bearer ' + TOKEN },
      signal: AbortSignal.timeout(10000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Broker cscli : HTTP ' + r.status));
    return Object.assign(health, { ok: !!j.ok, at: Date.now(), err: j.err || '' });
  } catch (e) {
    return Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) });
  }
}

/** Vérifie qu'un pod (ou un nom de workload/label) existe et tourne — bouton « Test » des Paramètres.
 *  `kind === 'db'` permet au backend de tester DB_HOST:DB_PORT pour PostgreSQL / MySQL / MariaDB. */
async function probe(name, kind = '') {
  if (!socketExists()) return { ok: false, code: 'socket', error: 'Broker cscli introuvable' };
  try {
    // The broker pins database probes to its own DB_HOST/DB_PORT, so no target is sent from the UI.
    return await call('/probe', { name: name || '', kind }, 20000);
  } catch (e) { return { ok: false, error: redact(e.message).slice(0, 120) }; }
}

module.exports = { cscli, cscliJson, runLocal, reload, readFile, socketExists, needSocket, check, probe, health };
