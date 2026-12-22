'use strict';
// Client LAPI CrowdSec : authentification machine (login partagé), cache des données, état de santé.
const net = require('net');
const C = require('./config');
const { bad, isIpOrCidr, validDuration, durMs, cleanText, redact, isTooBroad } = require('./util');

let token = null, exp = 0, loginP = null;
let conn = new AbortController();         // aborted when the connection settings change: a hung old LAPI must not hold back the new one
const timeLimit = ms => AbortSignal.any([AbortSignal.timeout(ms), conn.signal]);
const health = { ok: null, at: 0, err: '', fetchMs: 0 };

if (!C.MACHINE_ID || !C.MACHINE_PASSWORD) console.error('Configuration LAPI incomplète : MACHINE_ID et MACHINE_PASSWORD sont requis.');

function login() {
  if (loginP) return loginP; // un seul login en vol, partagé entre requêtes concurrentes
  const p = loginP = (async () => {
    const r = await fetch(C.LAPI_URL + '/v1/watchers/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': C.UA },
      body: JSON.stringify({ machine_id: C.MACHINE_ID, password: C.MACHINE_PASSWORD, scenarios: [] }),
      redirect: 'error',
      signal: timeLimit(15000),
    });
    const t = await r.text();
    if (!r.ok) {
      const e = new Error(`Login LAPI refusé (${r.status}) sur ${C.LAPI_URL} pour la machine "${C.MACHINE_ID || '?'}"` + (t ? ' - ' + t.replace(/\s+/g, ' ').slice(0, 300) : ''));
      e.lapiAuth = true;
      Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) });
      throw e;
    }
    let j; try { j = JSON.parse(t); } catch { throw new Error(`Réponse de login LAPI invalide (${C.LAPI_URL})`); }
    token = j.token;
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
    exp = Date.parse(j.expire) - 60000;
    if (!Number.isFinite(exp)) exp = Date.now() + 300000;
  })().finally(() => { if (loginP === p) loginP = null; });
  return loginP;
}

async function rawLapi(p, method, body, ms = 30000) {
  for (let i = 0; i < 2; i++) {
    if (!token || Date.now() > exp) await login();
    const r = await fetch(C.LAPI_URL + p, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'User-Agent': C.UA },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: timeLimit(ms),
    });
    if (r.status === 401) { token = null; continue; }
    const t = await r.text();
    if (!r.ok) { const e = new Error('LAPI ' + r.status + ': ' + t.slice(0, 500)); e.lapiStatus = r.status; e.status = 502; throw e; }
    try { return JSON.parse(t); } catch { return null; }
  }
  const e = new Error('Auth LAPI échouée'); e.lapiAuth = true; throw e;
}

async function lapi(p, method = 'GET', body, ms) {
  try {
    const r = await rawLapi(p, method, body, ms);
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
    return r;
  } catch (e) {
    const reachable = e.lapiStatus && e.lapiStatus < 500 && e.lapiStatus !== 403;
    Object.assign(health, reachable ? { ok: true, at: Date.now() } : { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) });
    throw e;
  }
}

/* ---------- Classification local / external blocklist / communauté CAPI ----------
 * Une décision est « external » si :
 *  - son origine est un import (blocklist-import = crowdsec-ui, cscli-import = `cscli decisions import`,
 *    lists = abonnements blocklists de la console CrowdSec) ;
 *  - ou son scénario / sa raison évoque une blocklist ou un import (external_blocklist, import …, lists:…) ;
 *  - ou elle fait partie d'une alerte « en lot » (≥ 50 décisions) : un agent CrowdSec crée 1 décision par alerte,
 *    seuls les imports en créent des centaines.
 * Les décisions d'origine CAPI (liste communautaire) restent toujours masquées, comme avant.
 */
const EXT_ORIGINS = new Set(['blocklist-import', 'cscli-import', 'lists']);
const EXT_SCEN = /blocklist|^external|^import\b|^lists?[:_]|feed/i;
const BULK = 50;
/** Source sans IP réelle (alertes « conteneur » des outils d'import : 0.0.0.0, 0.0.0.0/0, vide). */
const nullIp = v => !v || /^0\.0\.0\.0(\/0)?$/.test(v) || v === '::' || v === '::/0';
function alertKind(x) {
  const ds = x.decisions || [], sc = x.scenario || '';
  if (sc === 'CAPI' || (ds.length && ds.every(d => d.origin === 'CAPI'))) return 'capi';
  if (nullIp(x.source?.value || x.source?.ip) && ds.length) return 'ext';
  if (/^lists/i.test(x.source?.scope || '') || ds.length >= BULK || EXT_SCEN.test(sc) ||
      ds.some(d => EXT_ORIGINS.has(d.origin) || EXT_SCEN.test(d.scenario || ''))) return 'ext';
  if (/^update : /.test(sc)) return 'capi';
  return 'local';
}
function decisionKind(k, ak) {
  if (k.origin === 'CAPI') return 'capi';
  if (ak === 'ext' || EXT_ORIGINS.has(k.origin) || EXT_SCEN.test(k.scenario || '')) return 'ext';
  return 'local';
}
/** Compatibilité : vrai pour tout ce qui n'est pas une alerte locale (CAPI ou external). */
const isCapi = x => alertKind(x) !== 'local';

async function lapiAlerts(params, ms) {
  const [r4, r6] = await Promise.allSettled([
    lapi(`/v1/alerts?${params}&scope=Ip&limit=5000`, 'GET', undefined, ms),
    lapi(`/v1/alerts?${params}&scope=Range&limit=5000`, 'GET', undefined, ms),
  ]);
  // Half an answer must not pass for the whole set: callers replace their cache (or advance their cursor) with it.
  if (r4.status === 'rejected') throw r4.reason;
  if (r6.status === 'rejected') throw r6.reason;
  const all = [...(r4.value || []), ...(r6.value || [])];
  const seen = new Set();
  return all.filter(x => {
    const k = x.id ?? ((x.source?.value || '') + '|' + (x.created_at || x.start_at || ''));
    if (seen.has(k)) return false; seen.add(k); return true;
  });
}

/*
 * Contexte d'une alerte : cible (domaine), URI, user-agent, verbe, statut HTTP, service…
 * Sources : le contexte d'alerte (`meta` de l'alerte, valeurs encodées en tableau JSON, CrowdSec ≥ 1.5)
 * puis les métadonnées des événements. Valeurs courtes uniquement (le cache reste léger).
 */
const CTX_KEYS = {
  tg: ['target_fqdn', 'target_host', 'host'], uri: ['target_uri', 'http_path', 'uri', 'request'], ua: ['user_agent', 'http_user_agent'],
  vb: ['method', 'http_verb', 'verb'], st: ['status', 'http_status'], svc: ['service'], lt: ['log_type'], usr: ['target_user', 'user'],
};
const KEY2F = new Map(Object.entries(CTX_KEYS).flatMap(([f, ks]) => ks.map(k => [k, f])));
const clip = v => String(v).slice(0, 200);
function ctxValues(v) {
  if (v == null || v === '') return [];
  if (typeof v === 'string' && v[0] === '[') { try { const a = JSON.parse(v); if (Array.isArray(a)) return a.filter(x => x != null && x !== '').map(clip); } catch {} }
  return [clip(v)];
}
function alertCtx(x) {
  const acc = {};
  const add = (key, v) => { const f = KEY2F.get(String(key).toLowerCase()); if (!f) return; const m = acc[f] || (acc[f] = new Map()); for (const s of ctxValues(v)) m.set(s, (m.get(s) || 0) + 1); };
  for (const m of x.meta || []) add(m.key, m.value);
  for (const e of (x.events || []).slice(0, 100)) for (const m of e.meta || []) add(m.key, m.value);
  const top = f => [...(acc[f]?.entries() || [])].sort((a, b) => b[1] - a[1]).map(([v]) => v);
  const out = {};
  for (const f of Object.keys(CTX_KEYS)) { const l = top(f); if (!l.length) continue; out[f] = l[0]; if (l.length > 1 && (f === 'tg' || f === 'uri')) out[f + 's'] = l.slice(0, 8); }
  // Cible : domaine visé, sinon service (ssh, http…), sinon déduite du nom du scénario (« http-probing » -> http).
  if (!out.tg) { const sc = String(x.scenario || '').split('/')[1] || ''; out.tg = out.svc || (/^[a-z0-9]+-/i.test(sc) ? sc.split('-')[0] : ''); if (out.tg) out.tgi = 1; }
  // Type : WAF (AppSec / virtual patching) ou journaux.
  out.kd = /appsec|vpatch|waf/i.test(x.scenario || '') || /appsec/i.test(out.lt || '') ? 'waf' : 'log';
  out.evn = (x.events || []).length;
  return out;
}

const isExternal = x => alertKind(x) === 'ext';
const MAX_DECISIONS = 50000;
/*
 * Cache serveur (v3.3).
 * - ALERTES : une seule base qui couvre 30 jours. Toutes les périodes (1 h à 30 j) en sont des filtres
 *   par date, donc changer de période ne réinterroge plus le LAPI. Rafraîchissement incrémental toutes
 *   les 20 s (seulement les nouvelles alertes), complet toutes les 10 min (prend en compte les suppressions).
 *   À froid, une requête courte répond tout de suite pendant que la base de 30 jours se charge.
 * - DÉCISIONS ACTIVES : requête séparée (la plus lourde à cause des blocklists), rafraîchie en arrière-plan
 *   toutes les 30 s ; une requête HTTP n'attend jamais ce rafraîchissement si une version existe déjà.
 * - Après une action (ban, débannissement, suppression), le cache est corrigé immédiatement puis
 *   resynchronisé en arrière-plan.
 */
const H_BASE = 720, INC_MS = 10000, FULL_MS = 10 * 60000, DEC_MS = 30000, IDLE_MS = 30 * 60000;
/* Loading the whole history can exceed the 30 s of interactive requests on a slow LAPI (Raspberry Pi). */
const BG_MS = 120000, FULL_RETRY_MS = 2 * 60000;
/* v: bumped when answers already in flight become obsolete (AL: LAPI connection changed; DC: also any change to decisions).
 * gone: id -> time of deleted alerts, so that an answer read before the deletion does not bring them back.
 * Kept for a few minutes only: ids are used again after a CrowdSec database reset. */
const AL = { map: null, sorted: null, t: 0, full: 0, ok: false, p: null, inc: null, quick: new Map(), err: null, v: 0, gone: new Map() };
const GONE_MS = 5 * 60000;
function isGone(id) { const t = AL.gone.get(String(id)); if (!t) return false; if (Date.now() - t < GONE_MS) return true; AL.gone.delete(String(id)); return false; }
const DC = { raw: null, t: 0, p: null, views: {}, ok: false, ms: 0, err: null, v: 0 };
/** lapiAlerts, asked again if cache `c` was changed meanwhile (3 times at most). */
async function freshAlerts(c, params, ms) {
  for (let i = 0; ; i++) {
    const v = c.v;
    try { const raw = await lapiAlerts(params, ms); if (v === c.v || i >= 3) return raw; }
    catch (e) { if (v === c.v || i >= 3) throw e; }
  }
}
let lastUse = 0;
const hasIpX = x => !nullIp(x.source?.value || x.source?.ip);
const akey = x => x.id ?? ((x.source?.value || '') + '|' + (x.created_at || x.start_at || ''));
/** Alerte brute -> forme compacte (null si CAPI ou import sans IP). */
function compactAlert(x) {
  const k = alertKind(x);
  if (k === 'capi' || (k === 'ext' && !hasIpX(x))) return null;
  return {
    m: x.machine_id, msg: x.message, sim: x.simulated, org: (x.decisions || [])[0]?.origin, id: x.id, at: x.created_at || x.start_at,
    scenario: x.scenario, n: x.events_count, ip: x.source?.ip || x.source?.value, cn: x.source?.cn, as: x.source?.as_name,
    lat: x.source?.latitude, lon: x.source?.longitude, dec: (x.decisions || []).length, ext: k === 'ext' ? 1 : 0,
    rg: x.source?.range || '', ...alertCtx(x),
  };
}
const toPairs = arr => arr.filter(x => !isGone(x.id)).map(x => [akey(x), compactAlert(x)]).filter(p => p[1]);
function sortedAlerts() {
  if (!AL.sorted) AL.sorted = [...AL.map.values()].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  return AL.sorted;
}
/** La base suit la rétention du LAPI (période « Tout ») ; garde-fou : 400 jours max. */
function pruneOld() {
  const cut = Date.now() - 400 * 864e5;
  for (const [k, a] of AL.map) if ((Date.parse(a.at) || 0) < cut) AL.map.delete(k);
}
/** Recharge toute la base (30 jours). */
function alertsFull() {
  if (AL.p) return AL.p;
  AL.p = (async () => {
    const t0 = Date.now();
    try {
      const raw = await freshAlerts(AL, '', BG_MS);         // tout l'historique du LAPI (période « Tout »)
      AL.map = new Map(toPairs(raw)); AL.sorted = null; AL.t = AL.full = Date.now(); AL.ok = true; AL.err = null; AL.quick.clear();
      health.fetchMs = Date.now() - t0;
    } catch (e) { AL.err = e; if (!AL.map) throw e; AL.full = Date.now() - FULL_MS + FULL_RETRY_MS; } // retried later, incremental refreshes go on meanwhile
  })().finally(() => { AL.p = null; });
  return AL.p;
}
/** Ajoute seulement les alertes récentes depuis le dernier passage (+ 15 min de marge : le LAPI filtre sur le début de l'alerte). */
function alertsInc() {
  if (AL.inc || AL.p || !AL.map) return AL.inc || AL.p;
  AL.inc = (async () => {
    const since = AL.t, mins = Math.ceil((Date.now() - since) / 60000) + 15;
    try {
      const raw = await freshAlerts(AL, `since=${mins}m`);
      if (!AL.map) return;
      for (const [k, a] of toPairs(raw)) AL.map.set(k, a);
      pruneOld(); AL.sorted = null; AL.t = Date.now(); AL.ok = true; AL.err = null;
    } catch (e) { AL.err = e; }
  })().finally(() => { AL.inc = null; });
  return AL.inc;
}
/** Alertes de la période h (compactes, plus récentes d'abord). */
async function alertsFor(h) {
  if (!AL.map) {
    const full = alertsFull();
    full.catch(() => {});                                   // may fail after the quick answer was returned: must not be an unhandled rejection (process exit)
    // Démarrage à froid : une période courte répond sans attendre la base de 30 jours.
    if (h > 0 && h <= 48) {
      const q = AL.quick.get(h);
      if (q && Date.now() - q.t < INC_MS) return q.list;
      try {
        const list = toPairs(await freshAlerts(AL, `since=${h}h`)).map(p => p[1]).sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
        if (!AL.map) { AL.quick.set(h, { t: Date.now(), list }); return list; }
      } catch (e) { if (!AL.map) throw e; }
    } else await full;
    if (!AL.map) throw AL.err || new Error('LAPI indisponible');
  } else if (Date.now() - AL.full > FULL_MS) alertsFull().catch(() => {});
  else if (Date.now() - AL.t > INC_MS) alertsInc();
  const all = sortedAlerts();
  if (!h) return all;                                       // 0 = « Tout »
  const cut = Date.now() - h * 36e5;
  const out = [];
  for (const a of all) { if ((Date.parse(a.at) || 0) < cut) break; out.push(a); }
  return out;
}

/** Same as alertsFor, but waits for the newest alerts instead of answering from the cache (background checks). */
async function alertsLatest(h) { if (AL.map) await alertsInc(); return alertsFor(h); }

/** Décisions actives : alertes porteuses de décisions, réduites au strict nécessaire. */
function decRefresh() {
  if (DC.p) return DC.p;
  DC.p = (async () => {
    const t0 = Date.now();
    try {
      const raw = await freshAlerts(DC, 'has_active_decision=true', BG_MS);
      // `since` filters on the start of an alert: one that built up for longer than the incremental margin
      // (slow brute force) only comes through here until the next full reload.
      if (AL.map) {
        const from = AL.full - FULL_MS;
        for (const [k, a] of toPairs(raw)) if (!AL.map.has(k) && Date.parse(a.at) > from) { AL.map.set(k, a); AL.sorted = null; }
      }
      DC.raw = raw.map(x => ({
        id: x.id, k: alertKind(x), at: x.created_at || x.start_at,
        src: x.source ? { value: x.source.value, ip: x.source.ip, cn: x.source.cn, as_name: x.source.as_name, latitude: x.source.latitude, longitude: x.source.longitude } : null,
        decisions: (x.decisions || []).map(k => ({ id: k.id, value: k.value, type: k.type, scenario: k.scenario, origin: k.origin, duration: k.duration, simulated: k.simulated })),
      }));
      DC.views = {}; DC.t = Date.now(); DC.ok = true; DC.err = null; DC.ms = Date.now() - t0;
    } catch (e) { DC.err = e; if (!DC.raw) throw e; }
  })().finally(() => { DC.p = null; });
  return DC.p;
}
function decView(ext) {
  const key = ext ? 'e' : 'p';
  if (DC.views[key]) return DC.views[key];
  const decisions = [], hidden = { n: 0, origins: {} };
  let truncated = false;
  for (const x of DC.raw || []) {
    const ak = x.k;
    const src = nullIp(x.src?.value || x.src?.ip) || (ak !== 'local' && x.decisions.length >= BULK) ? {} : (x.src || {});
    for (const k of x.decisions) {
      if (k.simulated || String(k.duration).startsWith('-')) continue;
      const dk = decisionKind(k, ak);
      if (dk === 'capi') continue;
      if (dk === 'ext' && !ext) { hidden.n++; const o = k.origin || '?'; hidden.origins[o] = (hidden.origins[o] || 0) + 1; continue; }
      if (decisions.length >= MAX_DECISIONS) { truncated = true; continue; }
      decisions.push({ id: k.id, value: k.value, type: k.type, scenario: k.scenario, origin: k.origin, duration: k.duration, at: x.at, cn: src.cn, as: src.as_name, lat: src.latitude, lon: src.longitude, ext: dk === 'ext' ? 1 : 0 });
    }
  }
  return (DC.views[key] = { decisions, hidden, truncated });
}
/** Nombre total d'IP / plages bannies, toutes origines (locales, blocklists externes, communauté CAPI). */
function banTotals() {
  if (DC.views.tot) return DC.views.tot;
  const S = { local: new Set(), ext: new Set(), capi: new Set() };
  for (const x of DC.raw || []) for (const k of x.decisions) {
    if (k.simulated || String(k.duration).startsWith('-') || !k.value) continue;
    S[decisionKind(k, x.k)].add(k.value);
  }
  const all = new Set([...S.local, ...S.ext, ...S.capi]);
  return (DC.views.tot = { total: all.size, local: S.local.size, ext: S.ext.size, capi: S.capi.size });
}
async function decisionsFor() {
  // The refresh itself may run longer in the background; a request waits 30 s at most.
  if (!DC.raw) { let tm; try { await Promise.race([decRefresh(), new Promise((_, ko) => { tm = setTimeout(() => ko(new Error('LAPI timeout')), 30000); })]); } finally { clearTimeout(tm); } }
  else if (Date.now() - DC.t > DEC_MS) decRefresh().catch(() => {});
}

async function getData(h, ext = false, fresh = false) {
  if (Date.now() - lastUse > IDLE_MS) fresh = true;        // back from idle: the cache may be hours old, wait for the resync
  lastUse = Date.now();
  // Bouton « Rafraîchir » : on attend une resynchronisation avec le LAPI (au plus 20 s) au lieu de servir le cache.
  if (fresh) {
    const jobs = [];
    if (AL.map) jobs.push(alertsInc());
    if (DC.raw) jobs.push(decRefresh().catch(() => {}));
    if (jobs.length) await Promise.race([Promise.allSettled(jobs), new Promise(r => setTimeout(r, 20000).unref?.())]);
  }
  const [ar, dr] = await Promise.allSettled([alertsFor(h), decisionsFor()]);
  if (ar.status === 'rejected' && dr.status === 'rejected') throw ar.reason;
  const alertsOk = ar.status === 'fulfilled', decisionsOk = dr.status === 'fulfilled' && !!DC.raw;
  const all = alertsOk ? ar.value : [];
  const alerts = ext ? all : all.filter(a => !a.ext);
  const dv = decisionsOk ? decView(ext) : { decisions: [], hidden: { n: 0, origins: {} }, truncated: false };
  const age = Math.round((Date.now() - Math.min(AL.t || Date.now(), DC.t || Date.now())) / 1000);
  return { alerts, decisions: dv.decisions, bans: decisionsOk ? banTotals() : null, alertsOk, decisionsOk, truncated: dv.truncated, hidden: dv.hidden, ext: !!ext, h, at: Date.now(), ms: health.fetchMs || DC.ms, ...(age > 30 ? { stale: age } : {}) };
}

/* ---------- Invalidation ---------- */
let syncT = null;
/** Resynchronise alertes et décisions en arrière-plan (sans bloquer les requêtes en cours). */
function resyncSoon(ms = 800) {
  clearTimeout(syncT);
  syncT = setTimeout(() => { decRefresh().catch(() => {}); if (AL.map) alertsInc(); }, ms);
  syncT.unref?.();
}
/** Compatibilité : les modules qui modifient le LAPI (allowlists, blocklists) demandent une resynchronisation. */
const clearCache = () => { DC.v++; DC.t = 0; resyncSoon(200); };
function patchDecisions(pred) {
  DC.v++;
  if (!DC.raw) return;
  for (const x of DC.raw) x.decisions = x.decisions.filter(k => !pred(k, x));
  DC.raw = DC.raw.filter(x => x.decisions.length); DC.views = {};
}

/** Préchauffe la base au démarrage puis la tient à jour tant que l'interface est utilisée. */
function startWarm() {
  setTimeout(() => { alertsFull().catch(() => {}); decRefresh().catch(() => {}); }, 1500);
  setInterval(() => {
    if (Date.now() - lastUse > IDLE_MS) return;            // personne ne regarde : pas de charge inutile sur le LAPI
    if (!AL.map || Date.now() - AL.full > FULL_MS) alertsFull().catch(() => {}); else if (Date.now() - AL.t > INC_MS) alertsInc();
    if (Date.now() - DC.t > DEC_MS) decRefresh().catch(() => {});
  }, 10000).unref?.();
}

async function ban({ ip, duration = '24h', reason = 'ban manuel (web-ui)', type = 'ban', force = false }, requester) {
  ip = String(ip ?? '').trim(); duration = String(duration ?? '').trim();
  if (!isIpOrCidr(ip)) throw bad('IP ou CIDR invalide');
  if (isTooBroad(ip)) throw bad('Ban refusé : plage trop large (minimum /8 en IPv4, /32 en IPv6)');
  // Anti auto-ban : refuse de bannir l'IP (ou une plage contenant l'IP) depuis laquelle l'admin se connecte.
  if (!force && requester && covers(ip, requester)) { const e = bad('Ban refusé : cette IP ou plage contient votre propre adresse (' + requester + ')', 409); e.code = 'SELF_BAN'; throw e; }
  if (!validDuration(duration)) throw bad('Durée invalide (ex : 4h, 7d, max 3650d)');
  if (!['ban', 'captcha', 'throttle'].includes(type)) throw bad('Type invalide');
  const why = cleanText(reason, 120) || 'ban manuel (web-ui)';
  const now = new Date().toISOString(), scope = ip.includes('/') ? 'Range' : 'Ip', sc = 'manual ban: ' + why;
  await lapi('/v1/alerts', 'POST', [{
    scenario: sc, scenario_hash: '', scenario_version: '', message: 'ban manuel via web-ui', events_count: 1, start_at: now, stop_at: now,
    capacity: 0, leakspeed: '0', simulated: false, events: [], source: { scope, value: ip },
    // Go duration: CrowdSec 1.6 rejects the "d" unit here.
    decisions: [{ duration: duration.endsWith('d') ? durMs(duration) / 36e5 + 'h' : duration, origin: 'cscli', scenario: sc, scope, type, value: ip }],
  }]);
  // Visible tout de suite : décision provisoire jusqu'à la resynchronisation (quelques secondes).
  DC.v++;
  if (DC.raw) { DC.raw.unshift({ id: null, k: 'local', at: now, src: { value: ip }, decisions: [{ id: 'tmp-' + Date.now(), value: ip, type, scenario: sc, origin: 'cscli', duration }] }); DC.views = {}; }
  resyncSoon(300);
  return { ip, duration, type, reason: why };
}

/*
 * Suppressions refusées par le LAPI (403 « access forbidden from this IP ») :
 * CrowdSec n'autorise la suppression d'alertes / décisions par une machine que depuis 127.0.0.1 ou une IP
 * listée dans api.server.trusted_ips. L'interface tourne dans un autre conteneur, donc elle est vue avec
 * l'IP de la passerelle Docker (ex. 172.20.0.1). Dans ce cas, la même suppression est faite par cscli
 * DANS le conteneur CrowdSec (connexion locale, donc autorisée), via le socket Docker.
 */
const forbidden = e => e?.lapiStatus === 403;
async function viaCscli(args, e) {
  const docker = require('./docker');
  if (!docker.socketExists()) {
    throw bad(`Le LAPI refuse la suppression depuis l'IP de l'interface. Ajoute le réseau Docker de l'interface à api.server.trusted_ips dans /etc/crowdsec/config.yaml (ex. 172.16.0.0/12), puis redémarre CrowdSec. Détail : ${redact(e.message).slice(0, 200)}`, 403);
  }
  return docker.cscli(args);
}
async function lapiDelete(path, args) {
  try { return await lapi(path, 'DELETE'); }
  catch (e) { if (!forbidden(e)) throw e; Object.assign(health, { ok: true, err: '' }); await viaCscli(args, e); return { via: 'cscli' }; }
}

async function unbanValue(ip) {
  ip = String(ip ?? '').trim();
  if (!isIpOrCidr(ip)) throw bad('IP invalide');
  const r = await lapiDelete('/v1/decisions?' + (ip.includes('/') ? 'range=' : 'ip=') + encodeURIComponent(ip), ['decisions', 'delete', ip.includes('/') ? '--range' : '--ip', ip]);
  patchDecisions(k => covers(k.value, ip)); resyncSoon();     // like the LAPI: every decision that contains the value
  return r;
}
async function deleteDecision(id) { if (!/^\d+$/.test(String(id))) throw bad('Identifiant invalide'); await lapiDelete('/v1/decisions/' + encodeURIComponent(id), ['decisions', 'delete', '--id', String(id)]); patchDecisions(k => String(k.id) === String(id)); resyncSoon(); }
async function deleteAlert(id) {
  if (!/^\d+$/.test(String(id))) throw bad('Identifiant invalide');
  // Already deleted elsewhere (cscli, retention): the LAPI answers 500 "alert not found"; drop it from the cache all the same.
  try { await lapiDelete('/v1/alerts/' + encodeURIComponent(id), ['alerts', 'delete', '--id', String(id)]); }
  catch (e) { if (!/alert not found|object not found/i.test(e.message)) throw e; }
  AL.gone.set(String(id), Date.now());
  if (AL.map) { for (const [k, a] of AL.map) if (String(a.id) === String(id)) AL.map.delete(k); AL.sorted = null; }
  AL.quick.clear(); patchDecisions((k, x) => String(x.id) === String(id)); resyncSoon();
}

async function getAlert(id) {
  const a = [].concat(await lapi('/v1/alerts/' + encodeURIComponent(id)))[0] || {};
  return {
    id: a.id, scenario: a.scenario, scenario_version: a.scenario_version, message: a.message, machine: a.machine_id, at: a.created_at || a.start_at,
    start_at: a.start_at, stop_at: a.stop_at, events_count: a.events_count, capacity: a.capacity, leakspeed: a.leakspeed, remediation: a.remediation,
    simulated: a.simulated, source: a.source, ctx: alertCtx(a),
    meta: (a.meta || []).map(m => ({ key: m.key, values: ctxValues(m.value) })),
    events: (a.events || []).slice(0, 100), eventsTotal: (a.events || []).length, decisions: (a.decisions || []).slice(0, 200), decisionsTotal: (a.decisions || []).length,
  };
}

/** Canonical address: one IP has many IPv6 spellings; ::ffff:a.b.c.d is the IPv4 a.b.c.d (as in CrowdSec). */
function canonIp(a) {
  if (!a.includes(':')) return a;
  try { a = new URL('http://[' + a + ']/').hostname.slice(1, -1); } catch { return a; }
  const m = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(a);
  if (!m) return a;
  const h = parseInt(m[1], 16), l = parseInt(m[2], 16);
  return [h >> 8, h & 255, l >> 8, l & 255].join('.');
}
/** 'ip[/mask]' -> [address, prefix length]. */
function splitCidr(s) {
  const [a, m] = String(s).split('/');
  if (m !== undefined) return [a.includes(':') && +m === 128 ? canonIp(a) : a, +m];
  const c = canonIp(a);
  return [c, c.includes(':') ? 128 : 32];
}
/** Vrai si la décision `v` (IP ou CIDR) couvre l'IP / la plage demandée `q`. IPv4 et IPv6. */
function covers(v, q) {
  if (!v || !q) return false;
  if (v === q) return true;
  const [va, vm] = splitCidr(v), [qa, qm] = splitCidr(q), tq = net.isIP(qa), tv = net.isIP(va);
  if (!tq || tv !== tq || vm > qm) return false;
  if (vm === (tv === 4 ? 32 : 128)) return va === qa;
  try { const bl = new net.BlockList(); bl.addSubnet(va, +vm, tv === 6 ? 'ipv6' : 'ipv4'); return bl.check(qa, tq === 6 ? 'ipv6' : 'ipv4'); } catch { return false; }
}

/**
 * Fiche IP : uniquement les décisions qui couvrent cette IP (le LAPI peut renvoyer des alertes « conteneur »,
 * ex. CAPI, avec des milliers d'autres décisions), et pays / AS lus sur une alerte dont la source est bien cette IP.
 * Si le LAPI ne connaît pas l'IP, repli sur une géolocalisation ipwho.is (mise en cache).
 */
async function ipInfo(ip) {
  ip = String(ip ?? '').trim();
  if (!isIpOrCidr(ip)) throw bad('IP invalide');
  const q = (ip.includes('/') ? 'range=' : 'ip=') + encodeURIComponent(ip);
  const [act, hist] = await Promise.allSettled([
    lapi(`/v1/alerts?${q}&has_active_decision=true&limit=100`),
    lapi(`/v1/alerts?${q}&limit=100`),
  ]);
  if (act.status === 'rejected') throw act.reason;           // unknown is not the same as "no active decision"
  const A = act.status === 'fulfilled' ? act.value || [] : [], H = hist.status === 'fulfilled' ? hist.value || [] : [];
  const srcIs = x => { const v = x.source?.ip || x.source?.value; return covers(v, ip) || (x.source?.range && covers(x.source.range, ip)); };

  const seen = new Set(), decisions = [];
  for (const x of A) for (const k of x.decisions || []) {
    if (k.simulated || String(k.duration).startsWith('-') || seen.has(k.id) || !covers(k.value, ip)) continue;
    seen.add(k.id);
    decisions.push({ id: k.id, value: k.value, type: k.type, scenario: k.scenario, origin: k.origin, duration: k.duration, at: x.created_at || x.start_at, ext: alertKind(x) !== 'local' ? 1 : 0 });
  }
  decisions.sort((a, b) => a.ext - b.ext || Date.parse(b.at) - Date.parse(a.at));

  const aseen = new Set();
  const alerts = [...H, ...A].filter(x => srcIs(x) && !aseen.has(x.id) && aseen.add(x.id))
    .map(x => ({ id: x.id, at: x.created_at || x.start_at, scenario: x.scenario, m: x.machine_id }))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 20);

  const own = [...H, ...A].filter(srcIs);
  const src = own.find(x => x.source?.cn || x.source?.as_name)?.source || own[0]?.source || {};
  const out = { ip, cn: src.cn, as: src.as_name, asn: src.as_number, range: src.range, decisions, alerts, geo: 'crowdsec' };
  if (C.GEOIP_LOOKUP && !out.cn && !out.as && !ip.includes('/')) {
    const g = await require('./geo').lookupIp(ip).catch(() => null);
    if (g) Object.assign(out, { cn: g.cc, as: g.as, asn: g.asn, geo: 'ipwho.is' });
  }
  return out;
}

/** Nouvelle connexion (URL / identifiants modifiés dans Paramètres) : oublie le jeton et recharge tout. */
function resetConnection() { conn.abort(new Error('LAPI connection changed')); conn = new AbortController(); token = null; exp = 0; loginP = null; AL.v++; DC.v++; AL.gone.clear(); AL.err = null; AL.map = null; AL.sorted = null; AL.t = AL.full = 0; AL.quick.clear(); DC.raw = null; DC.views = {}; DC.t = 0; health.ok = null; }

module.exports = { login, lapi, lapiDelete, alertCtx, resetConnection, lapiAlerts, alertsFor, alertsLatest, getData, startWarm, clearCache, isCapi, isExternal, alertKind, EXT_SCEN, nullIp, ban, unbanValue, deleteDecision, deleteAlert, getAlert, ipInfo, health };
