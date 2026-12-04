'use strict';
// Historique journalier agrégé (collecte horaire), protégé contre les exécutions concurrentes.
const C = require('./config');
const store = require('./store');
const { lapiAlerts, alertKind, EXT_SCEN, nullIp } = require('./lapi');
const { singleFlight } = require('./util');

const FILE = 'stats.json';
let stats = store.load(FILE, { days: {}, lid: 0 });
if (!stats || typeof stats !== 'object' || !stats.days) stats = { days: {}, lid: 0 };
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
if (stats.v !== 2) {
  Object.values(stats.days).forEach(cleanDay);
  stats.v = 2;
  store.save(FILE, stats);
}
const health = { last: stats.last || 0, ok: null, err: '' };
const inc = (o, k, n = 1) => { if (k) o[k] = (o[k] || 0) + n; };

const collect = singleFlight(async () => {
  try {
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
    }
    const lim = new Date(now - C.STATS_DAYS * 864e5).toISOString().slice(0, 10);
    for (const k in stats.days) if (k < lim) delete stats.days[k];
    for (const d of Object.values(stats.days)) {
      const e = Object.entries(d.ips);
      if (e.length > 500) d.ips = Object.fromEntries(e.sort((x, y) => y[1] - x[1]).slice(0, 500));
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
