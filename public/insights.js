/* CrowdSec UI - Sites attaqués et rapports hebdomadaires (module v3.5).
 * Module autonome : n'utilise que window.CSUI (app.js) et I18N (i18n.js). CSP stricte : aucun gestionnaire inline.
 * Pages : « Sites » (sites) — une vue par domaine visé ; « Rapports » (rp) — rapport hebdomadaire.
 */
'use strict';
(() => {
const C = window.CSUI;
if (!C || !window.I18N) return;
const { t, T, esc, fmt, fd, ago, api, toast, fail, cc, list } = C;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

Object.assign(I18N.EN, {
  'Sites': 'Sites', 'Rapports': 'Reports',
  'Attaques par domaine visé : chemins, user-agents, statuts HTTP, pays et IPs.': 'Attacks per targeted domain: paths, user-agents, HTTP statuses, countries and IPs.',
  'Résumé hebdomadaire de l\'activité, conservé et envoyé à vos canaux de notification.': 'Weekly activity summary, kept and sent to your notification channels.',
  'Rechercher un site…': 'Search a site…', 'Aucun site détecté sur la période': 'No site detected over the period',
  'Les sites viennent du contexte d\'alerte (target_fqdn). Sans ce contexte, seul le service (http, ssh…) est connu.': 'Sites come from the alert context (target_fqdn). Without it, only the service (http, ssh…) is known.',
  'service': 'service', 'domaine': 'domain', 'Dernière attaque': 'Last attack', 'IPs bannies': 'Banned IPs', 'Retour aux sites': 'Back to sites',
  'Voir les alertes': 'Show alerts', 'Activité': 'Activity', 'Chemins visés': 'Targeted paths', 'User-agents': 'User-agents', 'Statuts HTTP': 'HTTP statuses',
  'Historique (12 mois)': 'History (12 months)', 'Pas encore d\'historique pour ce site.': 'No history for this site yet.',
  'Rapport hebdomadaire': 'Weekly report', 'Envoi automatique': 'Automatic sending', 'Jour': 'Day', 'Heure': 'Hour', 'Canaux': 'Channels',
  'Lundi': 'Monday', 'Mardi': 'Tuesday', 'Mercredi': 'Wednesday', 'Jeudi': 'Thursday', 'Vendredi': 'Friday', 'Samedi': 'Saturday', 'Dimanche': 'Sunday',
  'Générer la semaine dernière': 'Generate last week', 'Envoyer': 'Send', 'Imprimer / PDF': 'Print / PDF', 'Aucun rapport pour l\'instant.': 'No report yet.',
  'Ajoute d\'abord un canal dans Notifications (ntfy, Gotify, webhook ou Apprise pour le courriel).': 'Add a channel in Notifications first (ntfy, Gotify, webhook, or Apprise for email).',
  'Semaine': 'Week', 'du': 'from', 'au': 'to', 'Envoyé': 'Sent', 'automatique': 'automatic', 'manuel': 'manual', 'vs semaine précédente': 'vs previous week',
  'Alertes par jour': 'Alerts per day', 'IPs récurrentes (≥ 3 jours)': 'Recurring IPs (≥ 3 days)', 'Nouvelles IPs récurrentes': 'New recurring IPs', 'Nouveaux pays': 'New countries',
  'jours': 'days', 'jour': 'day', 'Rapport généré': 'Report generated', 'Supprimer ce rapport ?': 'Delete this report?', 'Heure du serveur (variable TZ).': 'Server time (TZ variable).',
  'Langue du message': 'Message language', 'Sites les plus visés': 'Most targeted sites', 'Top chemins': 'Top paths', 'Couverture': 'Coverage', 'Échec': 'Failed',
  'IP unique': 'Unique IP', 'IP bannie': 'Banned IP',
});

/* Dates follow the UI language, not the browser locale. */
const DL = () => (I18N.lang === 'en' ? 'en-GB' : 'fr-FR');
const topOf = (m, n = 10) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
const inc = (m, k, n = 1) => { if (k) m.set(k, (m.get(k) || 0) + n); };
const pluralWord = (n, one, many) => t(Number(n) === 1 ? one : many);
const alertsLbl = n => `${fmt(n)} ${pluralWord(n, 'alerte', 'alertes')}`;
const pluralLabel = (n, one, many) => pluralWord(n, one, many);

/* Couverture IP/CIDR locale (IPv4 + IPv6) pour les décisions, y compris les plages et les décisions external. */
function parseV4(s) {
  if (typeof s !== 'string') return null;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s.trim());
  if (!m) return null;
  let n = 0;
  for (let i = 1; i <= 4; i++) { const v = +m[i]; if (v > 255) return null; n = n * 256 + v; }
  return n >>> 0;
}
function parseV6(input) {
  if (typeof input !== 'string' || !input.includes(':')) return null;
  let s = input.trim().toLowerCase();
  if (s.startsWith('[') && s.endsWith(']')) s = s.slice(1, -1);
  s = s.split('%')[0];
  if (s.includes('.')) {
    const i = s.lastIndexOf(':');
    if (i < 0) return null;
    const v4 = parseV4(s.slice(i + 1)); if (v4 == null) return null;
    s = s.slice(0, i + 1) + ((v4 >>> 16) & 0xffff).toString(16) + ':' + (v4 & 0xffff).toString(16);
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const parts = x => (x ? x.split(':') : []);
  let a = parts(halves[0]), b = halves.length === 2 ? parts(halves[1]) : [];
  if (halves.length === 1) { if (a.length !== 8) return null; }
  else { if (a.length + b.length >= 8) return null; a = a.concat(new Array(8 - a.length - b.length).fill('0'), b); }
  let v = 0n;
  for (const g of a) { if (!/^[0-9a-f]{1,4}$/.test(g)) return null; v = (v << 16n) + BigInt(parseInt(g, 16)); }
  return v;
}
function ipKey(s) {
  const v4 = parseV4(s); if (v4 != null) return '4:' + v4;
  const v6 = parseV6(s);
  if (v6 != null) {
    if ((v6 >> 32n) === 0xffffn) return '4:' + Number(v6 & 0xffffffffn);
    return '6:' + v6;
  }
  return null;
}
function makeBanned(decisions) {
  const exact = new Set(), raw = new Set(), prefixes = [], ranges = [];
  for (const d of decisions || []) {
    const val = String(d?.value ?? '').trim(); if (!val) continue;
    raw.add(val.toLowerCase());
    const slash = val.indexOf('/');
    if (slash >= 0) {
      const base = val.slice(0, slash), bits = Number(val.slice(slash + 1));
      const v4 = parseV4(base);
      if (v4 != null && Number.isInteger(bits) && bits >= 0 && bits <= 32) {
        const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
        prefixes.push({ fam: 4, net: (v4 & mask) >>> 0, mask }); continue;
      }
      const v6 = parseV6(base);
      if (v6 != null && Number.isInteger(bits) && bits >= 0 && bits <= 128) {
        const all = (1n << 128n) - 1n, mask = bits === 0 ? 0n : (all << BigInt(128 - bits)) & all;
        prefixes.push({ fam: 6, net: v6 & mask, mask }); continue;
      }
      continue;
    }
    const dash = val.indexOf('-');
    if (dash > 0) {
      const lo = parseV4(val.slice(0, dash)), hi = parseV4(val.slice(dash + 1));
      if (lo != null && hi != null) { ranges.push([lo, hi]); continue; }
    }
    const key = ipKey(val); if (key) exact.add(key);
  }
  return ip => {
    const key = ipKey(ip);
    if (key && exact.has(key)) return true;
    const rawIp = String(ip || '').toLowerCase();
    if (raw.has(rawIp)) return true;
    const v4 = parseV4(ip);
    if (v4 != null) {
      for (const p of prefixes) if (p.fam === 4 && ((v4 & p.mask) >>> 0) === p.net) return true;
      for (const [lo, hi] of ranges) if (v4 >= lo && v4 <= hi) return true;
      return false;
    }
    const v6 = parseV6(ip);
    if (v6 != null) for (const p of prefixes) if (p.fam === 6 && (v6 & p.mask) === p.net) return true;
    return false;
  };
}

/* =====================================================================
   SITES
   ===================================================================== */
const SITE = { sel: '', q: '' };
let HIST = null, histAt = 0;
async function history() { if (!HIST || Date.now() - histAt > 10 * 6e4) { try { HIST = await api('GET', '/api/history'); histAt = Date.now(); } catch { HIST = HIST || { days: {} }; } } return HIST; }

C.registerView({
  id: 'sites', title: 'Sites', icon: 'globe', group: 'threats', after: 'alr', desc: 'Attaques par domaine visé : chemins, user-agents, statuts HTTP, pays et IPs.',
  actions: `<label class="inline-field" for="siteRg"><span>Période</span><select id="siteRg"><option value="1">1 h</option><option value="24">24 h</option><option value="48">48 h</option><option value="168">7 j</option><option value="720">30 j</option><option value="0">Tout</option></select></label>`,
  html: `<div class="c site-bar"><input id="siteQ" type="search" placeholder="Rechercher un site…" aria-label="Rechercher un site…"><p class="help" style="margin:0">Les sites viennent du contexte d'alerte (target_fqdn). Sans ce contexte, seul le service (http, ssh…) est connu.</p></div><div id="siteBody" class="stack"></div>`,
  onShow() { $('#siteRg').value = $('#rg').value; renderSites(); },
});
$('#siteRg').onchange = e => { $('#rg').value = e.target.value; $('#rg').dispatchEvent(new Event('change')); };
$('#siteQ').addEventListener('input', e => { SITE.q = e.target.value.trim().toLowerCase(); if (!SITE.sel) renderSites(); });
C.onData(() => { if (C.tab === 'sites') renderSites(); });
C.onCrossFilter('sites', q => { SITE.sel = q; C.go('sites'); renderSites(); });

/** Alertes de la période regroupées par site (domaine visé, sinon service). */
function bySite(A) {
  const M = new Map();
  for (const a of A) {
    const tgs = a.tgs?.length ? a.tgs : a.tg ? [a.tg] : [];
    for (const s of tgs) { let x = M.get(s); if (!x) M.set(s, x = { name: s, inferred: !!a.tgi, A: [] }); x.A.push(a); }
  }
  return M;
}
function spark(A, w = 160, h = 34) {
  const hrs = C.rangeH(), N = hrs <= 1 ? 12 : hrs <= 48 ? hrs : Math.ceil(hrs / 24), step = (hrs * 36e5) / N, now = Date.now(), b = new Array(N).fill(0);
  for (const a of A) { const i = N - 1 - Math.floor((now - Date.parse(a.at)) / step); if (i >= 0 && i < N) b[i]++; }
  const mx = Math.max(1, ...b), pts = b.map((v, i) => `${(i / Math.max(1, N - 1) * w).toFixed(1)},${(h - 2 - v / mx * (h - 6)).toFixed(1)}`);
  return `<svg class="site-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline points="0,${h} ${pts.join(' ')} ${w},${h}" class="sp-a"/><polyline points="${pts.join(' ')}" class="sp-l"/></svg>`;
}
function renderSites() {
  const D = C.data, el = $('#siteBody'); if (!el || !D) return;
  $('.site-bar').classList.toggle('hide', !!SITE.sel);          // the search only applies to the list
  if (SITE.sel) return renderSite(SITE.sel);
  const banned = makeBanned(D.decisions || []);
  let S = [...bySite(D.alerts || []).values()].sort((a, b) => b.A.length - a.A.length);
  if (SITE.q) S = S.filter(s => s.name.toLowerCase().includes(SITE.q));
  if (!S.length) { el.innerHTML = `<div class="c empty">${t('Aucun site détecté sur la période')}</div>`; return; }
  el.innerHTML = `<div class="site-grid">${S.map(s => {
    const ips = new Set(s.A.map(a => a.ip)), cns = new Set(s.A.map(a => a.cn).filter(Boolean)), last = Math.max(...s.A.map(a => Date.parse(a.at) || 0));
    const nb = [...ips].filter(ip => banned(ip)).length, sc = topOf(s.A.reduce((m, a) => (inc(m, a.scenario), m), new Map()), 1)[0];
    const alLbl = pluralLabel(s.A.length, 'Alerte', 'Alertes');
    const ipULbl = pluralLabel(ips.size, 'IP unique', 'IPs uniques');
    const ipBLbl = pluralLabel(ips.size, 'IP bannie', 'IPs bannies');
    return `<button class="c site-card" data-site="${esc(s.name)}"><div class="site-h"><span class="site-n">${esc(s.name)}</span><span class="badge${s.inferred ? '' : ' ok'}">${t(s.inferred ? 'service' : 'domaine')}</span></div>
      ${spark(s.A)}
      <div class="site-k"><div><b>${fmt(s.A.length)}</b><small>${t(alLbl)}</small></div><div><b>${fmt(ips.size)}</b><small>${t(ipULbl)}</small></div><div><b>${fmt(cns.size)}</b><small>${T('Pays', 'Countries')}</small></div><div><b>${ips.size ? Math.round(nb / ips.size * 100) : 0} %</b><small>${t(ipBLbl)}</small></div></div>
      <div class="site-f"><span class="trunc">${sc ? esc(String(sc[0]).split('/').pop()) : ''}</span><span class="tx-muted">${t('Dernière attaque')} ${ago(last)}</span></div></button>`;
  }).join('')}</div>`;
}
document.addEventListener('click', e => {
  const c = e.target.closest('[data-site]'); if (c) { SITE.sel = c.dataset.site; renderSites(); window.scrollTo({ top: 0 }); return; }
  if (e.target.closest('[data-site-back]')) { SITE.sel = ''; renderSites(); }
});
async function renderSite(name) {
  const D = C.data, el = $('#siteBody');
  const A = (D.alerts || []).filter(a => a.tg === name || a.tgs?.includes(name));
  const banned = makeBanned(D.decisions || []);
  const M = { uri: new Map(), ua: new Map(), st: new Map(), sc: new Map(), cn: new Map(), ip: new Map(), as: new Map() };
  for (const a of A) {
    for (const u of a.uris?.length ? a.uris : a.uri ? [a.uri] : []) inc(M.uri, u);
    inc(M.ua, a.ua); inc(M.st, a.st ? `${a.vb ? a.vb + ' ' : ''}${a.st}` : ''); inc(M.sc, a.scenario); inc(M.cn, a.cn); inc(M.ip, a.ip); inc(M.as, a.as);
  }
  const ips = M.ip.size, nb = [...M.ip.keys()].filter(ip => banned(ip)).length, ev = A.reduce((s, a) => s + (a.n || 0), 0);
  // Activité de la période, empilée par catégorie.
  const hrs = C.rangeH(), hourly = hrs <= 48, N = hrs <= 1 ? 12 : hourly ? hrs : Math.ceil(hrs / 24), step = hrs <= 1 ? 3e5 : hourly ? 36e5 : 864e5, now = Date.now();
  const cols = [...Array(N)].map((_, i) => { const s = new Date(now - (N - i) * step); return { v: {}, tip: s.toLocaleString(DL(), hourly ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { weekday: 'short', day: 'numeric', month: 'short' }), xl: s.toLocaleString(DL(), hourly ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short' }) }; });
  for (const a of A) { const i = N - 1 - Math.floor((now - Date.parse(a.at)) / step); if (i >= 0 && i < N) { const k = C.cat(a.scenario); cols[i].v[k] = (cols[i].v[k] || 0) + 1; } }
  const alLbl = pluralLabel(A.length, 'Alerte', 'Alertes'), ipULbl = pluralLabel(ips, 'IP unique', 'IPs uniques'), ipBLbl = pluralLabel(ips, 'IP bannie', 'IPs bannies');
  el.innerHTML = `<div class="site-top"><button class="xs" data-site-back>← ${t('Retour aux sites')}</button><h2 class="site-title">${esc(name)}</h2><button class="xs on ml-auto" data-xf="alr|target=${esc(C.qv(name))}">${t('Voir les alertes')}</button></div>
    <div class="grid k">${[[alLbl, fmt(A.length)], [ipULbl, fmt(ips)], [T('Pays', 'Countries'), fmt(M.cn.size)], ['Événements', fmt(ev)], [ipBLbl, `${fmt(nb)} <small>(${ips ? Math.round(nb / ips * 100) : 0} %)</small>`]].map(([l, v]) => `<div class="c stat"><div class="kpi-label">${t(l)}</div><div class="kpi-value">${v}</div></div>`).join('')}</div>
    <div class="c flush act-card"><div class="card-head hs-head"><h3>${t('Activité')}</h3></div><div id="siteChart" class="act-body"></div></div>
    <div class="grid g2">${list('Chemins visés', topOf(M.uri), { fmt: k => `<code>${esc(k)}</code>` })}${list('User-agents', topOf(M.ua), { fmt: k => `<span class="trunc" title="${esc(k)}">${esc(k)}</span>` })}${list('Statuts HTTP', topOf(M.st))}${list('Top scénarios', topOf(M.sc), { xf: k => 'alr|target=' + C.qv(name) + ' AND scenario=' + C.qv(k) })}${list('Top pays', topOf(M.cn), { fmt: cc })}${list('Top IPs', topOf(M.ip), { ban: true, fmt: k => `<span class="ip">${esc(k)}</span>` })}${list('Top AS', topOf(M.as))}</div>
    <div class="c flush act-card"><div class="card-head hs-head"><h3>${t('Historique (12 mois)')}</h3></div><div id="siteHist" class="act-body"><div class="empty">${t('Chargement…')}</div></div></div>`;
  C.stackChart($('#siteChart'), cols, { aria: t('Activité') });
  // Historique longue durée : alertes par semaine pour ce site (agrégats journaliers persistés).
  const H = (await history()).days || {};
  if (SITE.sel !== name || !$('#siteHist')) return;
  const W = new Map();
  for (const k of Object.keys(H).sort()) { const n = H[k]?.tg?.[name]; const d = new Date(k + 'T12:00:00Z'), mon = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); W.set(mon, (W.get(mon) || 0) + (n || 0)); }
  const hc = [...W.entries()].slice(-53).map(([mon, n]) => ({ v: { [t('Alertes')]: n }, tip: t('Semaine') + ' ' + new Date(mon + 'T12:00:00Z').toLocaleDateString(DL()), xl: new Date(mon + 'T12:00:00Z').toLocaleDateString(DL(), { day: '2-digit', month: 'short' }) }));
  if (!hc.some(c => c.v[t('Alertes')])) { $('#siteHist').innerHTML = `<div class="empty">${t('Pas encore d\'historique pour ce site.')}</div>`; return; }
  // Une seule série : on la range sous la catégorie la plus fréquente du site pour garder sa couleur.
  const main = topOf(A.reduce((m, a) => (inc(m, C.cat(a.scenario)), m), new Map()), 1)[0]?.[0] || Object.keys(C.COL)[0];
  C.stackChart($('#siteHist'), hc.map(c => ({ ...c, v: { [main]: c.v[t('Alertes')] } })), { aria: t('Historique (12 mois)') });
}

/* =====================================================================
   RAPPORTS HEBDOMADAIRES
   ===================================================================== */
const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const RP = { open: '' };
let RPD = null, rpShownLang = '';
C.registerView({
  id: 'rp', title: 'Rapports', icon: 'activity', group: 'overview', after: 'hs', desc: 'Résumé hebdomadaire de l\'activité, conservé et envoyé à vos canaux de notification.',
  html: `<div class="c w rp-cfg" id="rpCfg"></div><div class="grid rp-wrap"><div class="c rp-list" id="rpList"></div><div class="c rp-view" id="rpView"></div></div>`,
  loader: { ttl: 30000, fetch: async () => {
    try { return (RPD = await api('GET', '/api/reports')); }
    catch (e) { if (!RPD) { $('#rpList').innerHTML = `<div class="empty">${esc(e.message)}</div>`; $$('#rpCfg,#rpView').forEach(x => x.classList.add('hide')); } throw e; }
  }, render: () => renderRP(true) },
});
/** Snapshot of the settings form: lets a re-render (language change, generate/send/delete) keep unsaved choices. */
function rpFormState() {
  const box = $('#rpCfg'); if (!box || !$('#rpOn')) return null;
  const ch = $$('[data-rpch]');
  return {
    on: $('#rpOn').checked,
    day: $('#rpDay')?.value,
    hour: $('#rpHour')?.value,
    lang: $('#rpLang')?.value,
    channels: ch.length ? ch.filter(x => x.checked).map(x => x.dataset.rpch) : null,
  };
}
function renderRP(keepCfg) {
  const data = RPD; if (!data) return;
  const cfg = data.cfg || {};
  const snap = keepCfg ? rpFormState() : null;
  const enabled = snap ? snap.on : !!cfg.enabled;
  const day = snap ? Number(snap.day) : Number(cfg.day) || 1;
  const hour = snap ? Number(snap.hour) : Number.isFinite(+cfg.hour) ? +cfg.hour : 0;
  const lang = snap ? snap.lang : (cfg.lang === 'en' ? 'en' : 'fr');
  const channelsAvail = Array.isArray(data.channels) ? data.channels : [];
  const selCh = snap && snap.channels ? snap.channels : (Array.isArray(cfg.channels) ? cfg.channels : []);
  const focusId = snap && document.activeElement?.closest?.('#rpCfg') ? document.activeElement.id : '';
  $('#rpCfg').classList.remove('hide');
  $('#rpCfg').innerHTML = `<h3>${t('Rapport hebdomadaire')}</h3>
    <div class="toolbar rp-tb"><label class="check"><input type="checkbox" id="rpOn" ${enabled ? 'checked' : ''}> ${t('Envoi automatique')}</label>
      <div class="field"><label for="rpDay">${t('Jour')}</label><select id="rpDay">${DAYS.map((d, i) => `<option value="${i + 1}" ${day === i + 1 ? 'selected' : ''}>${t(d)}</option>`).join('')}</select></div>
      <div class="field"><label for="rpHour">${t('Heure')}</label><select id="rpHour">${[...Array(24)].map((_, h) => `<option value="${h}" ${hour === h ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select></div>
      <div class="field grow"><span class="lbl">${t('Canaux')}</span><div class="rp-ch">${channelsAvail.length ? channelsAvail.map(c => `<label class="check"><input type="checkbox" data-rpch="${esc(c.id)}" ${selCh.includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('') : `<span class="help">${t('Ajoute d\'abord un canal dans Notifications (ntfy, Gotify, webhook ou Apprise pour le courriel).')}</span>`}</div></div>
      <div class="field"><label for="rpLang">${t('Langue du message')}</label><select id="rpLang"><option value="fr" ${lang !== 'en' ? 'selected' : ''}>Français</option><option value="en" ${lang === 'en' ? 'selected' : ''}>English</option></select></div>
      <button class="on" id="rpSave">${t('Enregistrer')}</button><button id="rpGen">${t('Générer la semaine dernière')}</button></div>
    <p class="help">${t('Heure du serveur (variable TZ).')}</p>`;
  if (focusId) $('#' + CSS.escape(focusId))?.focus({ preventScroll: true });
  const list = Array.isArray(data.list) ? data.list : [];
  $('#rpList').innerHTML = `<h3>${t('Rapports')}</h3>` + (list.length ? `<div class="rp-items">${list.map(r => `<button class="rp-item${RP.open === r.id ? ' on' : ''}" data-rp="${esc(r.id)}"><b>${esc(r.id)}</b><span class="tx-muted">${esc(r.from)} → ${esc(r.to)}</span><span>${alertsLbl(r.alerts)}${r.delta != null ? ` <span class="delta ${r.delta > 0 ? 'up' : 'down'}">${r.delta > 0 ? '▲' : '▼'} ${Math.abs(r.delta)} %</span>` : ''}</span>${r.delivery?.length ? `<small class="${r.delivery.every(x => x.ok) ? 'tx-ok' : 'tx-err'}">${t(r.delivery.every(x => x.ok) ? 'Envoyé' : 'Échec')}</small>` : ''}</button>`).join('')}</div>` : `<div class="empty">${t('Aucun rapport pour l\'instant.')}</div>`);
  if (!RP.open && list[0]) openRP(list[0].id); else if (RP.open) openRP(RP.open); else $('#rpView').innerHTML = '';
  $('#rpView').classList.toggle('hide', !list.length);      // no empty card beside "no report"
  rpShownLang = I18N.lang;
}
/** keepCfg: keep unsaved settings form choices through a generate / send / delete or a language change. */
async function refreshRP(keepCfg) { try { RPD = await api('GET', '/api/reports'); } catch (e) { fail(e); } renderRP(keepCfg); }
C.onCrossFilter('rp', id => { RP.open = id; C.go('rp'); });
document.addEventListener('click', async e => {
  const it = e.target.closest('[data-rp]'); if (it) { RP.open = it.dataset.rp; $$('.rp-item').forEach(x => x.classList.toggle('on', x === it)); openRP(RP.open); return; }
  if (e.target.closest('#rpSave')) {
    try { await api('POST', '/api/reports', { op: 'config', enabled: $('#rpOn').checked, day: +$('#rpDay').value, hour: +$('#rpHour').value, lang: $('#rpLang').value, channels: $$('[data-rpch]').filter(x => x.checked).map(x => x.dataset.rpch) }); toast(t('Enregistré')); refreshRP(); } catch (err) { fail(err); }
  } else if (e.target.closest('#rpGen')) {
    try { const r = await api('POST', '/api/reports', { op: 'generate' }); RP.open = r.id; toast(t('Rapport généré')); refreshRP(true); } catch (err) { fail(err); }
  } else if (e.target.closest('[data-rpsend]')) {
    const b = e.target.closest('[data-rpsend]'); b.disabled = true;
    try { await api('POST', '/api/reports', { op: 'send', id: b.dataset.rpsend }); toast(t('Envoyé')); refreshRP(true); } catch (err) { fail(err); b.disabled = false; }
  } else if (e.target.closest('[data-rpdel]')) {
    const id = e.target.closest('[data-rpdel]').dataset.rpdel;
    if (!await C.confirmDlg({ title: t('Supprimer ce rapport ?'), target: [[t('Semaine'), id]], ok: t('Supprimer'), danger: true })) return;
    try { await api('POST', '/api/reports', { op: 'delete', id }); RP.open = ''; refreshRP(true); } catch (err) { fail(err); }
  } else if (e.target.closest('[data-rpprint]')) window.print();
});
async function openRP(id) {
  const v = $('#rpView'); if (!v) return;
  let r; try { r = await api('GET', '/api/reports/' + encodeURIComponent(id)); }
  catch (e) { if (RP.open && RP.open !== id) return; v.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (RP.open && RP.open !== id) return; RP.open = id;
  $$('.rp-item').forEach(x => x.classList.toggle('on', x.dataset.rp === id));
  const mx = Math.max(1, ...r.byDay.map(d => d.n));
  const tl = (title, rows, f = k => esc(k)) => rows.length ? `<div class="rp-sec"><h4>${t(title)}</h4><table>${rows.map(x => `<tr><td>${f(x[0])}</td><td class="n">${fmt(x[1])}${x[2] != null ? ` <small class="tx-muted">(${alertsLbl(x[2])})</small>` : ''}</td></tr>`).join('')}</table></div>` : '';
  const rec = r.newRecurring.length ? `<div class="rp-sec"><h4>${t('Nouvelles IPs récurrentes')}</h4><table>${r.newRecurring.map(x => `<tr><td><span class="ip">${esc(x[0])}</span></td><td class="n">${fmt(x[1])} ${pluralWord(x[1], 'jour', 'jours')} <small class="tx-muted">(${alertsLbl(x[2])})</small></td></tr>`).join('')}</table></div>` : '';
  v.innerHTML = `<div class="rp-head"><div><h3>${t('Rapport hebdomadaire')} · ${esc(r.id)}</h3><p class="tx-muted">${t('du')} ${esc(new Date(r.from + 'T12:00:00Z').toLocaleDateString(DL(), { dateStyle: 'long' }))} ${t('au')} ${esc(new Date(r.to + 'T12:00:00Z').toLocaleDateString(DL(), { dateStyle: 'long' }))} · ${r.auto ? t('automatique') : t('manuel')} · ${fd(r.at)}</p></div>
      <div class="rp-acts no-print"><button class="xs w" data-rpsend="${esc(r.id)}">${t('Envoyer')}</button><button class="xs" data-rpprint>${t('Imprimer / PDF')}</button><button class="xs red w" data-rpdel="${esc(r.id)}" aria-label="${t('Supprimer')}">✕</button></div></div>
    <div class="grid k">${[[pluralLabel(r.alerts, 'Alerte', 'Alertes'), fmt(r.alerts), r.delta], [pluralLabel(r.ips, 'IP unique', 'IPs uniques'), fmt(r.ips), r.prevIps ? Math.round((r.ips - r.prevIps) / r.prevIps * 100) : null], [T('Pays', 'Countries'), fmt(r.countries)], ['Scénarios', fmt(r.scenarios)], ['Couverture', r.coverage + ' %']].map(([l, val, d]) => `<div class="c stat"><div class="kpi-label">${t(l)}</div><div class="kpi-value">${val}</div>${d != null ? `<div class="stat-foot"><span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)} %</span> <span>${t('vs semaine précédente')}</span></div>` : ''}</div>`).join('')}</div>
    <div class="rp-sec"><h4>${t('Alertes par jour')}</h4><div class="rp-days">${r.byDay.map(d => `<div class="rp-day" title="${esc(d.day)} · ${fmt(d.n)}"><span class="rp-bar"><i style="height:${Math.max(d.n ? 6 : 2, d.n / mx * 100).toFixed(0)}%"></i></span><small>${esc(new Date(d.day + 'T12:00:00Z').toLocaleDateString(DL(), { weekday: 'short' }))}</small><b>${fmt(d.n)}</b></div>`).join('')}</div></div>
    <div class="rp-cols">${tl('Top pays', r.topCountries, cc)}${tl('Sites les plus visés', r.topTargets)}${tl('Top scénarios', r.topScenarios)}${tl('Top chemins', r.topPaths, k => `<code>${esc(k)}</code>`)}${tl('Top AS', r.topAs)}${tl('Top IPs', r.topIps, k => `<span class="ip">${esc(k)}</span>`)}
      ${rec}
      ${r.newCountries.length ? `<div class="rp-sec"><h4>${t('Nouveaux pays')}</h4><p>${r.newCountries.map(c => cc(c)).join(' · ')}</p></div>` : ''}</div>`;
}

/* Crochets appelés par app.js au changement de langue (les vues Sites et Rapports ne sont pas dans DATA_VIEWS). */
window.__csuiLangHooks = window.__csuiLangHooks || [];
window.__csuiLangHooks.push(() => {
  if (C.tab === 'sites') renderSites();
  else if (C.tab === 'rp' && RPD && rpShownLang !== I18N.lang) renderRP(true);
});
})();
