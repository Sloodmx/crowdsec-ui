'use strict';
// Récupération et parsing des métriques Prometheus des agents CrowdSec (METRICS_URLS).
const C = require('./config');
const { readLimited, redact } = require('./util');
const store = require('./store');

function parseProm(t) {
  const out = [];
  for (const l of t.split('\n')) {
    if (!l || l[0] === '#') continue;
    const m = l.match(/^(cs_\w+)(?:\{(.*)\})?\s+(\S+)/);
    if (!m || m[1].endsWith('_bucket')) continue;
    const lb = {};
    if (m[2]) for (const k of m[2].matchAll(/(\w+)="((?:[^"\\]|\\.)*)"/g)) lb[k[1]] = k[2];
    const v = +m[3];
    if (!Number.isFinite(v)) continue;
    out.push({ n: m[1], l: lb, v });
  }
  return out;
}

const sources = () => C.METRICS_URLS.split(';').map(s => s.trim()).filter(Boolean)
  .map(s => { const i = s.indexOf('='); return i > 0 ? { name: s.slice(0, i).trim(), url: s.slice(i + 1).trim() } : null; })
  .filter(Boolean);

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
  const refresh = () => (minflight ??= fetchMetrics().then(v => { mc = { t: Date.now(), v }; return v; }).finally(() => { minflight = null; }));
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
 * proche avant le début de la période. Les jauges (décisions actives, buckets en cours…) restent telles quelles.
 */
const HF = 'metrics-history.json', SNAP_MS = 5 * 60000;
const isCtr = n => /_(total|sum|count)$/.test(n);
const skey = (src, x) => src + '\u0001' + x.n + '\u0001' + Object.keys(x.l).sort().map(k => k + '=' + x.l[k]).join('\u0002');
let H = store.load(HF, null);
if (!H || !Array.isArray(H.keys) || !Array.isArray(H.snaps)) H = { keys: [], last: {}, adj: {}, snaps: [] };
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
      H.adj[k] = adjNow(k, x.v); H.last[k] = x.v;
    }
  }
  const a = []; for (const k in H.adj) a[kidx(k)] = Math.round(H.adj[k] * 1e6) / 1e6;
  H.snaps.push({ t: now, a });
  prune(now);
  if (now - savedAt > 30 * 60000 || H.snaps.length <= 1) { savedAt = now; store.save(HF, H); }
}
async function snapshot() {
  try { const v = await fetchMetrics(); mc = { t: Date.now(), v }; record(v); } catch (e) { console.error('metrics snapshot:', e.message); }
}
let timer = null;
function start() { if (timer || !sources().length) return; setTimeout(snapshot, 20000).unref(); timer = setInterval(snapshot, SNAP_MS); timer.unref(); }
const save = () => store.save(HF, H);

/** Métriques ramenées aux « hours » dernières heures (0 = cumul depuis le démarrage de CrowdSec). */
async function getMetricsWindow(hours, now = Date.now()) {
  const m = await getMetrics();
  if (!hours) return { ...m, win: { hours: 0 } };
  const target = now - hours * 36e5;
  // Instantané le plus proche du début de la période (5 min de précision sur 2 h, 1 h sur 50 h, 1 jour au-delà).
  let base = null; for (const s of H.snaps) if (!base || Math.abs(s.t - target) < Math.abs(base.t - target)) base = s;
  const partial = !!base && base.t - target > Math.max(SNAP_MS, hours * 36e5 * 0.05);
  if (!base) return { ...m, win: { hours, none: true } };
  return {
    win: { hours, since: base.t, partial },
    sources: m.sources.map(s => s.error ? s : { name: s.name, samples: s.samples.map(x => {
      if (!isCtr(x.n)) return x;
      const k = skey(s.name, x), i = KI.get(k), b = i == null ? 0 : base.a[i] ?? 0;
      return { ...x, v: Math.max(0, adjNow(k, x.v) - b) };
    }) }),
  };
}

module.exports = { getMetrics, getMetricsWindow, start, save, _test: { record, get H() { return H; } } };
