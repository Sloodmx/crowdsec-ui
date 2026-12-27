'use strict';
// Récupération et parsing des métriques Prometheus des agents CrowdSec (METRICS_URLS).
const C = require('./config');
const { readLimited, redact, httpUrl, isMetadataUrl, safeFetch } = require('./util');
const store = require('./store');

const unesc = s => { s = String(s ?? ''); return s.includes('\\') ? s.replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c)) : s; };
function parseProm(t) {
  const out = [];
  for (const raw of String(t ?? '').split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l[0] === '#') continue;
    const m = /^(cs_[A-Za-z0-9_:]+|process_start_time_seconds)(?=[\s{])/.exec(l);
    if (!m || m[1].endsWith('_bucket')) continue;
    const n = m[1];
    let i = n.length;
    const lb = {};
    if (l[i] === '{') {
      let j = i + 1, q = false;
      for (; j < l.length; j++) {
        const ch = l[j];
        if (q) { if (ch === '\\') j++; else if (ch === '"') q = false; }
        else if (ch === '"') q = true;
        else if (ch === '}') break;
      }
      if (j >= l.length) continue;
      for (const kv of l.slice(i + 1, j).matchAll(/([a-zA-Z_][a-zA-Z0-9_]*)="((?:[^"\\]|\\.)*)"/g)) lb[kv[1]] = unesc(kv[2]);
      i = j + 1;
    }
    const rest = l.slice(i).trim();
    if (!rest) continue;
    const tok = rest.split(/\s+/)[0];                       // éventuel timestamp ignoré
    const v = Number(tok);
    if (!Number.isFinite(v)) continue;                      // NaN / +Inf / -Inf ignorés
    out.push({ n, l: lb, v });
  }
  return out;
}

/** "Name=URL;Name=URL". An entry without a name is called agentN; names are made unique, because counters are tracked by source name. */
function parseSources(str) {
  const used = new Set(), out = [];
  const parts = String(str || '').split(';').map(s => s.trim()).filter(Boolean);
  for (let n = 0; n < parts.length; n++) {
    const s = parts[n];
    const i = /^https?:\/\//i.test(s) ? -1 : s.indexOf('=');
    const base = (i > 0 && s.slice(0, i).trim()) || 'agent' + (n + 1), url = s.slice(i + 1).trim();
    if (!url || url.includes(';') || base.includes(';') || !httpUrl(url) || isMetadataUrl(url)) continue;
    let name = base;
    for (let k = 2; used.has(name); k++) name = `${base.slice(0, 35)} (${k})`;
    used.add(name);
    out.push({ name, url });
  }
  return out;
}
const sources = () => parseSources(C.METRICS_URLS);
let srcsSeen = sources();

async function fetchMetrics() {
  return {
    sources: await Promise.all(sources().map(async s => {
      try {
        const r = await safeFetch(s.url, { headers: { 'User-Agent': C.UA }, redirect: 'error', signal: AbortSignal.timeout(5000) });
        if (!r.ok) { r.body?.cancel().catch(() => {}); throw new Error('HTTP ' + r.status); }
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
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
let H = store.load(HF, null);
if (!isObj(H) || !Array.isArray(H.keys) || !Array.isArray(H.snaps)) H = { keys: [], last: {}, adj: {}, snaps: [], esc: 1 };
H.last = isObj(H.last) ? H.last : {}; H.adj = isObj(H.adj) ? H.adj : {}; H.seen = isObj(H.seen) ? H.seen : {};
H.snaps = H.snaps.filter(s => isObj(s) && Number.isFinite(s.t)).map(s => ({ ...s, a: Array.isArray(s.a) ? s.a : [] }));
// Keys saved before v3.12 hold label values with their Prometheus escapes: convert them once.
if (!H.esc) {
  const o = m => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [unesc(k), v]));
  H.keys = H.keys.map(unesc); H.last = o(H.last); H.adj = o(H.adj); H.seen = o(H.seen); H.esc = 1;
}
let KI = new Map(H.keys.map((k, i) => [k, i])), savedAt = Date.now();
const kidx = k => { let i = KI.get(k); if (i == null) { i = H.keys.length; H.keys.push(k); KI.set(k, i); } return i; };
// Baisse de moins de 1 % : valeur en cache un peu plus ancienne, pas un redémarrage.
const adjNow = (k, v) => { const l = H.last[k]; return l == null ? v : H.adj[k] + (v >= l ? v - l : l - v < l * 0.01 ? 0 : v); };

/** Supprime toutes les séries d'une source (préfixe `name\u0001`) de l'historique et reconstruit les index. */
function dropSource(name) {
  const pre = name + '\u0001';
  const drop = new Set();
  H.keys.forEach((k, i) => { if (typeof k === 'string' && k.startsWith(pre)) drop.add(i); });
  for (const f of ['last', 'adj', 'seen']) for (const k of Object.keys(H[f])) if (k.startsWith(pre)) delete H[f][k];
  if (!drop.size) return false;
  const map = new Map(), nk = [];
  H.keys.forEach((k, i) => { if (!drop.has(i)) { map.set(i, nk.length); nk.push(k); } });
  for (const s of H.snaps) {
    const old = Array.isArray(s.a) ? s.a : [], a = [];
    for (let i = 0; i < old.length; i++) if (old[i] != null && map.has(i)) a[map.get(i)] = old[i];
    s.a = a;
  }
  H.keys = nk; KI = new Map(nk.map((k, i) => [k, i]));
  return true;
}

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
  if (!m || !Array.isArray(m.sources) || !m.sources.length) return;    // jamais de snapshot vide sans source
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
  if (now - savedAt > 30 * 60000 || H.snaps.length <= 1) { savedAt = now; store.save.safe(HF, H); }
}
async function snapshot() {
  if (!sources().length) { stopTimer(); return; }
  const urls = C.METRICS_URLS;
  try {
    const v = await fetchMetrics();
    if (urls !== C.METRICS_URLS) return;
    if (!sources().length) { stopTimer(); return; }
    mc = { t: Date.now(), v }; record(v);
  } catch (e) { console.error('metrics snapshot:', e.message); }
}
/** METRICS_URLS changed in Settings: drop the values of the previous sources, take a first snapshot of the new ones now. */
function changed() {
  const next = sources();
  const nextMap = new Map(next.map(s => [s.name, s.url]));
  let dropped = false;
  for (const s of srcsSeen) {
    if (!nextMap.has(s.name) || nextMap.get(s.name) !== s.url) if (dropSource(s.name)) dropped = true;
  }
  // Sources disparues pendant un redémarrage (présentes dans l'historique mais plus dans la config) :
  // on retire aussi leurs séries.
  for (const k of H.keys) {
    const i = typeof k === 'string' ? k.indexOf('\u0001') : -1;
    if (i <= 0) continue;
    const name = k.slice(0, i);
    if (!nextMap.has(name) && dropSource(name)) dropped = true;
  }
  srcsSeen = next;
  mc = null; minflight = null;
  stopTimer();
  if (dropped) store.save.safe(HF, H);
  if (!next.length) return;
  start(0);
}
let timer = null, initT = null;
function stopTimer() {
  if (initT) { clearTimeout(initT); initT = null; }
  if (timer) { clearInterval(timer); timer = null; }
}
function start(delay = 20000) {
  if (!sources().length) { stopTimer(); return; }
  if (timer || initT) return;
  initT = setTimeout(() => { initT = null; snapshot().catch(e => console.error('metrics:', e.message)); }, delay);
  initT.unref?.();
  timer = setInterval(() => { snapshot().catch(e => console.error('metrics:', e.message)); }, SNAP_MS);
  timer.unref?.();
}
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
    const idx = []; H.keys.forEach((k, i) => { if (typeof k === 'string' && k.startsWith(src.name + '\u0001')) idx.push(i); });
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

module.exports = { getMetrics, getMetricsWindow, start, stop: stopTimer, changed, parseSources, save, _test: { record, get H() { return H; }, dropSource, parseProm } };
