'use strict';
/*
 * Rapport hebdomadaire : résumé de la semaine écoulée (lundi -> dimanche) calculé à partir de l'historique
 * journalier (stats.js), comparé à la semaine précédente. Généré automatiquement le jour et l'heure choisis
 * (heure du serveur, variable TZ), conservé (26 derniers) et envoyé aux canaux de notification choisis
 * (ntfy, Gotify, webhook, Apprise — Apprise permet aussi le courriel).
 */
const store = require('./store');
const stats = require('./stats');
const notify = require('./notify');
const { bad, intIn, singleFlight } = require('./util');

const FILE = 'reports.json', KEEP = 26;
let R = store.load(FILE, {});
if (!R || typeof R !== 'object') R = {};
R.cfg = { enabled: false, day: 1, hour: 8, channels: [], lang: 'fr', ...(R.cfg || {}) };
R.list = Array.isArray(R.list) ? R.list : [];
const save = () => store.save(FILE, R);

const dk = ms => new Date(ms).toISOString().slice(0, 10);
/** Semaine ISO (année-Wnn) du lundi donné (clé AAAA-MM-JJ). */
function isoWeek(monKey) {
  const d = new Date(monKey + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 3);              // jeudi de la semaine
  const y = d.getUTCFullYear(), w1 = new Date(Date.UTC(y, 0, 4));
  const w = 1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getUTCDay() + 6) % 7)) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
/**
 * Lundi (clé) de la dernière semaine COMPLÈTE avant `now`, décalée de `back` semaines.
 * Local calendar like the schedule (Monday 8:00 in Tokyo is still Sunday in UTC), unless the UTC week,
 * which the history follows, is already over (Sunday evening in America).
 */
function lastMonday(now = Date.now(), back = 0) {
  const d = new Date(now), day = Math.max(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()), Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const wd = (new Date(day).getUTCDay() + 6) % 7;                                            // 0 = lundi
  return dk(day - (wd + 7 * (1 + back)) * 864e5);
}
const weekKeys = mon => [...Array(7)].map((_, i) => dk(Date.parse(mon + 'T12:00:00Z') + i * 864e5));
function agg(days, ks) {
  const o = { n: 0, dec: 0, ips: {}, sc: {}, cn: {}, as: {}, tg: {}, uri: {}, ipDays: {}, byDay: [] };
  for (const k of ks) {
    const d = days[k]; o.byDay.push({ day: k, n: d?.n || 0 });
    if (!d) continue;
    o.n += d.n; o.dec += d.dec;
    for (const f of ['sc', 'cn', 'as', 'tg', 'uri']) for (const x in d[f] || {}) o[f][x] = (o[f][x] || 0) + d[f][x];
    for (const x in d.ips || {}) { o.ips[x] = (o.ips[x] || 0) + d.ips[x]; o.ipDays[x] = (o.ipDays[x] || 0) + 1; }
  }
  return o;
}
const top = (o, n = 5) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
const pct = (a, b) => (b ? Math.round((a - b) / b * 100) : null);

/** Construit le rapport de la semaine commençant au lundi `mon`. */
function build(mon) {
  const days = stats.get().days || {};
  const cur = agg(days, weekKeys(mon)), prevMon = dk(Date.parse(mon + 'T12:00:00Z') - 7 * 864e5), prev = agg(days, weekKeys(prevMon));
  const before = agg(days, [1, 2, 3, 4].flatMap(w => weekKeys(dk(Date.parse(mon + 'T12:00:00Z') - 7 * w * 864e5))));
  const recurring = Object.entries(cur.ipDays).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1] || (cur.ips[b[0]] - cur.ips[a[0]]));
  const n = o => Object.keys(o).length;
  return {
    id: isoWeek(mon), from: mon, to: weekKeys(mon)[6], at: Date.now(),
    alerts: cur.n, prevAlerts: prev.n, delta: pct(cur.n, prev.n), ips: n(cur.ips), prevIps: n(prev.ips), countries: n(cur.cn), scenarios: n(cur.sc),
    coverage: cur.n ? Math.round(cur.dec / cur.n * 100) : 0, byDay: cur.byDay,
    topCountries: top(cur.cn), topTargets: top(cur.tg), topScenarios: top(cur.sc), topAs: top(cur.as), topPaths: top(cur.uri), topIps: top(cur.ips, 10),
    recurring: recurring.slice(0, 10).map(([ip, d]) => [ip, d, cur.ips[ip]]),
    newRecurring: recurring.filter(([ip]) => !before.ips[ip]).slice(0, 10).map(([ip, d]) => [ip, d, cur.ips[ip]]),
    newCountries: Object.keys(cur.cn).filter(c => !before.cn[c]).slice(0, 10),
  };
}
/** Texte court pour les notifications (ntfy, Gotify…). */
const TXT = {
  fr: { week: (a, b) => `Semaine du ${a} au ${b}`, alerts: 'Alertes', prev: 'vs semaine préc.', ips: 'IPs uniques', cn: 'pays', cov: 'couverture', topCn: 'Top pays', topTg: 'Sites les plus visés', topSc: 'Top scénarios', newRec: 'Nouvelles IPs récurrentes', days: 'jours', al: 'alertes', newCn: 'Nouveaux pays', title: 'rapport', sep: ' : ' },
  en: { week: (a, b) => `Week of ${a} to ${b}`, alerts: 'Alerts', prev: 'vs previous week', ips: 'Unique IPs', cn: 'countries', cov: 'coverage', topCn: 'Top countries', topTg: 'Most targeted sites', topSc: 'Top scenarios', newRec: 'New recurring IPs', days: 'days', al: 'alerts', newCn: 'New countries', title: 'report', sep: ': ' },
};
function toText(r, lang = R.cfg.lang) {
  const T = TXT[lang] || TXT.fr, s = T.sep;
  const d = r.delta == null ? '' : ` (${r.delta >= 0 ? '+' : ''}${r.delta} % ${T.prev})`;
  const L = [T.week(r.from, r.to), `${T.alerts}${s}${r.alerts}${d}`, `${T.ips}${s}${r.ips} · ${T.cn}${s}${r.countries} · ${T.cov}${s}${r.coverage} %`];
  const sect = (t, a, f = x => `${x[0]} (${x[1]})`) => { if (a.length) L.push('', t + s.trimEnd(), ...a.slice(0, 5).map(x => '• ' + f(x))); };
  sect(T.topCn, r.topCountries); sect(T.topTg, r.topTargets); sect(T.topSc, r.topScenarios);
  sect(T.newRec, r.newRecurring, x => `${x[0]} (${x[1]} ${T.days}, ${x[2]} ${T.al})`);
  if (r.newCountries.length) L.push('', T.newCn + s + r.newCountries.join(', '));
  return L.join('\n');
}
async function deliver(r) {
  const res = [];
  for (const id of R.cfg.channels) if (notify.hasChannel(id)) res.push({ id, ...(await notify.sendToChannel(id, 'Rapport hebdomadaire', `CrowdSec — ${(TXT[R.cfg.lang] || TXT.fr).title} ${r.id}`, toText(r))) });
  return res;
}
function keep(r) {
  R.list = [r, ...R.list.filter(x => x.id !== r.id)].sort((a, b) => b.from.localeCompare(a.from)).slice(0, KEEP);
}
/** Last scheduled time at or before `now` (local time). */
function lastSlot(now) {
  const d = new Date(now), at = back => new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, R.cfg.hour).getTime();
  const back = ((d.getDay() + 6) % 7 + 8 - R.cfg.day) % 7;
  return at(back) <= now ? at(back) : at(back + 7);
}
let wait = { id: '', t: 0 };
const tick = singleFlight(async () => {
  if (!R.cfg.enabled) return;
  const now = Date.now(), slot = lastSlot(now), mon = lastMonday(slot), id = isoWeek(mon), end = Date.parse(mon) + 7 * 864e5;
  if (R.sent >= id || now < end) return;                                     // history days are UTC: wait until the last one is over
  // A report missed while the server was off is caught up, but not one due before the schedule was set.
  if (new Date(slot).toDateString() !== new Date(now).toDateString() && (R.from ? slot < R.from : !R.sent)) return;
  await stats.collect();                                                     // hourly otherwise: the end of Sunday could be missing
  if (stats.health.last < end) {                                             // LAPI not answering: retry for a day before sending what we have
    if (wait.id !== id) wait = { id, t: now };
    if (now - wait.t < 864e5) return;
  }
  const r = build(mon); r.auto = true; keep(r);
  r.delivery = await deliver(r);
  R.sent = id; await save();
});
function view() {
  return { cfg: R.cfg, channels: notify.channelNames(), list: R.list.map(({ id, from, to, alerts, delta, ips, at, auto, delivery }) => ({ id, from, to, alerts, delta, ips, at, auto, delivery })) };
}
function get(id) { const r = R.list.find(x => x.id === id); if (!r) throw bad('Rapport introuvable', 404); return r; }
async function op(b) {
  if (b.op === 'config') {
    const ch = (Array.isArray(b.channels) ? b.channels : []).filter(notify.hasChannel).slice(0, 10);
    const old = R.cfg;
    R.cfg = { enabled: b.enabled === true, day: intIn(b.day, 1, 1, 7), hour: intIn(b.hour, 8, 0, 23), channels: ch, lang: b.lang === 'en' ? 'en' : 'fr' };
    if (R.cfg.enabled && (!old.enabled || old.day !== R.cfg.day || old.hour !== R.cfg.hour)) R.from = Date.now();
  } else if (b.op === 'generate') {
    const back = intIn(b.back, 0, 0, 52), r = build(lastMonday(Date.now(), back)); keep(r); await save(); return { ok: 1, id: r.id };
  } else if (b.op === 'send') {
    const r = get(String(b.id || '')); if (!R.cfg.channels.some(notify.hasChannel)) throw bad('Aucun canal choisi pour les rapports');
    r.delivery = await deliver(r); await save();
    if (r.delivery.some(x => !x.ok)) throw bad('Échec de l\'envoi : ' + r.delivery.filter(x => !x.ok).map(x => x.error).join(', '), 502);
    return { ok: 1 };
  } else if (b.op === 'delete') R.list = R.list.filter(x => x.id !== b.id);
  else throw bad('Opération inconnue');
  await save();
  return { ok: 1 };
}
function start() { setInterval(tick, 10 * 6e4).unref?.(); setTimeout(tick, 30000).unref?.(); }
module.exports = { view, get, op, start, build, toText, _: { isoWeek, lastMonday } };
