'use strict';
/*
 * Broker cscli : petit serveur local (127.0.0.1) qui détient les droits `pods/exec`
 * Kubernetes et expose à l'interface uniquement les opérations cscli dont elle a besoin,
 * contrôlées par une liste blanche stricte.
 *
 * Idée : l'UI ne doit pas avoir un service account capable d'exec dans les pods.
 * Le broker tourne en conteneur sidecar dans le même pod, mais seul son conteneur
 * monte le token du service account (volume projeté) ; le conteneur de l'UI n'en
 * reçoit aucun et ne peut donc pas appeler l'API Kubernetes. Compromis, l'attaquant
 * ne peut demander au broker que les commandes de la liste blanche ci-dessous,
 * et uniquement sur le pod CrowdSec résolu par le backend — pas de shell
 * arbitraire, pas d'accès aux agents.
 *
 * Même image que l'UI : `node src/broker.js` (commande du conteneur sidecar).
 * Authentification : en-tête « Authorization: Bearer $BROKER_TOKEN ».
 */
const http = require('http');
const crypto = require('crypto');
const C = require('./config');
const k8s = require('./k8s');
const { readPassword } = require('./dbsecret');
const { runLocal } = require('./localexec');
const { redact, bad } = require('./util');

const PORT = Number(process.env.BROKER_PORT) > 0 ? Number(process.env.BROKER_PORT) : 3100;
const TOKEN = process.env.BROKER_TOKEN || '';
const clTimeout = (t, d = 60000) => {
  const n = Number(t);
  return Number.isFinite(n) ? Math.min(Math.max(n, 1000), 300000) : d;
};

/* Commandes cscli utilisées par l'interface (voir src/engine.js, src/allowlists.js,
 * src/lapi.js, src/dbflush.js). Tout le reste — config, db, lapi, support, shell — est refusé. */
const CMD0 = new Set([
  'allowlists', 'appsec-configs', 'appsec-rules', 'bouncers', 'capi', 'collections',
  'console', 'contexts', 'decisions', 'hub', 'machines', 'metrics', 'parsers',
  'postoverflows', 'scenarios', 'simulation', 'version',
]);
/* Arguments qui redirigent cscli vers un autre fichier de configuration / base : refusés partout. */
const DENY_ARG = new Set(['--config', '-c', '--dsn']);

function validCscliArgs(args) {
  return Array.isArray(args) && args.length >= 1 && args.length <= 64
    && CMD0.has(args[0])
    && args.every(a => typeof a === 'string' && a.length <= 2048 && !a.includes('\0'))
    && !args.some(a => DENY_ARG.has(a));
}

/* /run: only the decisions purge is allowed, with the exact argument shapes built by src/dbflush.js.
 * Any extra option (-c, -f, -o, ...) or second statement is refused. Both psql and mysql/mariadb run
 * locally in the broker container: host, port, user and database in argv must match the broker's own
 * DB_HOST/DB_PORT/DB_USER/DB_NAME (so the database password cannot be sent to another host), and the
 * password is read from DB_PASSWORD_FILE and set as PGPASSWORD/MYSQL_PWD in the child process
 * environment (never in argv, never accepted from the UI request). No pod exec for databases. */
const DB_IDENT = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,62}$/;
const DB_HOST = /^[A-Za-z0-9][A-Za-z0-9.:_-]{0,252}$/;
const PG_PURGE_SQL = /^DELETE FROM decisions WHERE until < now\(\) - interval '\d{1,6} hours'( AND origin NOT IN \('[A-Za-z0-9_.:\/-]{1,64}'(,'[A-Za-z0-9_.:\/-]{1,64}')*\))?;$/;
const MYSQL_PURGE_SQL = /^DELETE FROM decisions WHERE `until` < UTC_TIMESTAMP\(\) - INTERVAL \d{1,6} HOUR( AND origin NOT IN \('[A-Za-z0-9_.:\/-]{1,64}'(,'[A-Za-z0-9_.:\/-]{1,64}')*\))?; SELECT ROW_COUNT\(\);$/;
function dbTarget() {
  const user = C.DB_USER || (C.DB_TYPE === 'postgres' ? 'postgres' : 'root');
  const db = C.DB_NAME || (C.DB_TYPE === 'postgres' ? user : 'crowdsec');
  return { user, db };
}
function validExecCmd(cmd) {
  if (!Array.isArray(cmd) || !cmd.every(a => typeof a === 'string' && a.length <= 4096 && !a.includes('\0'))) return false;
  if (!C.DB_HOST || !DB_HOST.test(C.DB_HOST) || !C.DB_USER || !C.DB_PASSWORD_FILE) return false;
  const port = String(C.DB_PORT), { user, db } = dbTarget();
  if (C.DB_TYPE === 'postgres') {
    return cmd.length === 13
      && cmd[0] === 'psql'
      && cmd[1] === '-h' && cmd[2] === C.DB_HOST
      && cmd[3] === '-p' && cmd[4] === port
      && cmd[5] === '-U' && cmd[6] === user && DB_IDENT.test(cmd[6])
      && cmd[7] === '-d' && cmd[8] === db && DB_IDENT.test(cmd[8])
      && cmd[9] === '-v' && cmd[10] === 'ON_ERROR_STOP=1'
      && cmd[11] === '-Atc' && PG_PURGE_SQL.test(cmd[12]);
  }
  if (C.DB_TYPE === 'mysql') {
    return cmd.length === 13
      && (cmd[0] === 'mysql' || cmd[0] === 'mariadb')
      && cmd[1] === '--batch' && cmd[2] === '--skip-column-names'
      && cmd[3] === '-h' && cmd[4] === C.DB_HOST
      && cmd[5] === '-P' && cmd[6] === port
      && cmd[7] === '-u' && cmd[8] === user && DB_IDENT.test(cmd[8])
      && cmd[9] === '-D' && cmd[10] === db && DB_IDENT.test(cmd[10])
      && cmd[11] === '-e' && MYSQL_PURGE_SQL.test(cmd[12]);
  }
  return false;
}

/* readFile : uniquement sous /etc/crowdsec (les YAML d'items du hub lus par l'interface). */
const validPath = p => typeof p === 'string' && p.startsWith('/etc/crowdsec/')
  && !p.split('/').includes('..') && /^[\w./-]+$/.test(p);

function authed(req) {
  const h = req.headers.authorization || '';
  const given = Buffer.from(h.startsWith('Bearer ') ? h.slice(7) : '');
  const want = Buffer.from(TOKEN);
  return given.length === want.length && crypto.timingSafeEqual(given, want);
}

function bodyOf(req) {
  return new Promise((ok, ko) => {
    const chunks = []; let n = 0;
    req.on('data', c => {
      n += c.length;
      if (n > 1024 * 1024) { req.destroy(new Error('Requête trop volumineuse')); return; }
      chunks.push(c);
    });
    req.on('error', ko);
    req.on('end', () => {
      try { ok(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch { ko(bad('JSON invalide')); }
    });
  });
}

const send = (res, code, obj) => {
  const d = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) });
  res.end(d);
};
const audit = (what, extra = '') => console.log(`broker ${what}${extra ? ' ' + extra : ''}`);

async function route(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'GET' && url.pathname === '/healthz') return send(res, 200, { ok: 1 });
  if (!authed(req)) return send(res, 401, { error: 'Non autorisé' });
  try {
    if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, await k8s.check());
    if (req.method !== 'POST') return send(res, 405, { error: 'Méthode non autorisée' });
    const b = await bodyOf(req);
    if (url.pathname === '/cscli') {
      if (!validCscliArgs(b.args)) { audit('refus cscli', redact(String((b.args || [])[0] || '?')).slice(0, 40)); return send(res, 403, { error: 'Commande refusée par le broker' }); }
      const r = await k8s.cscliRaw(b.args, !!b.tty, clTimeout(b.timeout, C.K8S_TIMEOUT));
      audit('cscli', `${b.args[0]} ${b.args[1] || ''} exit=${r.exitCode}`);
      return send(res, 200, { stdout: r.stdout.toString('utf8'), stderr: r.stderr.toString('utf8'), exitCode: r.exitCode });
    }
    if (url.pathname === '/run') {
      if (b.stdin !== undefined || !validExecCmd(b.cmd)) { audit('refus exec', redact(String((b.cmd || [])[0] || '?')).slice(0, 40)); return send(res, 403, { error: 'Exécution refusée par le broker' }); }
      // Local client (image ships postgresql-client and mariadb-client) against DB_HOST; no pod exec.
      const passwordEnv = b.cmd[0] === 'psql' ? 'PGPASSWORD' : 'MYSQL_PWD';
      const env = { [passwordEnv]: readPassword(C.DB_PASSWORD_FILE) };
      const r = await runLocal(b.cmd, { env, timeout: clTimeout(b.timeout) });
      audit('exec local', redact(String(b.cmd[0])).slice(0, 40));
      return send(res, 200, r);
    }
    if (url.pathname === '/read-file') {
      if (!validPath(b.path)) { audit('refus read-file', redact(String(b.path || '')).slice(0, 80)); return send(res, 403, { error: 'Fichier refusé par le broker' }); }
      const max = Math.min(Math.max(Number(b.max) || 65536, 1024), 1024 * 1024);
      return send(res, 200, { file: await k8s.readFile(b.path, max) });
    }
    if (url.pathname === '/reload') {
      audit('reload');
      return send(res, 200, await k8s.reload());
    }
    if (url.pathname === '/probe') {
      return send(res, 200, await k8s.probe(typeof b.name === 'string' ? b.name : '', b.kind === 'db' ? 'db' : ''));
    }
    return send(res, 404, { error: 'Route inconnue' });
  } catch (e) {
    return send(res, e.status && Number.isInteger(e.status) ? e.status : 502, { error: redact(e.message || 'erreur').slice(0, 300) });
  }
}

function start() {
  if (TOKEN.length < 16) { console.error('broker: BROKER_TOKEN absent ou trop court (min. 16 caractères)'); process.exit(1); }
  const srv = http.createServer((req, res) => route(req, res).catch(e => {
    try { send(res, 500, { error: redact(e.message).slice(0, 200) }); } catch {}
  }));
  srv.listen(PORT, '127.0.0.1', () => console.log(`broker cscli sur 127.0.0.1:${PORT}`));
  return srv;
}

if (require.main === module) start();

module.exports = { start, validCscliArgs, validExecCmd, validPath };
