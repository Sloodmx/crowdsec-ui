'use strict';
// Client LAPI CrowdSec : authentification machine (login partagé), cache des données, état de santé.
const net = require('net');
const C = require('./config');
const { bad, isIpOrCidr, validDuration, cleanText, redact, isTooBroad } = require('./util');

let token = null, exp = 0, loginP = null;
const health = { ok: null, at: 0, err: '', fetchMs: 0 };

if (!C.MACHINE_ID || !C.MACHINE_PASSWORD) console.error('Configuration LAPI incomplète : MACHINE_ID et MACHINE_PASSWORD sont requis.');

function login() {
  if (loginP) return loginP; // un seul login en vol, partagé entre requêtes concurrentes
  loginP = (async () => {
    const r = await fetch(C.LAPI_URL + '/v1/watchers/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': C.UA },
      body: JSON.stringify({ machine_id: C.MACHINE_ID, password: C.MACHINE_PASSWORD, scenarios: [] }),
      signal: AbortSignal.timeout(15000),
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
  })().finally(() => { loginP = null; });
  return loginP;
}

async function rawLapi(p, method, body) {
  for (let i = 0; i < 2; i++) {
    if (!token || Date.now() > exp) await login();
    const r = await fetch(C.LAPI_URL + p, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'User-Agent': C.UA },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30000),
    });
    if (r.status === 401) { token = null; continue; }
    const t = await r.text();
    if (!r.ok) { const e = new Error('LAPI ' + r.status + ': ' + t.slice(0, 500)); e.lapiStatus = r.status; e.status = 502; throw e; }
    try { return JSON.parse(t); } catch { return null; }
  }
  const e = new Error('Auth LAPI échouée'); e.lapiAuth = true; throw e;
}

async function lapi(p, method = 'GET', body) {
  try {
    const r = await rawLapi(p, method, body);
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

async function lapiAlerts(params) {
  const [r4, r6] = await Promise.allSettled([
    lapi(`/v1/alerts?${params}&scope=Ip&limit=5000`),
    lapi(`/v1/alerts?${params}&scope=Range&limit=5000`),
  ]);
  if (r4.status === 'rejected' && r6.status === 'rejected') throw r4.reason;
  const all = [...(r4.status === 'fulfilled' ? r4.value || [] : []), ...(r6.status === 'fulfilled' ? r6.value || [] : [])];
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
 * Cache serveur « toujours chaud ».
 * Le LAPI renvoie chaque alerte avec TOUTES ses décisions : une alerte d'import de blocklist peut en contenir
 * des dizaines de milliers, ce qui rend chaque appel lent (plusieurs secondes sur un Raspberry Pi).
 * - Un seul appel LAPI par période (h) alimente à la fois la vue normale et la vue « external blocklists ».
 * - Les données sont rafraîchies en arrière-plan tant qu'un client les a demandées dans les 10 dernières minutes.
 * - Une requête HTTP reçoit toujours la dernière version en mémoire (jusqu'à 15 min) sans attendre le LAPI.
 */
const FRESH_MS = 20000, MAX_STALE_MS = 15 * 60000, WARM_MS = 60000, IDLE_MS = 10 * 60000;
let cache = {};               // "48" | "48e" -> { t, v }
const used = new Map();       // h -> { plain, ext } : dernier usage
const inflight = {};          // h -> Promise<{ [key]: v }>
const clearCache = () => { cache = {}; };

function build(ar, dr, ext) {
  const alertsOk = ar.status === 'fulfilled', decisionsOk = dr.status === 'fulfilled';
  if (!alertsOk && !decisionsOk) throw ar.reason;
  const a = alertsOk ? ar.value : [], d = decisionsOk ? dr.value : [];
  const hasIp = x => !nullIp(x.source?.value || x.source?.ip);
  const alerts = [];
  for (const x of a) {
    const k = alertKind(x);
    if (k === 'capi' || (k === 'ext' && (!ext || !hasIp(x)))) continue;
    alerts.push({
      m: x.machine_id, msg: x.message, sim: x.simulated, org: (x.decisions || [])[0]?.origin, id: x.id, at: x.created_at || x.start_at,
      scenario: x.scenario, n: x.events_count, ip: x.source?.ip || x.source?.value, cn: x.source?.cn, as: x.source?.as_name,
      lat: x.source?.latitude, lon: x.source?.longitude, dec: (x.decisions || []).length, ext: k === 'ext' ? 1 : 0,
      rg: x.source?.range || '', ...alertCtx(x),
    });
  }
  const decisions = [];
  const hidden = { n: 0, origins: {} };
  let truncated = false;
  for (const x of d) {
    const ak = alertKind(x);
    const src = nullIp(x.source?.value || x.source?.ip) || (ak !== 'local' && (x.decisions || []).length >= BULK) ? {} : (x.source || {});
    const at = x.created_at || x.start_at;
    for (const k of x.decisions || []) {
      if (k.simulated || String(k.duration).startsWith('-')) continue;
      const dk = decisionKind(k, ak);
      if (dk === 'capi') continue;
      if (dk === 'ext' && !ext) { hidden.n++; const o = k.origin || '?'; hidden.origins[o] = (hidden.origins[o] || 0) + 1; continue; }
      if (decisions.length >= MAX_DECISIONS) { truncated = true; continue; }
      decisions.push({ id: k.id, value: k.value, type: k.type, scenario: k.scenario, origin: k.origin, duration: k.duration, at, cn: src.cn, as: src.as_name, lat: src.latitude, lon: src.longitude, ext: dk === 'ext' ? 1 : 0 });
    }
  }
  return { alerts, decisions, alertsOk, decisionsOk, truncated, hidden, ext: !!ext, at: Date.now() };
}

function refresh(h) {
  if (inflight[h]) return inflight[h];
  inflight[h] = (async () => {
    const t0 = Date.now();
    const [ar, dr] = await Promise.allSettled([lapiAlerts(`since=${h}h`), lapiAlerts('has_active_decision=true')]);
    if (ar.status === 'rejected' && dr.status === 'rejected') throw ar.reason;
    const ms = Date.now() - t0;
    health.fetchMs = ms;
    const u = used.get(h) || {}, out = {};
    for (const ext of [false, true]) {
      const key = h + (ext ? 'e' : '');
      if (ext && !(u.ext && Date.now() - u.ext < IDLE_MS)) continue;   // vue external construite seulement si utilisée
      if (!ext && !(u.plain && Date.now() - u.plain < IDLE_MS) && u.ext) continue;
      const v = build(ar, dr, ext);
      v.ms = ms;
      if (v.alertsOk && v.decisionsOk) cache[key] = { t: Date.now(), v };
      out[key] = v;
    }
    return out;
  })().finally(() => { delete inflight[h]; });
  return inflight[h];
}

async function getData(h, ext = false) {
  const key = h + (ext ? 'e' : '');
  const u = used.get(h) || {};
  u[ext ? 'ext' : 'plain'] = Date.now();
  used.set(h, u);
  const c = cache[key], age = c ? Date.now() - c.t : Infinity;
  if (age < FRESH_MS) return c.v;
  if (age < MAX_STALE_MS) { refresh(h).catch(() => {}); return { ...c.v, stale: Math.round(age / 1000) }; }
  let o = await refresh(h);
  if (!o[key]) o = await refresh(h);   // un rafraîchissement déjà en vol ne contenait pas cette vue
  return o[key];
}

/** Rafraîchit en arrière-plan les périodes consultées récemment ; préchauffe la vue par défaut au démarrage. */
function startWarm() {
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      for (const [h, u] of used) {
        if (Date.now() - Math.max(u.plain || 0, u.ext || 0) > IDLE_MS) { used.delete(h); continue; }
        const c = cache[h] || cache[h + 'e'];
        if (!c || Date.now() - c.t > WARM_MS) await refresh(h).catch(() => {});
      }
    } finally { busy = false; }
  }, 15000).unref?.();
  setTimeout(() => getData(48).catch(() => {}), 2500);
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
    decisions: [{ duration, origin: 'cscli', scenario: sc, scope, type, value: ip }],
  }]);
  clearCache();
  return { ip, duration, type, reason: why };
}

async function unbanValue(ip) {
  ip = String(ip ?? '').trim();
  if (!isIpOrCidr(ip)) throw bad('IP invalide');
  const r = await lapi('/v1/decisions?' + (ip.includes('/') ? 'range=' : 'ip=') + encodeURIComponent(ip), 'DELETE');
  clearCache();
  return r;
}
async function deleteDecision(id) { await lapi('/v1/decisions/' + encodeURIComponent(id), 'DELETE'); clearCache(); }
async function deleteAlert(id) { await lapi('/v1/alerts/' + encodeURIComponent(id), 'DELETE'); clearCache(); }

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

/** Vrai si la décision `v` (IP ou CIDR) couvre l'IP / la plage demandée `q`. IPv4 et IPv6. */
function covers(v, q) {
  if (!v || !q) return false;
  if (v === q) return true;
  const [qa] = q.split('/'), tq = net.isIP(qa);
  if (!v.includes('/') || !tq) return false;
  const [va, vm] = v.split('/'), tv = net.isIP(va);
  if (tv !== tq) return false;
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
  const A = act.status === 'fulfilled' ? act.value || [] : [], H = hist.status === 'fulfilled' ? hist.value || [] : [];
  const srcIs = x => { const v = x.source?.ip || x.source?.value; return v === ip || (x.source?.range && covers(x.source.range, ip)); };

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

module.exports = { login, lapi, lapiAlerts, getData, startWarm, clearCache, isCapi, isExternal, alertKind, EXT_SCEN, nullIp, ban, unbanValue, deleteDecision, deleteAlert, getAlert, ipInfo, health };
