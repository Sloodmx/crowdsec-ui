'use strict';
/*
 * Réputation CrowdSec CTI (API « smoke ») : https://cti.api.crowdsec.net/v2/smoke/<ip>, en-tête x-api-key.
 * - Recherche à la demande seulement (jamais automatique) : le quota gratuit est petit (120 / mois).
 * - Cache disque (CTI_CACHE_DAYS jours) : réouvrir une fiche ne consomme pas de jeton.
 * - Compteur mensuel local, plafonné à CTI_MONTHLY_LIMIT.
 * - La clé vient de CTI_API_KEY ou de la page Paramètres (stockée dans DATA_DIR, jamais renvoyée en clair).
 */
const net = require('net');
const C = require('./config');
const store = require('./store');
const { bad, isPrivateIp, redact, cleanText, canonIp, safeFetch, readLimited } = require('./util');

const FILE = 'cti.json', MAX_CACHE = 5000, CTI_MAX_BYTES = 2 * 1024 * 1024;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
let st = store.load(FILE, {});
if (!isObj(st)) st = {};
if (!isObj(st.cache)) st.cache = {};
if (!isObj(st.usage) || typeof st.usage.month !== 'string' || !Number.isFinite(Number(st.usage.n))) st.usage = { month: '', n: 0 };
const save = () => store.save(FILE, st);
const saveSafe = () => store.save.safe(FILE, st);
const month = () => new Date().toISOString().slice(0, 7);
const key = () => C.CTI_API_KEY || st.key || '';
const limit = () => (Number(st.limit) > 0 ? Number(st.limit) : C.CTI_MONTHLY_LIMIT);
function ensureMonth() {
  const m = month();
  if (st.usage.month !== m) st.usage = { month: m, n: 0 };
  return m;
}
function used() { ensureMonth(); return Number(st.usage.n) || 0; }

const lbl = a => (Array.isArray(a) ? a : []).map(x => ({ name: cleanText(x?.name, 100), label: cleanText(x?.label || x?.name, 120), description: cleanText(x?.description, 300) })).filter(x => x.label).slice(0, 20);
const score = s => (s && typeof s === 'object' ? { aggressiveness: +s.aggressiveness || 0, threat: +s.threat || 0, trust: +s.trust || 0, anomaly: +s.anomaly || 0, total: +s.total || 0 } : null);
/** Réponse CTI -> résumé compact (le cache reste petit). */
function summarize(d) {
  const tc = d.target_countries && typeof d.target_countries === 'object' ? Object.entries(d.target_countries).sort((a, b) => b[1] - a[1]).slice(0, 6) : [];
  return {
    known: true, reputation: cleanText(d.reputation, 30) || '', confidence: cleanText(d.confidence, 30) || '',
    ip_range: cleanText(d.ip_range, 60), ip_range_score: +d.ip_range_score || 0, as_name: cleanText(d.as_name, 120), as_num: +d.as_num || null,
    country: cleanText(d.location?.country, 4), city: cleanText(d.location?.city, 80), reverse_dns: cleanText(d.reverse_dns, 200),
    background_noise: cleanText(d.background_noise, 20), background_noise_score: +d.background_noise_score || 0,
    behaviors: lbl(d.behaviors), attack_details: lbl(d.attack_details), false_positives: lbl(d.classifications?.false_positives), classifications: lbl(d.classifications?.classifications),
    mitre: lbl(d.mitre_techniques), cves: (Array.isArray(d.cves) ? d.cves : []).map(x => cleanText(x, 30)).filter(Boolean).slice(0, 20),
    target_countries: tc, first_seen: d.history?.first_seen || null, last_seen: d.history?.last_seen || null, days_age: +d.history?.days_age || 0,
    scores: { overall: score(d.scores?.overall), last_day: score(d.scores?.last_day), last_week: score(d.scores?.last_week), last_month: score(d.scores?.last_month) },
  };
}
function validIp(ip) {
  const s = String(ip ?? '').trim();
  if (!net.isIP(s)) throw bad('Adresse IP invalide');
  if (isPrivateIp(s)) throw bad('Adresse privée : pas de réputation publique');
  return canonIp(s) || s;
}
function status() {
  const m = ensureMonth();
  return { configured: !!key(), fromEnv: !!C.CTI_API_KEY, used: Number(st.usage.n) || 0, limit: limit(), month: m, cached: Object.keys(st.cache).length, cacheDays: C.CTI_CACHE_DAYS };
}
/** Résultat en cache (sans consommer de jeton) ou null. */
function cachedOf(ip) {
  const s = String(ip ?? '').trim();
  if (!net.isIP(s)) return null;
  const k = canonIp(s) || s;
  if (!Object.hasOwn(st.cache, k)) return null;
  const e = st.cache[k];
  if (!isObj(e) || !Number.isFinite(e.t) || !Object.hasOwn(e, 'd') || !isObj(e.d)) return null;
  if (Date.now() - e.t > C.CTI_CACHE_DAYS * 864e5) return null;
  return { ip: k, t: e.t, cached: true, data: e.d };
}
const inflight = new Map();
async function lookup(ip, { refresh = false } = {}) {
  const norm = validIp(ip);
  if (!refresh) { const c = cachedOf(norm); if (c) return c; }
  const cur = inflight.get(norm);
  if (cur) return cur;                                    // même IP déjà en vol : partage la requête et le jeton
  const p = doLookup(norm).finally(() => { if (inflight.get(norm) === p) inflight.delete(norm); });
  inflight.set(norm, p);
  return p;
}
/** Recherche CTI (consomme 1 jeton si l'IP n'est pas en cache ou si refresh). */
async function doLookup(ip) {
  const k = key();
  if (!k) throw bad('Aucune clé CTI : ajoute CTI_API_KEY ou une clé dans Paramètres', 400);
  const m = ensureMonth();
  if (Number(st.usage.n) >= limit()) throw bad(`Quota CTI du mois atteint (${limit()} recherches)`, 429);
  // Réservation synchrone AVANT le fetch : deux recherches concurrentes ne peuvent pas dépasser le quota.
  st.usage.n = (Number(st.usage.n) || 0) + 1;
  const reserved = m;
  let charge = true;                                      // true = jeton réservé à rembourser si la réponse n'est pas exploitable
  try {
    const base = C.CTI_URL.endsWith('/') ? C.CTI_URL : C.CTI_URL + '/';
    let r;
    try {
      r = await safeFetch(base + encodeURIComponent(ip), {
        headers: { 'x-api-key': k, 'User-Agent': 'crowdsec-ui', Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
    } catch (e) { throw bad('CTI injoignable : ' + redact(e.cause?.code || e.message).slice(0, 120), 502); }
    let d;
    if (r.status === 404) {
      r.body?.cancel().catch(() => {});
      d = { known: false }; charge = false;
    } else if (r.status === 401 || r.status === 403) {
      r.body?.cancel().catch(() => {});
      throw bad('Clé CTI refusée (HTTP ' + r.status + ')', 502);
    } else if (r.status === 429) {
      r.body?.cancel().catch(() => {});
      throw bad('Quota CTI atteint côté CrowdSec (HTTP 429)', 429);
    } else if (!r.ok) {
      r.body?.cancel().catch(() => {});
      throw bad('CTI : HTTP ' + r.status, 502);
    } else {
      let t;
      try { t = await readLimited(r, CTI_MAX_BYTES); }
      catch (e) { throw bad('Réponse CTI illisible : ' + redact(e.message).slice(0, 120), 502); }
      let j;
      try { j = JSON.parse(t); } catch { throw bad('Réponse CTI illisible', 502); }
      if (!isObj(j)) throw bad('Réponse CTI illisible', 502);
      d = summarize(j); charge = false;
    }
    st.cache[ip] = { t: Date.now(), d };
    const ks = Object.keys(st.cache);
    if (ks.length > MAX_CACHE) ks.sort((a, b) => (st.cache[a]?.t || 0) - (st.cache[b]?.t || 0)).slice(0, ks.length - MAX_CACHE).forEach(x => delete st.cache[x]);
    await saveSafe();
    return { ip, t: st.cache[ip].t, cached: false, data: d };
  } finally {
    if (charge && st.usage.month === reserved && st.usage.n > 0) st.usage.n--;
  }
}
/** Plusieurs IP : uniquement le cache (pour les badges dans les tableaux). */
function cachedMany(ips) {
  const out = {};
  for (const ip of (Array.isArray(ips) ? ips : []).slice(0, 500)) {
    const c = cachedOf(String(ip));
    if (c) out[ip] = { reputation: c.data?.reputation || (c.data?.known === false ? 'unknown' : ''), noise: c.data?.background_noise_score || 0 };
  }
  return out;
}
async function config(b) {
  if (!isObj(b)) throw bad('Requête invalide');
  if (typeof b.key === 'string' && b.key !== '********') {
    const k = b.key.trim();
    if (k && !/^[\w.-]{8,200}$/.test(k)) throw bad('Clé CTI invalide');
    st.key = k || undefined;
  }
  if (b.limit != null) { const n = Number(b.limit); if (!Number.isInteger(n) || n < 1 || n > 1e7) throw bad('Quota invalide'); st.limit = n; }
  if (b.clearCache) st.cache = {};
  await save();
  return status();
}
module.exports = { lookup, cachedOf, cachedMany, status, config, _: { summarize } };
