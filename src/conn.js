'use strict';
/*
 * Paramètres de connexion (v3.6) : URL du LAPI, machine (identifiant + mot de passe), clé bouncer LAPI,
 * URLs de métriques Prometheus. Stockés dans DATA_DIR/connection.json (droits 600), prioritaires sur les
 * variables d'environnement, appliqués sans redémarrage. Les secrets ne sont jamais renvoyés au navigateur.
 */
const C = require('./config');
const store = require('./store');
const lapi = require('./lapi');
const runtime = require('./runtime');
const dbflush = require('./dbflush');
const { bad, httpUrl, isMetadataUrl, redact } = require('./util');

const MASK = '********';
const maskUrl = u => { try { const x = new URL(u); if (x.username || x.password) { x.username = x.username ? '***' : ''; x.password = x.password ? '***' : ''; } return x.toString(); } catch { return u; } };
function parseMetrics(s) {
  return String(s || '').split(';').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf('='); return i > 0 ? { name: x.slice(0, i).trim(), url: x.slice(i + 1).trim() } : { name: '', url: x }; });
}
function view() {
  const src = k => C.conn.source(k);
  return {
    lapiUrl: C.LAPI_URL, machineId: C.MACHINE_ID, hasPassword: !!C.MACHINE_PASSWORD, hasBouncerKey: !!C.LAPI_BOUNCER_KEY,
    metrics: parseMetrics(C.METRICS_URLS).map(m => ({ name: m.name, url: maskUrl(m.url) })),
    container: C.CROWDSEC_CONTAINER, ddnsInterval: C.DDNS_INTERVAL, statsDays: C.STATS_DAYS,
    dbType: C.DB_TYPE, dbHost: C.DB_HOST, dbPort: C.DB_PORT, dbUser: C.DB_USER, dbName: C.DB_NAME,
    dbEnabled: dbflush.enabled(), dbConfigured: dbflush.configured(), dbHasPassword: !!C.BROKER_URL || !!C.DB_PASSWORD_FILE,
    dbFlushEnabled: dbflush.configured() && C.DB_FLUSH_ENABLED !== '0',
    dbFlushInterval: C.DB_FLUSH_INTERVAL, dbFlush: { ...dbflush.health, enabled: dbflush.enabled(), interval: C.DB_FLUSH_INTERVAL, graceHours: C.DB_FLUSH_GRACE_HOURS, keep: C.DB_FLUSH_KEEP_ORIGINS },
    broker: !!C.BROKER_URL,
    sources: Object.fromEntries(C.conn.KEYS.map(k => [k, src(k)])),
  };
}
/** Valide un patch venant du navigateur ; renvoie les valeurs à enregistrer (null = revenir à l'environnement). */
function normalize(b) {
  const p = {};
  if (b.lapiUrl !== undefined) {
    if (b.lapiUrl === null) p.LAPI_URL = null;
    else { const u = String(b.lapiUrl).trim().replace(/\/+$/, ''); if (!httpUrl(u) || isMetadataUrl(u)) throw bad('URL du LAPI invalide (http:// ou https://)'); p.LAPI_URL = u; }
  }
  if (b.machineId !== undefined) {
    if (b.machineId === null) p.MACHINE_ID = null;
    else { const v = String(b.machineId).trim(); if (!/^[\w.@:-]{1,128}$/.test(v)) throw bad('Identifiant de machine invalide'); p.MACHINE_ID = v; }
  }
  if (b.machinePassword !== undefined && b.machinePassword !== MASK && b.machinePassword !== '') {
    if (b.machinePassword === null) p.MACHINE_PASSWORD = null;
    else { const v = String(b.machinePassword); if (v.length > 512 || /[\r\n]/.test(v)) throw bad('Mot de passe de machine invalide'); p.MACHINE_PASSWORD = v; }
  }
  if (b.bouncerKey !== undefined && b.bouncerKey !== MASK && b.bouncerKey !== '') {
    if (b.bouncerKey === null) p.LAPI_BOUNCER_KEY = null;
    else { const v = String(b.bouncerKey).trim(); if (!/^[\w.+/=-]{8,256}$/.test(v)) throw bad('Clé bouncer invalide'); p.LAPI_BOUNCER_KEY = v; }
  }
  if (b.container !== undefined) {
    if (b.container === null) p.CROWDSEC_CONTAINER = null;
    else { const v = String(b.container).trim(); if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(v)) throw bad('Nom de conteneur invalide'); if (!C.conn.allowed(v)) throw bad(`Conteneur non autorisé : ajoute-le à ALLOWED_CONTAINERS (${C.conn.allowedList().join(', ')})`); p.CROWDSEC_CONTAINER = v; }
  }
  if (b.dbType !== undefined) {
    if (b.dbType === null) p.DB_TYPE = null;
    else {
      const t = String(b.dbType).trim().toLowerCase();
      const v = t === 'postgresql' ? 'postgres' : t === 'mariadb' ? 'mysql' : t;
      if (v !== 'postgres' && v !== 'mysql') throw bad('Type de base invalide (postgres ou mysql)');
      p.DB_TYPE = v;
    }
  }
  if (b.dbHost !== undefined) {
    if (b.dbHost === null) p.DB_HOST = null;
    else {
      const v = String(b.dbHost).trim();
      if (v && !/^[A-Za-z0-9][A-Za-z0-9.:_-]{0,252}$/.test(v)) throw bad('Hôte de base de données invalide');
      p.DB_HOST = v;
    }
  }
  if (b.dbPort !== undefined) {
    if (b.dbPort === null) p.DB_PORT = null;
    else {
      const n = Number(b.dbPort);
      if (!Number.isInteger(n) || n < 1 || n > 65535) throw bad('Port de base de données invalide (1 à 65535)');
      p.DB_PORT = String(n);
    }
  }
  for (const [f, k, label] of [['dbUser', 'DB_USER', 'Utilisateur de base de données'], ['dbName', 'DB_NAME', 'Nom de base de données']]) {
    if (b[f] === undefined) continue;
    if (b[f] === null) p[k] = null;
    else {
      const v = String(b[f]).trim();
      if (v && !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,62}$/.test(v)) throw bad(`${label} invalide`);
      p[k] = v;
    }
  }
  if (b.dbFlushEnabled !== undefined) {
    if (b.dbFlushEnabled === null) p.DB_FLUSH_ENABLED = null;
    else p.DB_FLUSH_ENABLED = (b.dbFlushEnabled === true || b.dbFlushEnabled === '1' || b.dbFlushEnabled === 'true') ? '1' : '0';
  }
  // The purge can only be enabled when the database target is complete.
  if (p.DB_FLUSH_ENABLED === '1') {
    const g = k => (p[k] === undefined ? C[k] : p[k] === null ? C.conn.envValue(k) : p[k]);
    const targetReady = (g('DB_TYPE') === 'postgres' || g('DB_TYPE') === 'mysql') && !!g('DB_HOST') && !!g('DB_USER')
      && (!!C.BROKER_URL || !!C.DB_PASSWORD_FILE);
    if (!targetReady) throw bad('Configuration de base incomplète : renseignez DB_HOST, DB_USER et DB_PASSWORD_FILE.');
  }
  for (const [f, k] of [['ddnsInterval', 'DDNS_INTERVAL'], ['statsDays', 'STATS_DAYS'], ['dbFlushInterval', 'DB_FLUSH_INTERVAL']]) {
    if (b[f] === undefined) continue;
    if (b[f] === null) { p[k] = null; continue; }
    const [lo, hi] = C.conn.NUM[k], n = Number(b[f]);
    if (!Number.isInteger(n) || n < lo || n > hi) throw bad(`${({ STATS_DAYS: 'Rétention', DDNS_INTERVAL: 'Intervalle DDNS', DB_FLUSH_INTERVAL: 'Intervalle de nettoyage' })[k]} invalide (${lo} à ${hi})`);
    p[k] = String(n);
  }
  if (b.metrics !== undefined) {
    if (b.metrics === null) p.METRICS_URLS = null;
    else {
      if (!Array.isArray(b.metrics) || b.metrics.length > 20) throw bad('Liste de métriques invalide (20 max)');
      const cur = parseMetrics(C.METRICS_URLS);
      const out = b.metrics.map((m, i) => {
        const name = String(m?.name || '').trim() || 'agent' + (i + 1), url0 = String(m?.url || '').trim();
        // URL masquée renvoyée telle quelle : on garde l'URL d'origine (identifiants compris).
        const old = cur.find(x => maskUrl(x.url) === url0), url = old ? old.url : url0;
        if (!/^[\w .()-]{1,40}$/.test(name)) throw bad(`Nom de source invalide : ${name}`);
        if (!httpUrl(url) || isMetadataUrl(url)) throw bad(`URL de métriques invalide : ${redact(url0).slice(0, 80)}`);
        return `${name}=${url}`;
      });
      p.METRICS_URLS = out.join(';');
    }
  }
  return p;
}
/** Essaie un login LAPI avec les valeurs proposées (sans les enregistrer). */
async function testLapi(url, id, pw) {
  const t0 = Date.now();
  try {
    const r = await fetch(url + '/v1/watchers/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': C.UA }, body: JSON.stringify({ machine_id: id, password: pw, scenarios: [] }), redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (r.ok) return { ok: true, ms: Date.now() - t0 };
    return { ok: false, error: `HTTP ${r.status}` + (r.status === 401 || r.status === 403 ? ' : identifiant ou mot de passe refusé' : '') };
  } catch (e) { return { ok: false, error: redact(e.cause?.code || e.message).slice(0, 160) }; }
}
async function testMetrics(list) {
  return Promise.all(list.map(async m => {
    try { const r = await fetch(m.url, { headers: { 'User-Agent': C.UA }, redirect: 'error', signal: AbortSignal.timeout(5000) }); const txt = r.ok ? await r.text() : ''; return { name: m.name, ok: r.ok && /cs_|crowdsec/.test(txt), error: r.ok ? (/cs_|crowdsec/.test(txt) ? '' : 'pas de métriques CrowdSec') : 'HTTP ' + r.status }; }
    catch (e) { return { name: m.name, ok: false, error: redact(e.cause?.code || e.message).slice(0, 120) }; }
  }));
}
async function test(b) {
  const p = normalize(b), g = (k, def) => (p[k] === undefined ? def : p[k] === null ? C.conn.envValue(k) : p[k]);
  const out = { lapi: await testLapi(g('LAPI_URL', C.LAPI_URL), g('MACHINE_ID', C.MACHINE_ID), g('MACHINE_PASSWORD', C.MACHINE_PASSWORD)) };
  out.metrics = await testMetrics(parseMetrics(g('METRICS_URLS', C.METRICS_URLS)));
  const name = g('CROWDSEC_CONTAINER', C.CROWDSEC_CONTAINER);
  out.container = { name, ...(await runtime.probe(name)) };
  const dbType = g('DB_TYPE', C.DB_TYPE), dbHost = g('DB_HOST', C.DB_HOST), dbPort = g('DB_PORT', C.DB_PORT);
  if (dbHost) {
    out.db = {
      name: `${dbHost}:${dbPort}`,
      ...(dbType === 'postgres' || dbType === 'mysql'
        ? await runtime.probe(dbHost, 'db', { host: dbHost, port: dbPort })
        : { ok: false, error: 'DB_TYPE non pris en charge' }),
    };
  }
  return out;
}
async function save(b) {
  const p = normalize(b);
  const lapiChanged = ['LAPI_URL', 'MACHINE_ID', 'MACHINE_PASSWORD'].some(k => p[k] !== undefined);
  if (lapiChanged && b.force !== true) {
    const g = (k, def) => (p[k] === undefined ? def : p[k] === null ? C.conn.envValue(k) : p[k]);
    const t = await testLapi(g('LAPI_URL', C.LAPI_URL), g('MACHINE_ID', C.MACHINE_ID), g('MACHINE_PASSWORD', C.MACHINE_PASSWORD));
    if (!t.ok) throw bad('Connexion au LAPI impossible avec ces valeurs : ' + t.error + ' (rien n\'a été enregistré)', 400);
  }
  const saved = C.conn.set(p);
  await store.save('connection.json', saved);
  if (lapiChanged || p.LAPI_BOUNCER_KEY !== undefined) { lapi.resetConnection(); lapi.clearCache(); }
  if (p.CROWDSEC_CONTAINER !== undefined) runtime.health.at = 0;        // revérifie le nouveau conteneur
  if (['DB_TYPE', 'DB_HOST', 'DB_PORT', 'DB_USER', 'DB_NAME', 'DB_FLUSH_ENABLED'].some(k => p[k] !== undefined)) dbflush.changed();
  return view();
}
module.exports = { view, test, save, _: { normalize, maskUrl } };
