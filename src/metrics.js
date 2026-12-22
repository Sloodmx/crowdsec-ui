'use strict';
// Récupération et parsing des métriques Prometheus des agents CrowdSec (METRICS_URLS).
const C = require('./config');
const { readLimited, redact } = require('./util');
const store = require('./store');

const unesc = s => (s.includes('\\') ? s.replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c)) : s);
function parseProm(t) {
  const out = [];
  for (const l of t.split('\n')) {
    if (!l || l[0] === '#') continue;
    const m = l.match(/^(cs_\w+|process_start_time_seconds)(?:\{(.*)\})?\s+(\S+)/);
    if (!m || m[1].endsWith('_bucket')) continue;
    const lb = {};
    if (m[2]) for (const k of m[2].matchAll(/(\w+)="((?:[^"\\]|\\.)*)"/g)) lb[k[1]] = unesc(k[2]);
    const v = +m[3];
    if (!Number.isFinite(v)) continue;
    out.push({ n: m[1], l: lb, v });
  }
  return out;
}

/** "Name=URL;Name=URL". An entry without a name is called agentN; names are made unique, because counters are tracked by source name. */
function parseSources(str) {
  const used = new Set();
  return String(str || '').split(';').map(s => s.trim()).filter(Boolean).map((s, n) => {
    const i = /^https?:\/\//i.test(s) ? -1 : s.indexOf('=');
    const base = (i > 0 && s.slice(0, i).trim()) || 'agent' + (n + 1), url = s.slice(i + 1).trim();
    let name = base;
    for (let k = 2; used.has(name); k++) name = `${base.slice(0, 35)} (${k})`;
    used.add(name);
    return { name, url };
  });
}
const sources = () => parseSources(C.METRICS_URLS);

async function fetchMetrics() {
  return {
    sources: await Promise.all(sources().map(async s => {
      try {
        const r = await fetch(s.url, { headers: { 'User-Agent': C.UA }, redirect: 'error', signal: AbortSignal.timeout(5000) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return { name: s.name, samples: parseProm(await readLimited(r, 20 * 1048576)) };
      } catch (e) { return { name: s.name, error: redact(e.cause?.code || e.message) }; }
    })),
  };
}

/* Cache serveur : frais 10 s, servi périmé jusqu'à 5 min pendant le rafraîchissement en arrière-plan. */
let mc = null, minflight = null;
function getMetrics() {
  const age = mc ? Date.now() - mc.t : Infinity;
  const refresh = () => {
    if (minflight) return minflight;
    const t0 = Date.now(), p = fetchMetrics().then(v => { if (minflight === p && !(mc?.t > t0)) mc = { t: Date.now(), v }; return v; }).finally(() => { if (minflight === p) minflight = null; });
    return (minflight = p);
  };
  if (age < 10000) return Promise.resolve(mc.v);
  if (age < 300000) { refresh().catch(() => {}); return Promise.resolve(mc.v); }
  return refresh();
}

/*
 * Compteurs par période (v3.9). Les compteurs Prometheus (_total, _sum, _count) sont cumulés depuis le
 * démarrage de CrowdSec. Toutes les 5 min, on note pour chaque série une valeur « ajustée » monotone
 * (un redémarrage de CrowdSec remet le compteur à zéro : on ajoute alors la nouvelle valeur au lieu de
 * la différence), puis on garde des instantanés : toutes les 5 min sur 2 h, toutes les heures sur 50 h,
 * un par jour sur 32 jours. La valeur d'une période = ajustée maintenant − ajustée à l'instantané le plus
 * proche du début de la période. Les jauges (décisions actives, buckets en cours…) restent telles quelles.
 */
const HF = 'metrics-history.json', SNAP_MS = 5 * 60000;
const isCtr = n => /_(total|sum|count)$/.test(n) || n === 'cs_appsec_rule_hits';      // the only CrowdSec counter without a suffix
const skey = (src, x) => src + '\u0001' + x.n + '\u0001' + Object.keys(x.l).sort().map(k => k + '=' + x.l[k]).join('\u0002');
let H = store.load(HF, null);
if (!H || !Array.isArray(H.keys) || !Array.isArray(H.snaps)) H = { keys: [], last: {}, adj: {}, snaps: [], esc: 1 };
// Keys saved before v3.12 hold label values with their Prometheus escapes: convert them once.
if (!H.esc) { const o = m => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [unesc(k), v])); H.keys = H.keys.map(unesc); H.last = o(H.last); H.adj = o(H.adj); H.esc = 1; }
H.seen ??= {};                           // key -> last time the series was exposed
let KI = new Map(H.keys.map((k, i) => [k, i])), savedAt = Date.now();
const kidx = k => { let i = KI.get(k); if (i == null) { i = H.keys.length; H.keys.push(k); KI.set(k, i); } return i; };
// Baisse de moins de 1 % : valeur en cache un peu plus ancienne, pas un redémarrage.
const adjNow = (k, v) => { const l = H.last[k]; return l == null ? v : H.adj[k] + (v >= l ? v - l : l - v < l * 0.01 ? 0 : v); };

function prune(now) {
  const seen = new Set(), keep = [];
  for (let i = H.snaps.length - 1; i >= 0; i--) {         // du plus récent au plus ancien : on garde le plus récent de chaque case
    const s = H.snaps[i], age = now - s.t;
    const b = age < 2 * 36e5 ? 'm' + Math.floor(s.t / SNAP_MS) : age < 50 * 36e5 ? 'h' + Math.floor(s.t / 36e5) : age < 32 * 864e5 ? 'd' + Math.floor(s.t / 864e5) : null;
    if (b && !seen.has(b)) { seen.add(b); keep.push(s); }
  }
  const first = H.snaps[0];
  H.snaps = keep.reverse();
  if (first && first !== H.snaps[0] && now - first.t < 32 * 864e5) H.snaps.unshift(first);   // le plus ancien : couverture maximale
  // Series not exposed for 32 days (removed source, old label values) are forgotten; their index goes once no snapshot uses it.
  for (const k in H.last) if (now - (H.seen[k] ??= now) > 32 * 864e5) { delete H.last[k]; delete H.adj[k]; delete H.seen[k]; }
  // Séries disparues de tous les instantanés et non vues depuis 32 j : on compacte l'index.
  if (H.keys.length > 5000) {
    const used = new Set(); for (const s of H.snaps) s.a.forEach((v, i) => { if (v != null) used.add(i); });
    const nk = [], map = new Map();
    H.keys.forEach((k, i) => { if (used.has(i) || k in H.last) { map.set(i, nk.length); nk.push(k); } });
    for (const s of H.snaps) { const a = []; s.a.forEach((v, i) => { if (v != null && map.has(i)) a[map.get(i)] = v; }); s.a = a; }
    H.keys = nk; KI = new Map(nk.map((k, i) => [k, i]));
  }
}
/** Enregistre un instantané à partir de métriques fraîches (sources en erreur ignorées). */
function record(m, now = Date.now()) {
  for (const s of m.sources) {
    if (s.error) continue;
    for (const x of s.samples) {
      if (!isCtr(x.n)) continue;
      const k = skey(s.name, x);
      H.adj[k] = adjNow(k, x.v); H.last[k] = x.v; H.seen[k] = now;
    }
  }
  const a = []; for (const k in H.adj) a[kidx(k)] = Math.round(H.adj[k] * 1e6) / 1e6;
  H.snaps.push({ t: now, a });
  prune(now);
  if (now - savedAt > 30 * 60000 || H.snaps.length <= 1) { savedAt = now; store.save(HF, H); }
}
async function snapshot() {
  const urls = C.METRICS_URLS;
  try { const v = await fetchMetrics(); if (urls !== C.METRICS_URLS) return; mc = { t: Date.now(), v }; record(v); } catch (e) { console.error('metrics snapshot:', e.message); }
}
/** METRICS_URLS changed in Settings: drop the values of the previous sources, take a first snapshot of the new ones now. */
function changed() {
  mc = null; minflight = null;
  if (!sources().length) return;
  if (timer) snapshot(); else start(0);
}
let timer = null;
function start(delay = 20000) { if (timer || !sources().length) return; setTimeout(snapshot, delay).unref(); timer = setInterval(snapshot, SNAP_MS); timer.unref(); }
const save = () => store.save(HF, H);

/** Métriques ramenées aux « hours » dernières heures (0 = cumul depuis le démarrage de CrowdSec). */
async function getMetricsWindow(hours, now = Date.now()) {
  const m = await getMetrics();
  if (!hours) return { ...m, win: { hours: 0 } };
  const target = now - hours * 36e5, tol = Math.max(SNAP_MS, hours * 36e5 * 0.05);
  const starts = src => { const x = src.samples.find(y => y.n === 'process_start_time_seconds'); return x ? x.v * 1000 : 0; };
  // Snapshot closest to the start of the period (5 min accuracy over 2 h, 1 h over 50 h, 1 day beyond), among those
  // that already knew this source: a source added yesterday must not count months of traffic in "24 h".
  const baseOf = src => {
    const idx = []; H.keys.forEach((k, i) => { if (k.startsWith(src.name + '\u0001')) idx.push(i); });
    let base = null;
    for (const s of H.snaps) if ((!base || Math.abs(s.t - target) < Math.abs(base.t - target)) && idx.some(i => s.a[i] != null)) base = s;
    // No snapshot that old, but CrowdSec itself started after the period did: its raw counters are the exact value since then.
    const st = starts(src);
    if (st > target - tol && st <= now && (!base || (base.t - target > tol && st < base.t))) return { t: st, a: null };
    return base;
  };
  const live = m.sources.filter(s => !s.error && s.samples.some(x => isCtr(x.n)));
  // A source seen for the first time starts counting now, instead of showing its total since CrowdSec started until the next snapshot.
  const fresh = live.filter(s => !baseOf(s));
  if (fresh.length) record({ sources: fresh }, now);
  let since = null, partial = false;
  const out = m.sources.map(s => {
    const base = live.includes(s) ? baseOf(s) : null;
    if (!base) return s;
    const p = base.t - target > tol;
    since = since == null ? base.t : Math.min(since, base.t); partial ||= p;
    return { name: s.name, since: base.t, partial: p, samples: s.samples.map(x => {
      if (!isCtr(x.n)) return x;
      const k = skey(s.name, x), i = KI.get(k), b = i == null || !base.a ? 0 : base.a[i] ?? 0;
      return { ...x, v: base.a ? Math.max(0, adjNow(k, x.v) - b) : x.v };
    }) };
  });
  if (since == null) return { ...m, win: { hours, none: true } };
  return { win: { hours, since, partial }, sources: out };
}

module.exports = { getMetrics, getMetricsWindow, start, changed, parseSources, save, _test: { record, get H() { return H; } } };
