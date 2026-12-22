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
/* Toutes les formes acceptées par cscli : --config X, --config=X, -c X, -cX, et -c groupé (-ac X). */
const DENY_ARG = /^(--(config|dsn)(=|$)|-[A-Za-z]*c)/;

function validCscliArgs(args) {
  return Array.isArray(args) && args.length >= 1 && args.length <= 64
    && CMD0.has(args[0])
    && args.every(a => typeof a === 'string' && a.length <= 2048 && !a.includes('\0'))
    && !args.some(a => DENY_ARG.test(a));
}

const POD_RE = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/;
const validPod = p => typeof p === 'string' && POD_RE.test(p);

/* execIn: only printenv (internal) and the dbflush psql purge are allowed, with the exact argument
 * shape built by src/dbflush.js. Any extra option (-c, -f, -o, ...) or a second statement is refused. */
const PG_IDENT = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,62}$/;
const PURGE_SQL = /^DELETE FROM decisions WHERE until < now\(\) - interval '\d{1,6} hours'( AND origin NOT IN \('[A-Za-z0-9_.:\/-]{1,64}'(,'[A-Za-z0-9_.:\/-]{1,64}')*\))?;$/;
function validExecCmd(cmd) {
  if (!Array.isArray(cmd) || !cmd.every(a => typeof a === 'string' && a.length <= 4096 && !a.includes('\0'))) return false;
  if (cmd.length === 1 && cmd[0] === 'printenv') return true;
  return cmd.length === 9
    && cmd[0] === 'psql' && cmd[1] === '-U' && PG_IDENT.test(cmd[2])
    && cmd[3] === '-d' && PG_IDENT.test(cmd[4])
    && cmd[5] === '-v' && cmd[6] === 'ON_ERROR_STOP=1'
    && cmd[7] === '-Atc' && PURGE_SQL.test(cmd[8]);
}

/* Pods the broker may exec into or read the environment of: only the configured database pod
 * (DB_CONTAINER on the broker container). Everything else in the namespace is refused. */
const allowedPod = p => typeof p === 'string' && POD_RE.test(p) && !!C.DB_CONTAINER && p === C.DB_CONTAINER;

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
      if (!allowedPod(b.pod) || !validExecCmd(b.cmd)) { audit('refus exec', redact(String((b.cmd || [])[0] || '?')).slice(0, 40)); return send(res, 403, { error: 'Exécution refusée par le broker' }); }
      const r = await k8s.execIn(b.pod, b.cmd, { timeout: clTimeout(b.timeout) });
      audit('exec', redact(String(b.cmd[0])).slice(0, 40));
      return send(res, 200, r);
    }
    if (url.pathname === '/container-env') {
      if (!allowedPod(b.pod)) { audit('refus container-env', redact(String(b.pod || '')).slice(0, 80)); return send(res, 403, { error: 'Pod refusé par le broker' }); }
      return send(res, 200, { env: await k8s.containerEnv(b.pod) });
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
      return send(res, 200, await k8s.probe(typeof b.name === 'string' ? b.name : ''));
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

module.exports = { start, validCscliArgs, validExecCmd, validPath, validPod, allowedPod };
