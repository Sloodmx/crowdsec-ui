'use strict';
/*
 * Paramètres de connexion (v3.6) : URL du LAPI, machine (identifiant + mot de passe), clé bouncer LAPI,
 * URLs de métriques Prometheus. Stockés dans DATA_DIR/connection.json (droits 600), prioritaires sur les
 * variables d'environnement, appliqués sans redémarrage. Les secrets ne sont jamais renvoyés au navigateur.
 * Les identifiants stockés sont liés à l'origine du LAPI : changer d'origine exige de les ressaisir.
 */
const C = require('./config');
const store = require('./store');
const lapi = require('./lapi');
const docker = require('./docker');
const dbflush = require('./dbflush');
const metrics = require('./metrics');
const engine = require('./engine');
const { bad, httpUrl, isMetadataUrl, redact, maskUrl, hasMask, safeFetch, readLimited } = require('./util');

const MASK = '********';
const originOf = u => { try { const x = new URL(String(u)); return x.origin; } catch { return null; } };
const parseMetrics = metrics.parseSources;
const isStr = v => typeof v === 'string';
/** URL exactement telle qu'affichée (masquée) par view() pour une URL enregistrée ? */
function maskedMatch(url, masked) {
  return maskUrl(url) === masked || maskUrl(url, { fullPath: true }) === masked;
}
/** Retrouve l'URL d'origine correspondant à une URL masquée renvoyée telle quelle par le navigateur. */
function restoreMasked(masked, list) {
  for (const m of list) for (const old of [m.url, m]) {
    if (typeof old === 'string' && maskedMatch(old, masked)) return old;
  }
  throw bad('URL masquée : ressaisis l’URL complète (les valeurs masquées ne peuvent pas être enregistrées)', 400);
}
function view() {
  const src = k => C.conn.source(k);
  return {
    lapiUrl: maskUrl(C.LAPI_URL), machineId: C.MACHINE_ID, hasPassword: !!C.MACHINE_PASSWORD, hasBouncerKey: !!C.LAPI_BOUNCER_KEY,
    metrics: parseMetrics(C.METRICS_URLS).map(m => ({ name: m.name, url: maskUrl(m.url) })),
    container: C.CROWDSEC_CONTAINER, ddnsInterval: C.DDNS_INTERVAL, statsDays: C.STATS_DAYS,
    dbContainer: C.DB_CONTAINER, dbFlushInterval: C.DB_FLUSH_INTERVAL, dbFlush: { ...dbflush.health, interval: C.DB_FLUSH_INTERVAL, graceHours: C.DB_FLUSH_GRACE_HOURS, keep: C.DB_FLUSH_KEEP_ORIGINS },
    sources: Object.fromEntries(C.conn.KEYS.map(k => [k, src(k)])),
  };
}
/** Valide un patch venant du navigateur ; renvoie les valeurs à enregistrer (null = revenir à l'environnement). */
function normalize(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw bad('Paramètres invalides');
  const p = {};
  if (b.lapiUrl !== undefined) {
    if (b.lapiUrl === null) p.LAPI_URL = null;
    else if (!isStr(b.lapiUrl)) throw bad('URL du LAPI invalide (http:// ou https://)');
    else {
      const raw = b.lapiUrl.trim();
      if (hasMask(raw)) { p.LAPI_URL = restoreMasked(raw, [C.LAPI_URL]); }
      else {
        const u = raw.replace(/\/+$/, '');
        if (!httpUrl(u) || isMetadataUrl(u)) throw bad('URL du LAPI invalide (http:// ou https://)');
        p.LAPI_URL = u;
      }
    }
  }
  if (b.machineId !== undefined) {
    if (b.machineId === null) p.MACHINE_ID = null;
    else if (!isStr(b.machineId)) throw bad('Identifiant de machine invalide');
    else { const v = b.machineId.trim(); if (!/^[\w.@:-]{1,128}$/.test(v)) throw bad('Identifiant de machine invalide'); p.MACHINE_ID = v; }
  }
  if (b.machinePassword !== undefined) {
    if (b.machinePassword === null) p.MACHINE_PASSWORD = null;
    else if (!isStr(b.machinePassword)) throw bad('Mot de passe de machine invalide');
    else if (b.machinePassword !== MASK && b.machinePassword !== '') {
      if (b.machinePassword.length > 512 || /[\r\n]/.test(b.machinePassword)) throw bad('Mot de passe de machine invalide');
      p.MACHINE_PASSWORD = b.machinePassword;
    }
  }
  if (b.bouncerKey !== undefined) {
    if (b.bouncerKey === null) p.LAPI_BOUNCER_KEY = null;
    else if (!isStr(b.bouncerKey)) throw bad('Clé bouncer invalide');
    else if (b.bouncerKey !== MASK && b.bouncerKey.trim() !== '') {
      const v = b.bouncerKey.trim(); if (!/^[\w.+/=-]{8,256}$/.test(v)) throw bad('Clé bouncer invalide'); p.LAPI_BOUNCER_KEY = v;
    }
  }
  if (b.container !== undefined) {
    if (b.container === null) p.CROWDSEC_CONTAINER = null;
    else if (!isStr(b.container)) throw bad('Nom de conteneur invalide');
    else {
      const v = b.container.trim();
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(v)) throw bad('Nom de conteneur invalide');
      if (!C.conn.allowed(v)) throw bad(`Conteneur non autorisé : ajoute-le à ALLOWED_CONTAINERS (${C.conn.allowedList().join(', ')})`);
      p.CROWDSEC_CONTAINER = v;
    }
  }
  // Empty string = purge disabled (overrides DB_CONTAINER from the environment); null = back to the environment.
  if (b.dbContainer !== undefined) {
    if (b.dbContainer === null) p.DB_CONTAINER = null;
    else if (!isStr(b.dbContainer)) throw bad('Nom de conteneur invalide');
    else {
      const v = b.dbContainer.trim();
      if (v && !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(v)) throw bad('Nom de conteneur invalide');
      if (v && !C.conn.allowed(v)) throw bad(`Conteneur non autorisé : ajoute-le à ALLOWED_CONTAINERS (${C.conn.allowedList().join(', ')})`);
      p.DB_CONTAINER = v;
    }
  }
  for (const [f, k] of [['ddnsInterval', 'DDNS_INTERVAL'], ['statsDays', 'STATS_DAYS'], ['dbFlushInterval', 'DB_FLUSH_INTERVAL']]) {
    if (b[f] === undefined) continue;
    if (b[f] === null) { p[k] = null; continue; }
    if (typeof b[f] !== 'number' && typeof b[f] !== 'string') throw bad('Valeur numérique invalide');
    if (typeof b[f] === 'string' && b[f].trim() === '') throw bad('Valeur numérique invalide');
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
        if (!m || typeof m !== 'object' || Array.isArray(m)) throw bad('Source de métriques invalide');
        if (m.name !== undefined && !isStr(m.name)) throw bad('Nom de source invalide');
        if (!isStr(m.url)) throw bad('URL de métriques invalide');
        const name = m.name.trim() || 'agent' + (i + 1), url0 = m.url.trim();
        if (!/^[\w .()-]{1,40}$/.test(name)) throw bad(`Nom de source invalide : ${name}`);
        let url;
        if (hasMask(url0)) url = restoreMasked(url0, cur);
        else {
          if (url0.includes(';')) throw bad('URL de métriques invalide : caractère « ; » interdit');
          if (!httpUrl(url0) || isMetadataUrl(url0)) throw bad(`URL de métriques invalide : ${redact(url0).slice(0, 80)}`);
          url = url0;
        }
        return `${name}=${url}`;
      });
      const joined = out.join(';');
      // Revalidation systématique après sérialisation : chaque source doit rester sûre et sans délimiteur.
      for (const s of parseMetrics(joined)) {
        if (!httpUrl(s.url) || isMetadataUrl(s.url) || s.url.includes(';')) throw bad(`URL de métriques invalide : ${redact(s.url).slice(0, 80)}`);
      }
      p.METRICS_URLS = joined;
    }
  }
  return p;
}
/** Essaie un login LAPI avec les valeurs proposées (sans les enregistrer). */
async function testLapi(url, id, pw) {
  const t0 = Date.now();
  try {
    const r = await safeFetch(url + '/v1/watchers/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': C.UA }, body: JSON.stringify({ machine_id: id, password: pw, scenarios: [] }), redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (r.ok) { try { await r.body?.cancel(); } catch {} return { ok: true, ms: Date.now() - t0 }; }
    try { await r.body?.cancel(); } catch {}
    return { ok: false, error: `HTTP ${r.status}` + (r.status === 401 || r.status === 403 ? ' : identifiant ou mot de passe refusé' : '') };
  } catch (e) { return { ok: false, error: redact(e.cause?.code || e.message).slice(0, 160) }; }
}
async function testMetrics(list) {
  return Promise.all(list.map(async m => {
    try {
      if (!httpUrl(m.url) || isMetadataUrl(m.url) || m.url.includes(';')) return { name: m.name, ok: false, error: 'URL invalide' };
      const r = await safeFetch(m.url, { headers: { 'User-Agent': C.UA }, redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (!r.ok) { try { await r.body?.cancel(); } catch {} return { name: m.name, ok: false, error: 'HTTP ' + r.status }; }
      const txt = await readLimited(r, 4 * 1048576);
      const ok = /cs_|crowdsec/.test(txt);
      return { name: m.name, ok, error: ok ? '' : 'pas de métriques CrowdSec' };
    }
    catch (e) { return { name: m.name, ok: false, error: redact(e.cause?.code || e.message).slice(0, 120) }; }
  }));
}
function explicitSecret(b, key) { return isStr(b[key]) && b[key] !== MASK && b[key] !== ''; }
async function test(b) {
  const p = normalize(b);
  const g = (k, def) => (p[k] === undefined ? def : p[k] === null ? C.conn.envValue(k) : p[k]);
  const url = g('LAPI_URL', C.LAPI_URL), id = g('MACHINE_ID', C.MACHINE_ID);
  if (originOf(url) !== originOf(C.LAPI_URL) && !explicitSecret(b, 'machinePassword')) {
    throw bad('Nouvelle origine LAPI : ressaisis le mot de passe machine pour tester cette URL', 400);
  }
  const pw = explicitSecret(b, 'machinePassword') ? b.machinePassword : g('MACHINE_PASSWORD', C.MACHINE_PASSWORD);
  const out = { lapi: await testLapi(url, id, pw) };
  out.metrics = await testMetrics(parseMetrics(g('METRICS_URLS', C.METRICS_URLS)));
  const name = g('CROWDSEC_CONTAINER', C.CROWDSEC_CONTAINER);
  out.container = { name, ...(await docker.probe(name)) };
  const db = g('DB_CONTAINER', C.DB_CONTAINER);
  if (db) out.dbContainer = { name: db, ...(await docker.probe(db)) };
  return out;
}
async function save(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw bad('Paramètres invalides');
  const p = normalize(b);
  const eff = (k, patch = p) => (patch[k] === undefined ? C[k] : patch[k] === null ? C.conn.envValue(k) : patch[k]);
  // Changer l'origine du LAPI ne doit jamais envoyer les secrets existants au nouveau serveur.
  if (p.LAPI_URL !== undefined && originOf(eff('LAPI_URL')) !== originOf(C.LAPI_URL)) {
    if (!explicitSecret(b, 'machinePassword')) throw bad('Nouvelle origine LAPI : ressaisis le mot de passe machine (rien n’a été enregistré)', 400);
    if (!explicitSecret(b, 'bouncerKey') && b.bouncerKey !== null) p.LAPI_BOUNCER_KEY = '';   // désactive l'ancienne clé sur la nouvelle origine
  }
  const changedKey = k => p[k] !== undefined && String(eff(k)) !== String(C[k]);
  const lapiChanged = ['LAPI_URL', 'MACHINE_ID', 'MACHINE_PASSWORD', 'LAPI_BOUNCER_KEY'].some(changedKey);
  const old = { CROWDSEC_CONTAINER: C.CROWDSEC_CONTAINER, METRICS_URLS: C.METRICS_URLS, DB_CONTAINER: C.DB_CONTAINER };
  if (lapiChanged && b.force !== true) {
    const url = eff('LAPI_URL'), id = eff('MACHINE_ID');
    const pw = explicitSecret(b, 'machinePassword') ? b.machinePassword : eff('MACHINE_PASSWORD');
    const t = await testLapi(url, id, pw);
    if (!t.ok) throw bad('Connexion au LAPI impossible avec ces valeurs : ' + t.error + ' (rien n\'a été enregistré)', 400);
  }
  const saved = C.conn.set(p);
  try { await store.save('connection.json', saved); }
  catch (e) { throw bad('Enregistrement de la configuration impossible : ' + redact(e.message), 500); }
  if (lapiChanged) { lapi.resetConnection(); lapi.clearCache(); }
  if (C.CROWDSEC_CONTAINER !== old.CROWDSEC_CONTAINER) { docker.health.at = 0; engine.clearCaches(); }
  if (C.METRICS_URLS !== old.METRICS_URLS) metrics.changed();
  if (C.DB_CONTAINER !== old.DB_CONTAINER) dbflush.changed();
  return view();
}
module.exports = { view, test, save, _: { normalize, maskUrl } };
