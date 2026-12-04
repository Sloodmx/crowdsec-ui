'use strict';
// Récupération et parsing des métriques Prometheus des agents CrowdSec (METRICS_URLS).
const C = require('./config');
const { readLimited, redact } = require('./util');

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
        const r = await fetch(s.url, { headers: { 'User-Agent': C.UA }, signal: AbortSignal.timeout(5000) });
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

module.exports = { getMetrics };
