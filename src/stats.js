'use strict';
// Historique journalier agrégé (collecte horaire), protégé contre les exécutions concurrentes.
const C = require('./config');
const store = require('./store');
const { lapi, alertKind, EXT_SCEN, nullIp, alertCtx } = require('./lapi');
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
const health = { last: stats.last || 0, ok: null, err: '', tries: 0 };
// Tâche de fond : un LAPI lent (gros historique, Raspberry Pi) peut dépasser les 30 s des requêtes de l'interface.
const BG_MS = 180000;
/** Alerts for the history. Unlike lapiAlerts, fails if either request fails: a partial answer would move `lid` past alerts never seen. */
const fetchAlerts = async params => (await Promise.all(['Ip', 'Range'].map(s => lapi(`/v1/alerts?${params}&scope=${s}&limit=5000`, 'GET', undefined, BG_MS)))).flatMap(l => l || []);
const atMs = x => Date.parse(x.created_at || x.start_at) || 0;
/** UTC day: CrowdSec may send local times with an offset, depending on its database and TZ. */
const dayOf = x => { const t = atMs(x); return t ? new Date(t).toISOString().slice(0, 10) : ''; };
let retryT = null;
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
    const a = (await fetchAlerts('since=720h')).filter(x => alertKind(x) === 'local' && Number(x.id) <= lid);
    for (const x of a) { const k = dayOf(x), d = stats.days[k]; if (d) addExtra(d, x); }
    stats.v = 3;
    await store.save(FILE, stats);
  } catch (e) { console.error('stats v3:', e.message); }
}

const collect = singleFlight(async () => {
  try {
    await backfillV3();
    const now = Date.now(), lid = Number(stats.lid) || 0;
    const sinceH = Math.min(Math.max(Math.ceil((now - (stats.last || now - 168 * 36e5)) / 36e5) + 1, 24), 720);
    const all = (await fetchAlerts(`since=${sinceH}h`)).filter(x => alertKind(x) === 'local');
    // New = created after everything seen so far (the id only settles ties): ids restart at 1 when CrowdSec is reinstalled, and differ between LAPIs.
    const maxAt = l => l.reduce((m, x) => Math.max(m, atMs(x)), 0), lat = stats.lat ?? maxAt(all.filter(x => Number(x.id) <= lid));
    const a = all.filter(x => (lat ? atMs(x) > lat || (atMs(x) === lat && Number(x.id) > lid) : Number(x.id) > lid)).sort((x, y) => Number(x.id) - Number(y.id));
    for (const x of a) {
      const k = dayOf(x);
      const id = Number(x.id);
      if (Number.isFinite(id)) stats.lid = Math.max(Number(stats.lid) || 0, id);
      if (!k) continue;
      const d = stats.days[k] = stats.days[k] || { n: 0, dec: 0, ips: {}, sc: {}, cn: {}, as: {}, m: {} };
      d.n++;
      if ((x.decisions || []).length) d.dec++;
      inc(d.ips, x.source?.ip || x.source?.value); inc(d.sc, x.scenario); inc(d.cn, x.source?.cn); inc(d.as, x.source?.as_name); inc(d.m, x.machine_id);
      addExtra(d, x);
    }
    if (a.some(x => Number(x.id) <= lid)) stats.lid = all.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0);
    stats.lat = Math.max(lat, maxAt(all));
    const lim = new Date(now - C.STATS_DAYS * 864e5).toISOString().slice(0, 10);
    for (const k in stats.days) if (k < lim) delete stats.days[k];
    for (const d of Object.values(stats.days)) {
      d.ips = capObj(d.ips, 500); if (d.tg) d.tg = capObj(d.tg, 200); if (d.uri) d.uri = capObj(d.uri, 100);
    }
    stats.last = now;
    Object.assign(health, { last: now, ok: true, err: '', tries: 0 });
    await store.save(FILE, stats);
  } catch (e) {
    const msg = e.name === 'TimeoutError' || /aborted|timeout/i.test(e.message) ? `Le LAPI n'a pas répondu en ${BG_MS / 1000} s`
      : e.message === 'fetch failed' ? `LAPI injoignable${e.cause?.code ? ' (' + e.cause.code + ')' : ''}` : e.message;
    health.tries++;
    Object.assign(health, { ok: false, err: msg.slice(0, 300) });
    console.error('stats:', msg);
    // Nouvel essai dans 5, 10 puis 20 min au lieu d'attendre l'heure suivante.
    clearTimeout(retryT);
    if (health.tries <= 3) { retryT = setTimeout(collect, 5 * 60000 * 2 ** (health.tries - 1)); retryT.unref?.(); }
  }
});

function start() {
  setInterval(collect, 36e5);
  setTimeout(collect, 8000);
}

module.exports = { get: () => stats, collect, start, health };
