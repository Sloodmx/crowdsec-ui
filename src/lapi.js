'use strict';
// Client LAPI CrowdSec : authentification machine (login partagé), cache des données, état de santé.
const net = require('net');
const C = require('./config');
const {
  bad, isIpOrCidr, validDuration, durMs, cleanText, redact, isTooBroad,
  readLimited, safeFetch, parseCidr, unmapIp,
} = require('./util');

let token = null, exp = 0, loginP = null;
let conn = new AbortController();         // aborted when the connection settings change: a hung old LAPI must not hold back the new one
let epoch = 0;                            // bumped by resetConnection: in-flight answers from the old LAPI are ignored
const timeLimit = ms => AbortSignal.any([AbortSignal.timeout(ms), conn.signal]);
const health = { ok: null, at: 0, err: '', fetchMs: 0 };
const MAX_LAPI_BYTES = 128 * 1024 * 1024, LOGIN_MAX_BYTES = 1 * 1024 * 1024;

if (!C.MACHINE_ID || !C.MACHINE_PASSWORD) console.error('Configuration LAPI incomplète : MACHINE_ID et MACHINE_PASSWORD sont requis.');

const stale = () => { const e = bad('Connexion LAPI modifiée pendant la requête', 502); e.stale = true; return e; };
function lapiOrigin() { try { return new URL(C.LAPI_URL).origin; } catch { return 'LAPI'; } }
function netError(e, label) {
  if (e && e.status) return e;
  const timeout = e?.name === 'TimeoutError' || e?.name === 'AbortError' || /timeout|aborted/i.test(e?.message || '');
  const msg = `${label} : ${e?.cause?.code || e?.message || 'erreur réseau'}`;
  return bad(redact(msg).slice(0, 300), timeout ? 504 : 502);
}
function setHealthFail(e, ep) {
  if (ep !== epoch) return;
  Object.assign(health, { ok: false, at: Date.now(), err: redact(e?.message || String(e)).slice(0, 300) });
}

function login() {
  if (loginP) return loginP; // un seul login en vol, partagé entre requêtes concurrentes
  const ep = epoch;
  const p = loginP = (async () => {
    const origin = lapiOrigin();
    let r;
    try {
      r = await safeFetch(C.LAPI_URL + '/v1/watchers/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': C.UA },
        body: JSON.stringify({ machine_id: C.MACHINE_ID, password: C.MACHINE_PASSWORD, scenarios: [] }),
        redirect: 'error',
        signal: timeLimit(15000),
      });
    } catch (e) {
      if (ep !== epoch) throw stale();
      const err = netError(e, 'Login LAPI');
      err.lapiAuth = true; setHealthFail(err, ep); throw err;
    }
    if (ep !== epoch) { r.body?.cancel().catch(() => {}); throw stale(); }
    let t;
    try { t = await readLimited(r, LOGIN_MAX_BYTES); }
    catch (e) {
      if (ep !== epoch) throw stale();
      const err = netError(e, 'Lecture de la réponse de login LAPI');
      err.lapiAuth = true; setHealthFail(err, ep); throw err;
    }
    if (ep !== epoch) throw stale();
    if (!r.ok) {
      const e = bad(`Login LAPI refusé (${r.status}) sur ${origin} pour la machine "${C.MACHINE_ID || '?'}"` + (t ? ' - ' + redact(t.replace(/\s+/g, ' ').slice(0, 300)) : ''), 502);
      e.lapiAuth = true; setHealthFail(e, ep); throw e;
    }
    let j; try { j = JSON.parse(t); } catch {
      const e = bad(`Réponse de login LAPI illisible (${origin})`, 502);
      e.lapiAuth = true; setHealthFail(e, ep); throw e;
    }
    const tok = j && typeof j.token === 'string' ? j.token : '';
    const expRaw = j && typeof j.expire === 'number' ? j.expire : (j && typeof j.expire === 'string' ? Date.parse(j.expire) : NaN);
    if (!tok || !Number.isFinite(expRaw) || expRaw <= Date.now()) {
      const e = bad(`Réponse de login LAPI invalide (jeton ou expiration manquants) sur ${origin}`, 502);
      e.lapiAuth = true; setHealthFail(e, ep); throw e;
    }
    if (ep !== epoch) throw stale();
    token = tok;
    exp = expRaw - 60000;
    if (!Number.isFinite(exp) || exp <= Date.now()) exp = expRaw; // jeton court : rafraîchi juste avant l'expiration réelle
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
  })().finally(() => { if (loginP === p) loginP = null; });
  return p;
}

async function rawLapi(p, method, body, ms = 30000) {
  const ep = epoch;
  const path = String(p).split('?')[0];
  const dataPath = /^\/v1\/(?:alerts|decisions|allowlists)(?:\/|$)/.test(path);
  // Un corps vide n'est toléré que sur un DELETE ou un POST hors endpoints de données.
  const requireJson = method !== 'DELETE' && (method === 'GET' || dataPath);
  for (let i = 0; i < 2; i++) {
    if (ep !== epoch) throw stale();
    if (!token || Date.now() > exp) await login();
    if (ep !== epoch) throw stale();
    const usedToken = token;
    let r;
    try {
      r = await safeFetch(C.LAPI_URL + p, {
        method,
        headers: { Authorization: 'Bearer ' + usedToken, 'Content-Type': 'application/json', 'User-Agent': C.UA },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: timeLimit(ms),
      });
    } catch (e) {
      if (ep !== epoch) throw stale();
      throw netError(e, 'LAPI ' + method);
    }
    if (ep !== epoch) { r.body?.cancel().catch(() => {}); throw stale(); }
    if (r.status === 401) {
      r.body?.cancel().catch(() => {});
      if (token === usedToken) { token = null; exp = 0; } // concurrent 401: only clear the token that failed
      continue;
    }
    let t;
    try { t = await readLimited(r, MAX_LAPI_BYTES); }
    catch (e) {
      if (ep !== epoch) throw stale();
      if (!r.ok) { const er = bad('LAPI ' + r.status + ' : réponse illisible', 502); er.lapiStatus = r.status; throw er; }
      throw netError(e, 'Lecture de la réponse LAPI');
    }
    if (ep !== epoch) throw stale();
    if (!r.ok) {
      const e = bad('LAPI ' + r.status + ': ' + redact(t.slice(0, 500)), 502);
      e.lapiStatus = r.status; throw e;
    }
    if (!t.trim()) {
      if (requireJson && !(r.status === 204 || r.status === 205)) throw bad('Réponse LAPI illisible (corps vide)', 502);
      if (method === 'DELETE' || method === 'POST') return null;
      throw bad('Réponse LAPI illisible (corps vide)', 502);
    }
    let j;
    try { j = JSON.parse(t); } catch { throw bad('Réponse LAPI illisible (JSON invalide)', 502); }
    if (!j || typeof j !== 'object') throw bad('Réponse LAPI illisible (objet JSON attendu)', 502);
    return j;
  }
  const e = bad('Authentification LAPI échouée', 502); e.lapiAuth = true; throw e;
}

async function lapi(p, method = 'GET', body, ms) {
  const ep = epoch;
  try {
    const r = await rawLapi(p, method, body, ms);
    if (ep !== epoch) throw stale();
    Object.assign(health, { ok: true, at: Date.now(), err: '' });
    return r;
  } catch (e) {
    if (ep === epoch) {
      const reachable = e.lapiStatus && e.lapiStatus < 500 && e.lapiStatus !== 403;
      Object.assign(health, reachable ? { ok: true, at: Date.now() } : { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) });
    }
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
// Préfixes explicites uniquement : une raison de ban manuel (« manual ban: blocklist… ») reste locale.
const EXT_SCEN = /^(?:external(?:$|[^a-z0-9])|import\b|lists?[:_]|blocklist-import\b)/i;
const BULK = 50;
/** Source sans IP réelle (alertes « conteneur » des outils d'import : 0.0.0.0, 0.0.0.0/0, vide). */
const nullIp = v => !v || /^0\.0\.0\.0(\/0)?$/.test(v) || v === '::' || v === '::/0';
const decisionsOf = x => (Array.isArray(x?.decisions) ? x.decisions.filter(d => d && typeof d === 'object') : []);
const eventsOf = x => (Array.isArray(x?.events) ? x.events : []);
const metaOf = x => (Array.isArray(x?.meta) ? x.meta : []);
function alertKind(x) {
  if (!x || typeof x !== 'object') return 'local';
  const ds = decisionsOf(x), sc = typeof x.scenario === 'string' ? x.scenario : '';
  // Les alertes de la liste communautaire (CAPI) sont reconnues avant les tests « externes ».
  if (/^update\s*:/i.test(sc)) return 'capi';
  if (sc === 'CAPI' || (ds.length && ds.every(d => d.origin === 'CAPI'))) return 'capi';
  if (nullIp(x.source?.value || x.source?.ip) && ds.length) return 'ext';
  const scope = typeof x.source?.scope === 'string' ? x.source.scope : '';
  if (/^lists/i.test(scope) || ds.length >= BULK || EXT_SCEN.test(sc) ||
      ds.some(d => EXT_ORIGINS.has(d.origin) || EXT_SCEN.test(typeof d.scenario === 'string' ? d.scenario : ''))) return 'ext';
  return 'local';
}
function decisionKind(k, ak) {
  if (!k || typeof k !== 'object') return 'local';
  if (ak === 'capi' || k.origin === 'CAPI') return 'capi';
  if (ak === 'ext' || EXT_ORIGINS.has(k.origin) || EXT_SCEN.test(typeof k.scenario === 'string' ? k.scenario : '')) return 'ext';
  return 'local';
}
/** Compatibilité : vrai pour tout ce qui n'est pas une alerte locale (CAPI ou external). */
const isCapi = x => alertKind(x) !== 'local';

/* ---------- Pagination des alertes LAPI ----------
 * L'API CrowdSec ne lit pas de paramètre `offset` (il est rejeté comme filtre inconnu) : `limit`,
 * `sort=ASC|DESC` et les bornes temporelles `since`/`until` (durées relatives à maintenant, sur start_at)
 * sont les seuls leviers. On découpe donc l'intervalle demandé en fenêtres temporelles disjointes
 * (avec un léger chevauchement pour absorber la dérive d'horloge entre requêtes) et on affine tant
 * qu'une fenêtre renvoie exactement `limit` éléments. Les alertes sont dédupliquées par id.
 */
const PAGE = 5000, MAX_HISTORY_MS = 4000 * 864e5, MAX_ALERTS_PAGED = 500000, MAX_REQUESTS_PAGED = 500;
const WIN_OVERLAP_MS = 30000;              // marge pour la latence / dérive d'horloge entre requêtes
function parseDurMs(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim(); if (!s) return null;
  const re = /(\d+(?:\.\d+)?)(ns|us|µs|ms|s|m|h|d)/gy;
  const mul = { ns: 1e-6, us: 1e-3, 'µs': 1e-3, ms: 1, s: 1e3, m: 6e4, h: 36e5, d: 864e5 };
  let total = 0, m, pos = 0;
  while ((m = re.exec(s))) { total += Number(m[1]) * mul[m[2]]; pos = re.lastIndex; if (!Number.isFinite(total)) return null; }
  return pos === s.length && pos > 0 ? total : null;
}
const capError = (what) => { const e = bad(`Réponse LAPI tronquée : ${what}`, 502); e.truncated = true; return e; };
async function lapiAlerts(params, ms, opts = {}) {
  const pageLimit = Math.min(Math.max(Number(opts.limit) || PAGE, 1), PAGE);
  const query = new URLSearchParams(params || '');
  const origSince = query.get('since'), origUntil = query.get('until');
  for (const k of ['scope', 'limit', 'sort', 'since', 'until']) query.delete(k);
  const baseQS = query.toString();
  const now0 = Date.now();
  const sinceMs = origSince != null ? parseDurMs(origSince) : null;
  const untilMs = origUntil != null ? parseDurMs(origUntil) : null;
  const lo = origSince != null && sinceMs == null ? now0 - MAX_HISTORY_MS : sinceMs != null ? now0 - sinceMs : now0 - MAX_HISTORY_MS;
  const hi = origUntil != null && untilMs == null ? null : untilMs != null ? now0 - untilMs : null;
  let requests = 0, totalOut = 0;

  async function fetchWindow(scope, a, b, limit) {
    if (++requests > MAX_REQUESTS_PAGED) throw capError('trop de requêtes de pagination');
    const q = new URLSearchParams(baseQS);
    q.set('scope', scope);
    q.set('limit', String(limit));
    q.set('sort', 'ASC');
    // Durées calculées par rapport à l'instant de CETTE requête : la fenêtre reste calée sur l'horloge du serveur
    // même si la pagination dure plusieurs minutes (sinon chaque requête décalerait la borne de son temps d'attente).
    const tnow = Date.now();
    q.set('since', `${Math.max(0, Math.round(tnow - a))}ms`);
    if (b != null) q.set('until', `${Math.max(0, Math.round(tnow - b))}ms`);
    const raw = await lapi('/v1/alerts?' + q.toString(), 'GET', undefined, ms);
    if (!Array.isArray(raw)) throw bad("Réponse LAPI inattendue (liste d'alertes attendue)", 502);
    return raw;
  }
  async function collectScope(scope) {
    const out = [], seen = new Set();
    const push = raw => {
      for (const x of raw) {
        if (!x || typeof x !== 'object') continue;
        const k = x.id ?? ((x.source?.value || x.source?.ip || '') + '|' + (x.created_at || x.start_at || ''));
        if (seen.has(k)) continue;
        seen.add(k); out.push(x);
        if (++totalOut > MAX_ALERTS_PAGED) throw capError('plafond de sécurité atteint');
      }
    };
    const stack = [[lo, hi, 0]];
    while (stack.length) {
      const [a, b, depth] = stack.pop();
      if (b != null && b < a) continue;
      let raw = await fetchWindow(scope, a, b, pageLimit);
      if (raw.length > pageLimit) { push(raw); continue; }       // LAPI a ignoré `limit` et renvoyé la fenêtre entière
      if (raw.length < pageLimit) { push(raw); continue; }
      // Fenêtre pleine : soit elle contient exactement `limit` éléments, soit elle est tronquée.
      // On la coupe en deux, sauf si elle est devenue trop étroite : on demande alors tout (limit=0).
      const tooNarrow = b != null ? b - a <= 2 * WIN_OVERLAP_MS : a > now0 - 2 * WIN_OVERLAP_MS;
      if (tooNarrow || depth >= 48) {
        raw = await fetchWindow(scope, a, b, 0);
        push(raw);
        continue;
      }
      if (b != null) {
        const mid = (a + b) / 2;
        // [mid-chevauchement, b] puis [a, mid+chevauchement] : les doublons sont éliminés par `seen`.
        stack.push([Math.max(a, mid - WIN_OVERLAP_MS), b, depth + 1]);
        stack.push([a, Math.min(b, mid + WIN_OVERLAP_MS), depth + 1]);
      } else {
        const split = (a + Math.max(a, now0)) / 2;
        // Borne haute infinie : on coupe entre a et maintenant ; la moitié haute reste sans borne haute.
        stack.push([Math.max(a, split - WIN_OVERLAP_MS), null, depth + 1]);
        stack.push([a, split + WIN_OVERLAP_MS, depth + 1]);
      }
    }
    return out;
  }
  const [r4, r6] = await Promise.allSettled([collectScope('Ip'), collectScope('Range')]);
  // Half an answer must not pass for the whole set: callers replace their cache (or advance their cursor) with it.
  if (r4.status === 'rejected') throw r4.reason;
  if (r6.status === 'rejected') throw r6.reason;
  const all = [...r4.value, ...r6.value], seen = new Set();
  const res = all.filter(x => {
    const k = x.id ?? ((x.source?.value || '') + '|' + (x.created_at || x.start_at || ''));
    if (seen.has(k)) return false; seen.add(k); return true;
  });
  Object.defineProperty(res, 'truncated', { value: false, enumerable: false });
  return res;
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
  for (const m of metaOf(x)) if (m && typeof m === 'object') add(m.key, m.value);
  const evs = eventsOf(x);
  for (const e of evs.slice(0, 100)) {
    const ms = e && Array.isArray(e.meta) ? e.meta : [];
    for (const m of ms) if (m && typeof m === 'object') add(m.key, m.value);
  }
  const top = f => [...(acc[f]?.entries() || [])].sort((a, b) => b[1] - a[1]).map(([v]) => v);
  const out = {};
  for (const f of Object.keys(CTX_KEYS)) { const l = top(f); if (!l.length) continue; out[f] = l[0]; if (l.length > 1 && (f === 'tg' || f === 'uri')) out[f + 's'] = l.slice(0, 8); }
  // Cible : domaine visé, sinon service (ssh, http…), sinon déduite du nom du scénario (« http-probing » -> http).
  if (!out.tg) { const sc = String(x.scenario || '').split('/')[1] || ''; out.tg = out.svc || (/^[a-z0-9]+-/i.test(sc) ? sc.split('-')[0] : ''); if (out.tg) out.tgi = 1; }
  // Type : WAF (AppSec / virtual patching) ou journaux.
  out.kd = /appsec|vpatch|waf/i.test(x.scenario || '') || /appsec/i.test(out.lt || '') ? 'waf' : 'log';
  out.evn = evs.length;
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
function purgeGone(now = Date.now()) { for (const [id, t] of AL.gone) if (now - t >= GONE_MS) AL.gone.delete(id); }
const DC = { raw: null, t: 0, p: null, views: {}, ok: false, ms: 0, err: null, v: 0 };
/** lapiAlerts, asked again if cache `c` was changed meanwhile (3 times at most). */
async function freshAlerts(c, params, ms) {
  const ep = epoch;
  for (let i = 0; ; i++) {
    const v = c.v;
    try {
      const raw = await lapiAlerts(params, ms);
      if (ep !== epoch) throw stale();
      if (v === c.v || i >= 3) return raw;
    } catch (e) {
      if (ep !== epoch) throw stale();
      if (v === c.v || i >= 3) throw e;
    }
  }
}
let lastUse = 0;
const hasIpX = x => !nullIp(x.source?.value || x.source?.ip);
const akey = x => x.id ?? ((x.source?.value || '') + '|' + (x.created_at || x.start_at || ''));
/** Alerte brute -> forme compacte (null si CAPI ou import sans IP). */
function compactAlert(x) {
  const k = alertKind(x);
  if (k === 'capi' || (k === 'ext' && !hasIpX(x))) return null;
  const ds = decisionsOf(x);
  return {
    m: x.machine_id, msg: x.message, sim: x.simulated, org: ds[0]?.origin, id: x.id, at: x.created_at || x.start_at,
    scenario: x.scenario, n: x.events_count, ip: x.source?.ip || x.source?.value, cn: x.source?.cn, as: x.source?.as_name,
    lat: x.source?.latitude, lon: x.source?.longitude, dec: ds.length, ext: k === 'ext' ? 1 : 0,
    rg: x.source?.range || '', ...alertCtx(x),
  };
}
const toPairs = arr => {
  const out = [];
  for (const x of Array.isArray(arr) ? arr : []) {
    if (!x || typeof x !== 'object') continue;
    try {
      if (isGone(x.id)) continue;
      const c = compactAlert(x);
      if (c) out.push([akey(x), c]);
    } catch { /* alerte malformée ignorée : elle ne doit pas faire échouer tout le cache */ }
  }
  return out;
};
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
  const ep = epoch;
  const p = AL.p = (async () => {
    const t0 = Date.now();
    try {
      const raw = await freshAlerts(AL, '', BG_MS);         // tout l'historique du LAPI (période « Tout »)
      if (ep !== epoch) throw stale();
      AL.map = new Map(toPairs(raw)); AL.sorted = null; AL.t = AL.full = Date.now(); AL.ok = true; AL.err = null; AL.quick.clear();
      health.fetchMs = Date.now() - t0;
    } catch (e) {
      if (ep !== epoch) throw e;
      AL.err = e; if (!AL.map) throw e; AL.full = Date.now() - FULL_MS + FULL_RETRY_MS; // retried later, incremental refreshes go on meanwhile
    }
  })().finally(() => { if (AL.p === p) AL.p = null; });
  return p;
}
/** Ajoute seulement les alertes récentes depuis le dernier passage (+ 15 min de marge : le LAPI filtre sur le début de l'alerte). */
function alertsInc() {
  if (AL.inc || AL.p || !AL.map) return AL.inc || AL.p;
  const ep = epoch;
  const p = AL.inc = (async () => {
    const since = AL.t, mins = Math.ceil((Date.now() - since) / 60000) + 15;
    try {
      const raw = await freshAlerts(AL, `since=${mins}m`);
      if (ep !== epoch) return;
      if (!AL.map) return;
      for (const [k, a] of toPairs(raw)) AL.map.set(k, a);
      pruneOld(); AL.sorted = null; AL.t = Date.now(); AL.ok = true; AL.err = null;
    } catch (e) { if (ep === epoch) AL.err = e; }
  })().finally(() => { if (AL.inc === p) AL.inc = null; });
  return p;
}
/** Alertes de la période h (compactes, plus récentes d'abord). */
async function alertsFor(h) {
  if (!AL.map) {
    const ep = epoch;
    const full = alertsFull();
    full.catch(() => {});                                   // may fail after the quick answer was returned: must not be an unhandled rejection (process exit)
    // Démarrage à froid : une période courte répond sans attendre la base de 30 jours.
    if (h > 0 && h <= 48) {
      const q = AL.quick.get(h);
      if (q && Date.now() - q.t < INC_MS) return q.list;
      try {
        const list = toPairs(await freshAlerts(AL, `since=${h}h`)).map(p => p[1]).sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
        if (ep !== epoch) throw stale();
        if (!AL.map) { AL.quick.set(h, { t: Date.now(), list }); return list; }
      } catch (e) { if (ep === epoch && !AL.map) throw e; if (ep !== epoch) throw stale(); }
    } else await full;
    if (!AL.map) throw AL.err || new Error('LAPI indisponible');
  } else if (Date.now() - AL.full > FULL_MS) alertsFull().catch(() => {});
  else if (Date.now() - AL.t > INC_MS) alertsInc().catch(() => {});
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
  const ep = epoch;
  const p = DC.p = (async () => {
    const t0 = Date.now();
    try {
      const raw = await freshAlerts(DC, 'has_active_decision=true', BG_MS);
      if (ep !== epoch) throw stale();
      const arr = Array.isArray(raw) ? raw : [];
      // `since` filters on the start of an alert: one that built up for longer than the incremental margin
      // (slow brute force) only comes through here until the next full reload.
      if (AL.map) {
        const from = AL.full - FULL_MS;
        for (const [k, a] of toPairs(arr)) if (!AL.map.has(k) && Date.parse(a.at) > from) { AL.map.set(k, a); AL.sorted = null; }
      }
      DC.raw = arr.map(x => {
        if (!x || typeof x !== 'object') return null;
        const src = x.source && typeof x.source === 'object' ? { value: x.source.value, ip: x.source.ip, cn: x.source.cn, as_name: x.source.as_name, latitude: x.source.latitude, longitude: x.source.longitude } : null;
        return {
          id: x.id, k: alertKind(x), at: x.created_at || x.start_at, src,
          decisions: decisionsOf(x).map(k => ({ id: k.id, value: k.value, type: k.type, scenario: k.scenario, origin: k.origin, duration: k.duration, simulated: k.simulated })),
        };
      }).filter(Boolean);
      DC.views = {}; DC.t = Date.now(); DC.ok = true; DC.err = null; DC.ms = Date.now() - t0;
    } catch (e) { if (ep === epoch) DC.err = e; if (!DC.raw || ep !== epoch) throw e; }
  })().finally(() => { if (DC.p === p) DC.p = null; });
  return p;
}
function decView(ext) {
  const key = ext ? 'e' : 'p';
  if (DC.views[key]) return DC.views[key];
  const decisions = [], hidden = { n: 0, origins: {} };
  let truncated = false;
  for (const x of DC.raw || []) {
    const ak = x.k, ds = Array.isArray(x.decisions) ? x.decisions : [];
    const src = nullIp(x.src?.value || x.src?.ip) || (ak !== 'local' && ds.length >= BULK) ? {} : (x.src || {});
    for (const k of ds) {
      if (!k || typeof k !== 'object') continue;
      if (k.simulated || String(k.duration).startsWith('-')) continue;
      const dk = decisionKind(k, ak);
      if (dk === 'capi') continue;
      if (dk === 'ext' && !ext) { hidden.n++; const o = k.origin || '?'; hidden.origins[o] = (hidden.origins[o] || 0) + 1; continue; }
      if (decisions.length >= MAX_DECISIONS) { truncated = true; continue; }
      const d = { id: k.id, value: k.value, type: k.type, scenario: k.scenario, origin: k.origin, duration: k.duration, at: x.at, cn: src.cn, as: src.as_name, lat: src.latitude, lon: src.longitude, ext: dk === 'ext' ? 1 : 0 };
      if (k.pending === true) d.pending = true;
      decisions.push(d);
    }
  }
  return (DC.views[key] = { decisions, hidden, truncated });
}
/** Nombre total d'IP / plages bannies, toutes origines (locales, blocklists externes, communauté CAPI). */
function banTotals() {
  if (DC.views.tot) return DC.views.tot;
  const S = { local: new Set(), ext: new Set(), capi: new Set() };
  for (const x of DC.raw || []) for (const k of Array.isArray(x.decisions) ? x.decisions : []) {
    if (!k || typeof k !== 'object' || k.simulated || String(k.duration).startsWith('-') || !k.value) continue;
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
  const ep = epoch;
  syncT = setTimeout(() => {
    syncT = null;
    if (ep !== epoch) return;
    decRefresh().catch(() => {});
    if (AL.map) alertsInc().catch(() => {});
  }, ms);
  syncT.unref?.();
}
/** Compatibilité : les modules qui modifient le LAPI (allowlists, blocklists) demandent une resynchronisation. */
const clearCache = () => { DC.v++; DC.t = 0; resyncSoon(200); };
function patchDecisions(pred) {
  DC.v++;
  if (!DC.raw) return;
  for (const x of DC.raw) x.decisions = (Array.isArray(x.decisions) ? x.decisions : []).filter(k => !pred(k, x));
  DC.raw = DC.raw.filter(x => x.decisions.length); DC.views = {};
}

/** Préchauffe la base au démarrage puis la tient à jour tant que l'interface est utilisée. */
let warmStarted = false, warmInit = null, warmInt = null;
function startWarm() {
  if (warmStarted) return;
  warmStarted = true;
  warmInit = setTimeout(() => { warmInit = null; purgeGone(); alertsFull().catch(() => {}); decRefresh().catch(() => {}); }, 1500);
  warmInit.unref?.();
  warmInt = setInterval(() => {
    purgeGone();
    if (Date.now() - lastUse > IDLE_MS) return;            // personne ne regarde : pas de charge inutile sur le LAPI
    if (!AL.map || Date.now() - AL.full > FULL_MS) alertsFull().catch(() => {}); else if (Date.now() - AL.t > INC_MS) alertsInc().catch(() => {});
    if (Date.now() - DC.t > DEC_MS) decRefresh().catch(() => {});
  }, 10000);
  warmInt.unref?.();
}
function stopWarm() {
  if (warmInit) { clearTimeout(warmInit); warmInit = null; }
  if (warmInt) { clearInterval(warmInt); warmInt = null; }
  warmStarted = false;
}

async function ban(b = {}, requester) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw bad('Paramètres invalides');
  const { ip, duration = '24h', reason = 'ban manuel (web-ui)', type = 'ban', force = false } = b;
  if (typeof ip !== 'string' || typeof duration !== 'string' || typeof reason !== 'string' || typeof type !== 'string') throw bad('Paramètres invalides');
  const addr = ip.trim(), dur = duration.trim(), kind = type.trim();
  if (!isIpOrCidr(addr)) throw bad('IP ou CIDR invalide');
  if (isTooBroad(addr)) throw bad('Ban refusé : plage trop large (minimum /8 en IPv4, /32 en IPv6)');
  // Anti auto-ban : refuse de bannir l'IP (ou une plage contenant l'IP) depuis laquelle l'admin se connecte.
  const forced = force === true; // strictement booléen true : "false" ou 1 ne contournent pas le contrôle
  if (!forced && requester && covers(addr, requester)) { const e = bad('Ban refusé : cette IP ou plage contient votre propre adresse (' + requester + ')', 409); e.code = 'SELF_BAN'; throw e; }
  if (!validDuration(dur)) throw bad('Durée invalide (ex : 4h, 7d, max 3650d)');
  if (!['ban', 'captcha', 'throttle'].includes(kind)) throw bad('Type invalide');
  const why = cleanText(reason, 120) || 'ban manuel (web-ui)';
  const now = new Date().toISOString(), scope = addr.includes('/') ? 'Range' : 'Ip', sc = 'manual ban: ' + why;
  await lapi('/v1/alerts', 'POST', [{
    scenario: sc, scenario_hash: '', scenario_version: '', message: 'ban manuel via web-ui', events_count: 1, start_at: now, stop_at: now,
    capacity: 0, leakspeed: '0', simulated: false, events: [], source: { scope, value: addr },
    // Go duration: CrowdSec 1.6 rejects the "d" unit here.
    decisions: [{ duration: dur.endsWith('d') ? durMs(dur) / 36e5 + 'h' : dur, origin: 'cscli', scenario: sc, scope, type: kind, value: addr }],
  }]);
  // Visible tout de suite : décision provisoire jusqu'à la resynchronisation (quelques secondes).
  // Pas d'id inventé : `pending: true` et id null signalent au frontend une décision non encore confirmée par le LAPI.
  DC.v++;
  if (DC.raw) { DC.raw.unshift({ id: null, k: 'local', at: now, src: { value: addr }, decisions: [{ id: null, pending: true, value: addr, type: kind, scenario: sc, origin: 'cscli', duration: dur }] }); DC.views = {}; }
  resyncSoon(300);
  return { ip: addr, duration: dur, type: kind, reason: why };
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
  const r = await lapi('/v1/alerts/' + encodeURIComponent(id));
  let a;
  if (Array.isArray(r)) {
    if (!r.length) throw bad('Alerte introuvable', 404);
    if (r.length !== 1 || !r[0] || typeof r[0] !== 'object' || Array.isArray(r[0])) throw bad('Réponse LAPI inattendue pour l\'alerte', 502);
    a = r[0];
  } else if (r && typeof r === 'object') a = r;
  else throw bad('Réponse LAPI inattendue pour l\'alerte', 502);
  if (a.id == null) throw bad('Alerte introuvable', 404);
  const metas = metaOf(a), evs = eventsOf(a), ds = decisionsOf(a);
  return {
    id: a.id, scenario: a.scenario, scenario_version: a.scenario_version, message: a.message, machine: a.machine_id, at: a.created_at || a.start_at,
    start_at: a.start_at, stop_at: a.stop_at, events_count: a.events_count, capacity: a.capacity, leakspeed: a.leakspeed, remediation: a.remediation,
    simulated: a.simulated, source: a.source, ctx: alertCtx(a),
    meta: metas.filter(m => m && typeof m === 'object').map(m => ({ key: m.key, values: ctxValues(m.value) })),
    events: evs.slice(0, 100), eventsTotal: evs.length, decisions: ds.slice(0, 200), decisionsTotal: ds.length,
  };
}

/** Canonical address: one IP has many IPv6 spellings; ::ffff:a.b.c.d is the IPv4 a.b.c.d (as in CrowdSec). */
function canonIp(a) {
  if (typeof a !== 'string') return a;
  if (!a.includes(':')) return a;
  try { a = new URL('http://[' + a + ']/').hostname.slice(1, -1); } catch { return a; }
  const m = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(a);
  if (!m) return a;
  const h = parseInt(m[1], 16), l = parseInt(m[2], 16);
  return [h >> 8, h & 255, l >> 8, l & 255].join('.');
}
/** 'ip[/mask]' -> [address, prefix length] (IPv4-mapped IPv6 ramené à son IPv4 et masque ajusté). */
function splitCidr(s) {
  const p = parseCidr(s);
  if (!p) return null;
  let { a, m, t } = p;
  if (t === 6) {
    const v4 = unmapIp(a);
    if (v4 && (m === null || m >= 96)) { a = v4; m = m === null ? 32 : m - 96; t = 4; }
  }
  if (m === null) m = t === 4 ? 32 : 128;
  return [canonIp(a), m];
}
/** Vrai si la décision `v` (IP ou CIDR) couvre l'IP / la plage demandée `q`. IPv4 et IPv6. */
function covers(v, q) {
  if (!v || !q) return false;
  if (v === q) return true;
  const vv = splitCidr(v), qq = splitCidr(q);
  if (!vv || !qq) return false;
  const [va, vm] = vv, [qa, qm] = qq, tq = net.isIP(qa), tv = net.isIP(va);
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
  const asList = p => lapi(p).then(v => { if (!Array.isArray(v)) throw bad("Réponse LAPI inattendue (liste d'alertes attendue)", 502); return v; });
  const [act, hist] = await Promise.allSettled([
    asList(`/v1/alerts?${q}&has_active_decision=true&limit=100`),
    asList(`/v1/alerts?${q}&limit=100`),
  ]);
  if (act.status === 'rejected' && hist.status === 'rejected') throw act.reason || hist.reason;
  const decisionsOk = act.status === 'fulfilled', alertsOk = hist.status === 'fulfilled';
  const A = decisionsOk ? act.value : [], H = alertsOk ? hist.value : [];
  const srcIs = x => { if (!x || typeof x !== 'object') return false; const s = x.source; if (!s || typeof s !== 'object') return false; const v = s.ip || s.value; return covers(v, ip) || (s.range && covers(s.range, ip)); };

  const seen = new Set(), decisions = [];
  for (const x of A) {
    if (!x || typeof x !== 'object') continue;
    for (const k of decisionsOf(x)) {
      if (k.simulated || String(k.duration).startsWith('-') || !covers(k.value, ip)) continue;
      if (k.id != null) { if (seen.has(k.id)) continue; seen.add(k.id); }
      decisions.push({ id: k.id, value: k.value, type: k.type, scenario: k.scenario, origin: k.origin, duration: k.duration, at: x.created_at || x.start_at, ext: alertKind(x) !== 'local' ? 1 : 0 });
    }
  }
  decisions.sort((a, b) => a.ext - b.ext || Date.parse(b.at) - Date.parse(a.at));

  const aseen = new Set();
  const alerts = [...H, ...A].filter(x => {
    if (!srcIs(x)) return false;
    if (x.id != null) { if (aseen.has(x.id)) return false; aseen.add(x.id); }
    return true;
  }).map(x => ({ id: x.id, at: x.created_at || x.start_at, scenario: x.scenario, m: x.machine_id }))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 20);

  const own = [...H, ...A].filter(srcIs);
  const src = own.find(x => x.source?.cn || x.source?.as_name)?.source || own[0]?.source || {};
  const decisionsTruncated = decisionsOk && A.length >= 100;
  const alertsTruncated = alertsOk && H.length >= 100;
  const out = { ip, cn: src.cn, as: src.as_name, asn: src.as_number, range: src.range, decisions, alerts, geo: 'crowdsec', decisionsOk, alertsOk, truncated: decisionsTruncated || alertsTruncated, decisionsTruncated, alertsTruncated };
  if (C.GEOIP_LOOKUP && !out.cn && !out.as && !ip.includes('/')) {
    const g = await require('./geo').lookupIp(ip).catch(() => null);
    if (g) Object.assign(out, { cn: g.cc, as: g.as, asn: g.asn, geo: 'ipwho.is' });
  }
  return out;
}

/** Nouvelle connexion (URL / identifiants modifiés dans Paramètres) : oublie le jeton et recharge tout. */
function resetConnection() {
  epoch++;
  conn.abort(new Error('LAPI connection changed'));
  conn = new AbortController();
  token = null; exp = 0; loginP = null;
  AL.v++; DC.v++;
  AL.gone.clear(); AL.err = null; AL.map = null; AL.sorted = null; AL.t = AL.full = 0; AL.quick.clear();
  AL.p = null; AL.inc = null;
  DC.raw = null; DC.views = {}; DC.t = 0; DC.p = null; DC.ok = false; DC.err = null; DC.ms = 0;
  if (syncT) { clearTimeout(syncT); syncT = null; }
  Object.assign(health, { ok: null, at: 0, err: '', fetchMs: 0 });
}

module.exports = { login, lapi, lapiDelete, alertCtx, resetConnection, lapiAlerts, alertsFor, alertsLatest, getData, startWarm, stopWarm, clearCache, isCapi, isExternal, alertKind, decisionKind, EXT_SCEN, nullIp, ban, unbanValue, deleteDecision, deleteAlert, getAlert, ipInfo, covers, health };
