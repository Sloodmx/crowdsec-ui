'use strict';
// Historique journalier agrégé (collecte horaire), protégé contre les exécutions concurrentes.
const C = require('./config');
const store = require('./store');
const { lapiAlerts, alertKind, EXT_SCEN, nullIp, alertCtx } = require('./lapi');
const { singleFlight } = require('./util');

const FILE = 'stats.json';
let stats = store.load(FILE, { days: {}, lid: 0, v: 3 });
if (!stats || typeof stats !== 'object' || !stats.days) stats = { days: {}, lid: 0, v: 3 };
/**
 * Migration v2 : l'ancienne version comptait les alertes d'import de blocklists (scénarios « external/… »,
 * source 0.0.0.0) dans l'historique. On les retire des jours déjà enregistrés.
 */
function cleanDay(d) {
  for (const sc of Object.keys(d.sc || {})) {
    if (!EXT_SCEN.test(sc)) continue;
    const c = d.sc[sc];
    d.n = Math.max(0, d.n - c); d.dec = Math.max(0, d.dec - c);
    delete d.sc[sc];
  }
  for (const ip of Object.keys(d.ips || {})) if (nullIp(ip)) delete d.ips[ip];
}
if (!(stats.v >= 2)) {
  Object.values(stats.days).forEach(cleanDay);
  stats.v = 2;
  store.save(FILE, stats);
}
const health = { last: stats.last || 0, ok: null, err: '' };
const inc = (o, k, n = 1) => { if (k) o[k] = (o[k] || 0) + n; };
/*
 * v3 : champs supplémentaires par jour pour l'historique longue durée et les pages par site :
 *   tg  : cibles (domaine visé, sinon service) · uri : chemins visés (top 100) · h : alertes par heure UTC (24 cases).
 */
function addExtra(d, x) {
  const c = alertCtx(x);
  if (c.tg) inc(d.tg || (d.tg = {}), c.tg);
  for (const u of (c.uris || (c.uri ? [c.uri] : [])).slice(0, 3)) inc(d.uri || (d.uri = {}), u.slice(0, 120));
  const hr = new Date(x.created_at || x.start_at).getUTCHours();
  if (Number.isFinite(hr)) { d.h = Array.isArray(d.h) && d.h.length === 24 ? d.h : new Array(24).fill(0); d.h[hr]++; }
}
const capObj = (o, n) => { const e = Object.entries(o || {}); return e.length > n ? Object.fromEntries(e.sort((a, b) => b[1] - a[1]).slice(0, n)) : o; };
/** Migration v3 : complète les jours encore présents dans le LAPI (30 j max) avec cibles, chemins et heures. */
async function backfillV3() {
  if (stats.v >= 3) return;
  try {
    const lid = Number(stats.lid) || 0;
    const a = (await lapiAlerts('since=720h') || []).filter(x => alertKind(x) === 'local' && Number(x.id) <= lid);
    for (const x of a) { const k = (x.created_at || x.start_at || '').slice(0, 10), d = stats.days[k]; if (d) addExtra(d, x); }
    stats.v = 3;
    await store.save(FILE, stats);
  } catch (e) { console.error('stats v3:', e.message); }
}

const collect = singleFlight(async () => {
  try {
    await backfillV3();
    const now = Date.now(), lid = Number(stats.lid) || 0;
    const sinceH = Math.min(Math.max(Math.ceil((now - (stats.last || now - 168 * 36e5)) / 36e5) + 1, 24), 720);
    const a = (await lapiAlerts(`since=${sinceH}h`) || []).filter(x => alertKind(x) === 'local' && Number(x.id) > lid).sort((x, y) => Number(x.id) - Number(y.id));
    for (const x of a) {
      const k = (x.created_at || x.start_at || '').slice(0, 10);
      const id = Number(x.id);
      if (Number.isFinite(id)) stats.lid = Math.max(Number(stats.lid) || 0, id);
      if (!k) continue;
      const d = stats.days[k] = stats.days[k] || { n: 0, dec: 0, ips: {}, sc: {}, cn: {}, as: {}, m: {} };
      d.n++;
      if ((x.decisions || []).length) d.dec++;
      inc(d.ips, x.source?.ip || x.source?.value); inc(d.sc, x.scenario); inc(d.cn, x.source?.cn); inc(d.as, x.source?.as_name); inc(d.m, x.machine_id);
      addExtra(d, x);
    }
    const lim = new Date(now - C.STATS_DAYS * 864e5).toISOString().slice(0, 10);
    for (const k in stats.days) if (k < lim) delete stats.days[k];
    for (const d of Object.values(stats.days)) {
      d.ips = capObj(d.ips, 500); if (d.tg) d.tg = capObj(d.tg, 200); if (d.uri) d.uri = capObj(d.uri, 100);
    }
    stats.last = now;
    Object.assign(health, { last: now, ok: true, err: '' });
    await store.save(FILE, stats);
  } catch (e) {
    Object.assign(health, { ok: false, err: e.message.slice(0, 300) });
    console.error('stats:', e.message);
  }
});

function start() {
  setInterval(collect, 36e5);
  setTimeout(collect, 8000);
}

module.exports = { get: () => stats, collect, start, health };
