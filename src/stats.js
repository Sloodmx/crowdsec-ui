'use strict';
// Historique journalier agrégé (collecte horaire), protégé contre les exécutions concurrentes.
const C = require('./config');
const store = require('./store');
const { lapiAlerts, alertKind, EXT_SCEN, nullIp, alertCtx } = require('./lapi');
const { singleFlight } = require('./util');

const FILE = 'stats.json';
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const normMap = m => {
  const o = {};
  for (const [k, v] of Object.entries(isObj(m) ? m : {})) {
    const n = Number(v);
    if (k && Number.isFinite(n) && n > 0) o[k] = n;
  }
  return o;
};
/** Normalise un jour : les champs absents/malformés ne doivent jamais faire échouer la collecte. */
function normDay(d) {
  d = isObj(d) ? d : {};
  const n = Math.max(0, Number(d.n) || 0), dec = Math.min(n, Math.max(0, Number(d.dec) || 0));
  const out = { n, dec, ips: normMap(d.ips), sc: normMap(d.sc), cn: normMap(d.cn), as: normMap(d.as), m: normMap(d.m) };
  if (isObj(d.tg)) out.tg = normMap(d.tg);
  if (isObj(d.uri)) out.uri = normMap(d.uri);
  if (Array.isArray(d.h) && d.h.length === 24) out.h = d.h.map(x => Math.max(0, Number(x) || 0));
  return out;
}
let loaded = store.load(FILE, null);
if (!isObj(loaded)) loaded = {};
const days = {};
if (isObj(loaded.days)) for (const [k, d] of Object.entries(loaded.days)) if (/^\d{4}-\d{2}-\d{2}$/.test(k)) days[k] = normDay(d);
let stats = {
  days,
  lid: Number.isFinite(Number(loaded.lid)) ? Math.max(0, Number(loaded.lid)) : 0,
  v: Number.isFinite(Number(loaded.v)) ? Number(loaded.v) : 0,
  last: Number.isFinite(Number(loaded.last)) ? Number(loaded.last) : 0,
};
if (loaded.lat !== undefined && Number.isFinite(Number(loaded.lat))) stats.lat = Number(loaded.lat);

/**
 * Migration v2 : l'ancienne version comptait les alertes d'import de blocklists (scénarios « external/… »,
 * source 0.0.0.0) dans l'historique. On les retire des jours déjà enregistrés.
 */
function cleanDay(d) {
  d.sc = normMap(d.sc); d.ips = normMap(d.ips);
  d.n = Math.max(0, Number(d.n) || 0); d.dec = Math.max(0, Number(d.dec) || 0);
  for (const sc of Object.keys(d.sc)) {
    if (!EXT_SCEN.test(sc)) continue;
    const c = d.sc[sc];
    d.n = Math.max(0, d.n - c);
    delete d.sc[sc];
  }
  // On ne sait pas combien des alertes retirées portaient une décision : on ne soustrait pas c de dec
  // aveuglément, on borne seulement dec par le nombre d'alertes restantes.
  d.dec = Math.min(d.dec, d.n);
  for (const ip of Object.keys(d.ips)) if (nullIp(ip)) delete d.ips[ip];
  // cn/as/m : pas de corrélation par alerte dans les anciennes données ; on retire au moins les clés vides.
  for (const f of ['cn', 'as', 'm']) {
    d[f] = normMap(d[f]);
    for (const k of Object.keys(d[f])) if (k === 'null' || k === 'undefined') delete d[f][k];
  }
  d.ips = normMap(d.ips); d.sc = normMap(d.sc);
}
if (!(stats.v >= 2)) {
  Object.values(stats.days).forEach(cleanDay);
  stats.v = 2;
  store.save.safe(FILE, stats);
}
const health = { last: stats.last || 0, ok: null, err: '', tries: 0 };
// Tâche de fond : un LAPI lent (gros historique, Raspberry Pi) peut dépasser les 30 s des requêtes de l'interface.
const BG_MS = 180000;
/** Alertes pour l'historique, paginées : échoue si un scope échoue ou si la pagination est incomplète. */
const fetchAlerts = params => lapiAlerts(params, BG_MS);
const atMs = x => Date.parse(x?.created_at || x?.start_at) || 0;
/** Jour UTC normalisé (CrowdSec peut renvoyer des heures locales selon la base et la TZ). */
const dayOf = x => { const t = atMs(x); if (!t) return ''; const d = new Date(t); return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : ''; };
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
  const t = atMs(x);
  const hr = t ? new Date(t).getUTCHours() : NaN;
  if (Number.isFinite(hr)) { d.h = Array.isArray(d.h) && d.h.length === 24 ? d.h : new Array(24).fill(0); d.h[hr]++; }
}
const capObj = (o, n) => { const e = Object.entries(o || {}); return e.length > n ? Object.fromEntries(e.sort((a, b) => b[1] - a[1]).slice(0, n)) : o; };
/** Migration v3 : complète les jours encore présents dans le LAPI (30 j max) avec cibles, chemins et heures. */
async function backfillV3() {
  if (stats.v >= 3) return;
  try {
    const lid = Number(stats.lid) || 0;
    const a = (await fetchAlerts('since=720h')).filter(x => x && typeof x === 'object' && alertKind(x) === 'local' && Number(x.id) <= lid);
    for (const x of a) { const k = dayOf(x), d = k && stats.days[k]; if (d) addExtra(d, x); }
    stats.v = 3;
    try { await store.save(FILE, stats); } catch (e) { console.error('stats v3:', e.message); }
  } catch (e) { console.error('stats v3:', e.message); }
}

const collect = singleFlight(async () => {
  try {
    await backfillV3();
    const now = Date.now(), lid = Number(stats.lid) || 0;
    const sinceH = Math.min(Math.max(Math.ceil((now - (stats.last || now - 168 * 36e5)) / 36e5) + 1, 24), 720);
    const all = (await fetchAlerts(`since=${sinceH}h`)).filter(x => x && typeof x === 'object' && alertKind(x) === 'local');
    // New = created after everything seen so far (the id only settles ties): ids restart at 1 when CrowdSec is reinstalled, and differ between LAPIs.
    const maxAt = l => l.reduce((m, x) => Math.max(m, atMs(x)), 0), lat = stats.lat ?? maxAt(all.filter(x => Number(x.id) <= lid));
    const a = all.filter(x => (lat ? atMs(x) > lat || (atMs(x) === lat && Number(x.id) > lid) : Number(x.id) > lid)).sort((x, y) => (Number(x.id) || 0) - (Number(y.id) || 0));
    for (const x of a) {
      const k = dayOf(x);
      if (!k) continue;                                    // alerte sans date valide : ne pas avancer le curseur
      const id = Number(x.id);
      if (Number.isFinite(id)) stats.lid = Math.max(Number(stats.lid) || 0, id);
      const d = stats.days[k] = stats.days[k] || { n: 0, dec: 0, ips: {}, sc: {}, cn: {}, as: {}, m: {} };
      for (const f of ['ips', 'sc', 'cn', 'as', 'm']) if (!isObj(d[f])) d[f] = {};
      d.n = Number(d.n) || 0; d.dec = Number(d.dec) || 0;
      d.n++;
      if ((Array.isArray(x.decisions) ? x.decisions.length : 0)) d.dec++;
      inc(d.ips, x.source?.ip || x.source?.value); inc(d.sc, x.scenario); inc(d.cn, x.source?.cn); inc(d.as, x.source?.as_name); inc(d.m, x.machine_id);
      // Pendant une migration v<3, backfillV3 complétera tg/uri/h avec les ids <= lid courant : éviter le double comptage.
      if (stats.v >= 3) addExtra(d, x);
    }
    if (a.some(x => Number(x.id) <= lid && dayOf(x))) stats.lid = all.reduce((m, x) => dayOf(x) ? Math.max(m, Number(x.id) || 0) : m, 0);
    stats.lat = Math.max(lat, maxAt(all));
    // Rétention : garder exactement STATS_DAYS jours, aujourd'hui inclus (jours UTC AAAA-MM-JJ comparables lexicalement).
    const lim = new Date(now - C.STATS_DAYS * 864e5).toISOString().slice(0, 10);
    for (const k in stats.days) if (k <= lim) delete stats.days[k];
    for (const d of Object.values(stats.days)) {
      // Cap de stockage : les 500 IP les plus fréquentes par jour ; les totaux n/dec ne sont pas affectés
      // (les IP uniques d'un rapport restent donc limitées aux IP conservées).
      d.ips = capObj(d.ips, 500); if (d.tg) d.tg = capObj(d.tg, 200); if (d.uri) d.uri = capObj(d.uri, 100);
    }
    stats.last = now;
    Object.assign(health, { last: now, ok: true, err: '', tries: 0 });
    await store.save(FILE, stats);
  } catch (e) {
    const msg = e.name === 'TimeoutError' || /aborted|timeout/i.test(e.message) ? `Le LAPI n'a pas répondu en ${BG_MS / 1000} s`
      : e.message === 'fetch failed' ? `LAPI injoignable${e.cause?.code ? ' (' + e.cause.code + ')' : ''}` : (e.message || String(e));
    health.tries++;
    Object.assign(health, { ok: false, err: msg.slice(0, 300) });
    console.error('stats:', msg);
    // Nouvel essai dans 5, 10 puis 20 min au lieu d'attendre l'heure suivante.
    clearTimeout(retryT);
    if (health.tries <= 3) {
      retryT = setTimeout(() => { run().catch(err => console.error('stats:', err.message)); }, 5 * 60000 * 2 ** (health.tries - 1));
      retryT.unref?.();
    }
  }
});
const run = () => collect().catch(e => console.error('stats:', e.message));

function start() {
  setInterval(run, 36e5).unref?.();
  setTimeout(run, 8000).unref?.();
}

module.exports = { get: () => stats, collect, start, health };
