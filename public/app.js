/* CrowdSec UI - application frontend (vanilla JS, sans build). */
'use strict';
(() => {
const { t, T } = I18N;
const tr = m => I18N.tr(m);
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
const ls = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

/* =====================================================================
   ICÔNES
   ===================================================================== */
const _svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ICO = {
  dash: _svg('<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>'),
  map: _svg('<path d="M9 18 3 21V6l6-3 6 3 6-3v15l-6 3-6-3z"/><path d="M9 3v15"/><path d="M15 6v15"/>'),
  ban: _svg('<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>'),
  alerts: _svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/>'),
  allow: _svg('<path d="M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3 8 3z"/><path d="m9 12 2 2 4-4"/>'),
  history: _svg('<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/>'),
  metrics: _svg('<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>'),
  notif: _svg('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>'),
  block: _svg('<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01"/><path d="M7 17h.01"/>'),
  refresh: _svg('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
  theme: _svg('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>'),
  menu: _svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  close: _svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  shield: _svg('<path d="M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3 8 3z"/><path d="M12 8v4"/><path d="M12 16h.01"/>'),
  globe: _svg('<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'),
  layers: _svg('<path d="m12 2 9 5-9 5-9-5 9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>'),
  gavel: _svg('<path d="m14 13-7.5 7.5a2.1 2.1 0 0 1-3-3L11 10"/><path d="m16 16 6-6"/><path d="m8 8 6-6"/><path d="m9 7 8 8"/><path d="m21 11-8-8"/>'),
  activity: _svg('<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>'),
  settings: _svg('<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M1 14h6"/><path d="M9 8h6"/><path d="M17 16h6"/>'),
  logout: _svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>'),
  copy: _svg('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  search: _svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  filter: _svg('<path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/>'),
  download: _svg('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
  clock: _svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  chev: _svg('<path d="m6 9 6 6 6-6"/>'),
  bookmark: _svg('<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>'),
  star: _svg('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>'),
  trash: _svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>'),
  link: _svg('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
  edit: _svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  server: _svg('<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01"/><path d="M7 17.5h.01"/>'),
  hub: _svg('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="4" r="2"/><circle cx="12" cy="20" r="2"/><circle cx="4" cy="12" r="2"/><circle cx="20" cy="12" r="2"/><path d="M12 6v3M12 15v3M6 12h3M15 12h3"/>'),
};
$$('[data-ico]').forEach(el => { el.innerHTML = ICO[el.dataset.ico] || ''; });
const TITLES = { dash: 'Dashboard', map: 'Carte mondiale', dec: 'Décisions', alr: 'Alertes', al: 'Allowlists', hs: 'Statistiques', mt: 'Métriques', nf: 'Notifications', bl: 'Blocklists', st: 'Paramètres' };
/** Description d'une ligne affichée sous le titre de chaque page (texte source FR). */
const DESCS = {
  dash: 'Vue d\'ensemble de l\'activité détectée par vos Security Engines.',
  map: 'Origine géographique des attaques et trajectoires vers votre serveur.',
  alr: 'Explorez les alertes : filtrez par IP, AS, pays, scénario, machine et période.',
  dec: 'Décisions de remédiation actives (ban, captcha, throttle) appliquées par vos bouncers.',
  hs: 'Tendances historiques, récidivistes et comparaison avec la période précédente.',
  mt: 'Métriques Prometheus des Security Engines : acquisition, parsers, scénarios et LAPI.',
  al: 'IP, plages et domaines qui ne doivent jamais être bloqués.',
  bl: 'Import de listes publiques d\'IP malveillantes sous forme de décisions.',
  nf: 'Canaux et règles d\'envoi des alertes (ntfy, Gotify, webhook, Apprise).',
  st: 'Langue, apparence et position du serveur.',
};
const TABS = Object.keys(TITLES);

/* =====================================================================
   FORMATAGE, PAYS, CATÉGORIES
   ===================================================================== */
const LOC = () => (I18N.lang === 'en' ? 'en-CA' : 'fr-CA');
const DTL = () => (I18N.lang === 'en' ? 'en-GB' : 'fr-FR');
const fd = v => { if (!v) return '-'; const d = new Date(v); return isNaN(d) ? '-' : d.toLocaleString(DTL(), { dateStyle: 'short', timeStyle: 'medium' }); };
const clock = () => new Date().toLocaleTimeString(DTL());
const fmt = n => (Number.isFinite(+n) ? Math.round(+n).toLocaleString(LOC()) : '-');
function ago(ms) {
  if (!ms) return t('jamais');
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 45) return t('à l\'instant');
  const rtf = new Intl.RelativeTimeFormat(I18N.lang, { numeric: 'auto', style: 'short' });
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  return rtf.format(-Math.round(s / 86400), 'day');
}
const COL = { 'CVE Exploit': '#ef4444', 'Brute Force': '#f59e0b', 'Reconnaissance': '#22d3ee', 'Vulnerability Scan': '#22c55e', 'Other': '#818cf8' };
const cat = s => /cve/i.test(s) ? 'CVE Exploit' : /vuln|exploit|traversal|rce|sqli|xss/i.test(s) ? 'Vulnerability Scan' : /bf|brute|ssh|login|auth|stuffing/i.test(s) ? 'Brute Force' : /scan|probe|crawl|enum|recon|404|bad-user|sensitive/i.test(s) ? 'Reconnaissance' : 'Other';

const CC_BAD = new Set(['AA', 'ZZ', 'XX', 'T1']), _ccCache = new Map();
const _norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
let _nameMap = null, _dn = null, _dnLang = '';
const dn = () => { if (_dnLang !== I18N.lang) { try { _dn = new Intl.DisplayNames([I18N.lang], { type: 'region' }); } catch { _dn = null; } _dnLang = I18N.lang; } return _dn; };
function ccOf(cn) {
  const raw = String(cn ?? '').trim(); if (!raw) return null;
  const key = raw.toLowerCase(); if (_ccCache.has(key)) return _ccCache.get(key);
  let code = null;
  if (/^[A-Za-z]{2}$/.test(raw)) { const c = raw.toUpperCase(); code = CC_BAD.has(c) ? null : c; }
  else {
    if (!_nameMap) {
      _nameMap = new Map();
      for (const l of ['fr', 'en']) { let d; try { d = new Intl.DisplayNames([l], { type: 'region' }); } catch { continue; }
        for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) { const c = String.fromCharCode(a, b); if (CC_BAD.has(c)) continue; try { const n = d.of(c); if (n && n !== c) _nameMap.set(_norm(n), c); } catch {} } }
      Object.entries({ etatsunis: 'US', usa: 'US', royaumeuni: 'GB', uk: 'GB' }).forEach(([k, v]) => _nameMap.set(k, v));
    }
    code = _nameMap.get(_norm(raw)) || null;
  }
  _ccCache.set(key, code); return code;
}
const cname = cn => { const c = ccOf(cn); if (!c) return cn ? String(cn) : '-'; try { return dn()?.of(c) || c; } catch { return c; } };
const flagImg = cn => { const c = ccOf(cn); if (!c) return `<span title="${t('Pays inconnu')}" aria-hidden="true">🌐</span>`; return `<img src="https://flagcdn.com/w20/${c.toLowerCase()}.png" alt="${c}" title="${esc(cname(cn))}" width="20" height="15" loading="lazy" decoding="async" referrerpolicy="no-referrer">`; };
const cc = cn => { const c = ccOf(cn); if (!c) return esc(cn) || '-'; return `<span class="cc">${flagImg(c)}${esc(cname(cn))}</span>`; };
const dtag = d => `<span class="badge ${esc(String(d.type || '').toLowerCase())}">${esc(d.type || '?')}</span>`;
const okBadge = err => (err ? `<span class="badge err" title="${esc(err)}">${t('erreur')}</span>` : '<span class="badge ok">OK</span>');

/* =====================================================================
   API
   ===================================================================== */
async function api(m, u, b) {
  const h = {};
  if (m !== 'GET') { h['X-Requested-With'] = 'crowdsec-ui'; if (b) h['Content-Type'] = 'application/json'; }
  const r = await fetch(u, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined, credentials: 'same-origin' });
  if (r.status === 401) { toLogin(); throw new Error(t('Session expirée')); }
  const txt = await r.text();
  let j = {}; try { j = txt ? JSON.parse(txt) : {}; } catch {}
  if (!r.ok) { const e = new Error(tr(j.error || ('HTTP ' + r.status))); e.status = r.status; throw e; }
  return j;
}
/** Session absente ou expirée : retour à la page de connexion, puis à la page courante. */
let leaving = false;
function toLogin() {
  if (leaving) return; leaving = true;
  const here = location.pathname + location.search + location.hash;   // le hash (vue + filtre partagé) survit à la connexion
  location.replace('/login' + (here && here !== '/' ? '?next=' + encodeURIComponent(here) : ''));
}
const showErr = e => { $('#msg').textContent = t('Erreur') + ' : ' + e.message; };

/* =====================================================================
   UI KIT : toasts, tooltip, modale (focus piégé), confirmation, saisie, copie
   ===================================================================== */
function toast(msg, type = 'ok') {
  const c = $('#toasts'), el = document.createElement('div');
  el.className = 'toast ' + type; el.textContent = msg; c.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(8px)'; setTimeout(() => el.remove(), 200); }, type === 'err' ? 6500 : 3500);
}
const fail = e => toast(e.message || String(e), 'err');

const tip = $('#tip');
function showTip(html, x, y) {
  tip.innerHTML = html; tip.classList.add('on');
  const r = tip.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  let lx = x + 14, ly = y + 14;
  if (lx + r.width > W - 8) lx = x - r.width - 14;
  if (ly + r.height > H - 8) ly = y - r.height - 14;
  tip.style.left = Math.max(8, lx) + 'px'; tip.style.top = Math.max(8, ly) + 'px';
}
const hideTip = () => tip.classList.remove('on');

let mdReturn = null, mdCb = null;
const FOCUSABLE = 'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea,a[href],[tabindex]:not([tabindex="-1"])';
function openModal(html, { size = '', onClose } = {}) {
  if (mdCb) closeModal(undefined, true);
  mdReturn = document.activeElement; mdCb = onClose || null;
  const box = $('#mdb'); box.className = size; box.innerHTML = html;
  $('#md').classList.remove('hide'); document.body.style.overflow = 'hidden';
  (box.querySelector('[autofocus]') || box.querySelector(FOCUSABLE))?.focus();
}
function closeModal(v, silent) {
  if ($('#md').classList.contains('hide')) return;
  $('#md').classList.add('hide'); document.body.style.overflow = '';
  const cb = mdCb; mdCb = null;
  if (!silent && mdReturn?.isConnected) mdReturn.focus();
  if (cb) cb(v);
}
const mdOpen = () => !$('#md').classList.contains('hide');

/** Confirmation non bloquante : affiche la cible exacte (IP, durée, flux…). */
function confirmDlg({ title, body = '', target = [], ok = t('Confirmer'), danger = false }) {
  return new Promise(res => openModal(
    `<h3 id="mdTitle">${esc(title)}</h3>${body ? `<div class="md-body">${body}</div>` : ''}
     ${target.length ? `<dl class="md-target">${target.filter(x => x[1] !== undefined && x[1] !== '').map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
     <div class="md-actions"><button data-md="no" ${danger ? 'autofocus' : ''}>${t('Annuler')}</button><button data-md="yes" class="${danger ? 'red' : 'on'}" ${danger ? '' : 'autofocus'}>${esc(ok)}</button></div>`,
    { size: 'sm', onClose: v => res(v === true) }));
}
function promptDlg({ title, label, value = '', maxLength = 60 }) {
  return new Promise(res => {
    openModal(`<h3 id="mdTitle">${esc(title)}</h3><form id="pdForm" class="form-grid"><div class="field"><label for="pdIn">${esc(label)}</label><input id="pdIn" value="${esc(value)}" autofocus maxlength="${Math.max(1, Math.min(+maxLength || 60, 256))}"></div>
      <div class="md-actions"><button type="button" data-md="no">${t('Annuler')}</button><button class="on" type="submit">${t('Valider')}</button></div></form>`, { size: 'sm', onClose: v => res(typeof v === 'string' ? v : null) });
    $('#pdForm').onsubmit = e => { e.preventDefault(); const v = $('#pdIn').value.trim(); if (v) closeModal(v); };
  });
}
async function copyText(s) {
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(s);
    else {
      const ta = document.createElement('textarea'); ta.value = s; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      (mdOpen() ? $('#mdb') : document.body).appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      if (!ok) throw new Error();
    }
    toast(t('Copié') + ' : ' + s);
  } catch { toast(t('Copie impossible'), 'err'); }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-md]');
  if (b) closeModal(b.dataset.md === 'yes' ? true : false);
  else if (e.target.id === 'md') closeModal(false);
  const cp = e.target.closest('[data-copy]'); if (cp) copyText(cp.dataset.copy);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (mdOpen()) { closeModal(false); return; } if (closePops(true)) return; if (sb.classList.contains('open')) sbSet(false); }
  if (e.key === 'Tab') {
    const scope = mdOpen() ? $('#mdb') : (sb.classList.contains('open') && innerWidth < 1024 ? sb : null);
    if (!scope) return;
    const f = [...scope.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});

/* =====================================================================
   SIDEBAR MOBILE
   ===================================================================== */
const sb = $('#sidebar'), sbOv = $('#sbOverlay');
function sbSet(o) {
  sb.classList.toggle('open', o); sbOv.classList.toggle('hide', !o);
  $('#sbOpen').setAttribute('aria-expanded', String(o));
  if (o) sb.querySelector('.nav-item.on')?.focus(); else if (innerWidth < 1024 && sb.contains(document.activeElement)) $('#sbOpen').focus();
}
$('#sbOpen').onclick = () => sbSet(true); $('#sbClose').onclick = () => sbSet(false); sbOv.onclick = () => sbSet(false);

/* =====================================================================
   PAGINATION
   ===================================================================== */
const PG = {}, PG_RENDER = {};
const pg = k => (PG[k] ??= { page: 0, size: +ls.get('pg:' + k, 100) || 100 });
function pageSlice(k, arr) {
  const p = pg(k), pages = Math.max(1, Math.ceil(arr.length / p.size));
  if (p.page >= pages) p.page = pages - 1;
  return arr.slice(p.page * p.size, (p.page + 1) * p.size);
}
function pagerHtml(k, total) {
  if (!total) return '';
  const p = pg(k), pages = Math.ceil(total / p.size), a = p.page * p.size + 1, b = Math.min(total, a + p.size - 1);
  const nb = (dir, lbl, dis, al) => `<button class="xs" data-pg="${k}|${dir}" ${dis ? 'disabled' : ''} aria-label="${t(al)}">${lbl}</button>`;
  return `<label class="check" style="height:auto">${t('Lignes par page')} <select data-pgsize="${k}">${[25, 50, 100, 300, 1000].map(n => `<option ${n === p.size ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <span class="pg-info">${fmt(a)}–${fmt(b)} / ${fmt(total)}</span>
    <span class="pg-nav">${nb('first', '«', p.page === 0, 'Première page')}${nb('prev', '‹', p.page === 0, 'Page précédente')}<span style="align-self:center;padding:0 6px">${p.page + 1} / ${pages}</span>${nb('next', '›', p.page >= pages - 1, 'Page suivante')}${nb('last', '»', p.page >= pages - 1, 'Dernière page')}</span>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pg]'); if (!b) return;
  const [k, dir] = b.dataset.pg.split('|'), p = pg(k);
  p.page = dir === 'first' ? 0 : dir === 'prev' ? p.page - 1 : dir === 'next' ? p.page + 1 : 1e9;
  p.page = Math.max(0, p.page); PG_RENDER[k]?.();
});
document.addEventListener('change', e => {
  const k = e.target.dataset?.pgsize; if (!k) return;
  const p = pg(k); p.size = +e.target.value; p.page = 0; ls.set('pg:' + k, p.size); PG_RENDER[k]?.();
});

/* =====================================================================
   GRAPHIQUES EN BARRES AVEC INFOBULLE
   ===================================================================== */
const CHARTS = new WeakMap();
function barChart(el, vals, { cls = '', label = () => '', aria = '', foot = '' }) {
  const N = vals.length, mx = Math.max(...vals, 1);
  el.innerHTML = `<svg class="chart" viewBox="0 0 ${N * 10} 100" preserveAspectRatio="none" role="img" aria-label="${esc(aria)}">
    ${vals.map((v, i) => `<rect class="bar ${cls}" data-b="${i}" x="${i * 10 + 1}" y="${100 - v / mx * 96}" width="8" height="${v ? Math.max(v / mx * 96, 1) : 0}" rx="1.5"></rect>`).join('')}
    ${vals.map((v, i) => `<rect class="hit" data-i="${i}" x="${i * 10}" y="0" width="10" height="100"></rect>`).join('')}</svg>${foot ? `<div class="chart-foot">${foot}</div>` : ''}`;
  CHARTS.set(el, { vals, label });
}
document.addEventListener('pointermove', e => {
  const h = e.target.closest?.('.chart .hit');
  const prev = document.querySelector('.chart .bar.hl');
  if (!h) { if (prev) { prev.classList.remove('hl'); hideTip(); } return; }
  const wrap = h.closest('.chart').parentElement, c = CHARTS.get(wrap); if (!c) return;
  const i = +h.dataset.i;
  if (prev && prev.dataset.b !== String(i)) prev.classList.remove('hl');
  h.closest('svg').querySelector(`.bar[data-b="${i}"]`)?.classList.add('hl');
  showTip(`<small>${esc(c.label(i))}</small><b>${fmt(c.vals[i])}</b> ${t('alertes')}`, e.clientX, e.clientY);
});

/* =====================================================================
   THÈME
   ===================================================================== */
function applyTheme() {
  const v = ls.get('th', 'dark');
  document.documentElement.dataset.th = v === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : v;
  if (MAP.svg) mapColorize();
}
$('#th').onclick = () => { const o = ['dark', 'light', 'system'], n = o[(o.indexOf(ls.get('th', 'dark')) + 1) % 3]; ls.set('th', n); $('#thSel').value = n; applyTheme(); };
$('#thSel').onchange = e => { ls.set('th', e.target.value); applyTheme(); };
try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (ls.get('th') === 'system') applyTheme(); }); } catch {}

/* =====================================================================
   ÉTAT GLOBAL, CHARGEMENT ET RENDU PARESSEUX
   ===================================================================== */
let D = { alerts: [], decisions: [] }, tab = 'dash', loading = null;
const dirty = new Set();               // vues dépendant de D à re-rendre quand elles deviennent visibles
const DATA_VIEWS = ['dash', 'map', 'dec', 'alr'];
const RENDER = {};                      // tab -> fonction de rendu
const VIEW_HOOKS = {};                  // tab -> { onShow } pour les vues enregistrées par des modules
const DATA_LISTENERS = [];              // rappels appelés après chaque chargement de /api/data
const LOADERS = {};                     // tab -> { ttl, at, fetch, render }

function renderActive() {
  if (DATA_VIEWS.includes(tab) && dirty.has(tab)) { dirty.delete(tab); RENDER[tab](); }
}
const snapKey = () => 'D:' + $('#rg').value + ($('#ext').checked ? 'e' : '');
/** Affiche immédiatement la dernière vue connue (localStorage) en attendant la réponse du serveur. */
function paintSnapshot() {
  try {
    const s = localStorage.getItem(snapKey()); if (!s) return false;
    D = JSON.parse(s); DATA_VIEWS.forEach(v => dirty.add(v)); renderActive();
    $('#sbStatus').textContent = '…'; return true;
  } catch { return false; }
}
async function load() {
  if (loading) return loading;
  const rf = $('#rf'); rf.classList.add('is-loading'); rf.setAttribute('aria-busy', 'true');
  loading = (async () => {
    try {
      const ext = $('#ext').checked ? '&ext=1' : '';
      const key = snapKey();
      D = await api('GET', '/api/data?hours=' + $('#rg').value + ext);
      try { const j = JSON.stringify(D); if (j.length < 3e6) localStorage.setItem(key, j); else localStorage.removeItem(key); } catch {}
      $('#msg').textContent = D.truncated ? t('Affichage limité aux 50 000 premières décisions : les external blocklists en contiennent davantage.') : '';
      const hc = $('#extCount'), hn = D.hidden?.n || 0;
      hc.hidden = !hn || D.ext;
      hc.textContent = fmt(hn) + ' ' + t('masquées');
      hc.title = Object.entries(D.hidden?.origins || {}).map(([o, n]) => `${o} : ${fmt(n)}`).join(' · ');
      DATA_VIEWS.forEach(v => dirty.add(v));
      renderActive(); navCounts();
      for (const f of DATA_LISTENERS) { try { f(D); } catch (x) { console.error(x); } }
      $('#sbStatus').textContent = clock();
      $('#sbStatus').title = D.ms ? `LAPI : ${(D.ms / 1000).toFixed(1)} s` + (D.stale ? ` · cache ${D.stale} s` : '') : '';
    } catch (e) {
      showErr(e); $('#sbStatus').textContent = t('Erreur LAPI');
      if ($('#kpi .sk')) { dirty.add('dash'); if (tab === 'dash') renderActive(); }
    } finally { rf.classList.remove('is-loading'); rf.removeAttribute('aria-busy'); loading = null; }
  })();
  return loading;
}
/** Chargeur de vue avec cache client : rendu immédiat du cache puis rafraîchissement non bloquant. */
function ensure(v, force) {
  const L = LOADERS[v]; if (!L) return;
  if (L.data !== undefined) L.render(); else L.skeleton?.();
  if (!force && L.at && Date.now() - L.at < L.ttl) return;
  if (L.p) return;
  L.p = L.fetch().then(d => { L.data = d; L.at = Date.now(); if (tab === v) L.render(); }).catch(e => { if (tab === v) showErr(e); }).finally(() => { L.p = null; });
}
/** En-tête de page (titre, description, fil d'Ariane, actions propres à la vue). */
function updateHeader() {
  const v = tab;
  $('#pageTitle').textContent = t(TITLES[v]);
  $('#pageDesc').textContent = DESCS[v] ? t(DESCS[v]) : '';
  $('#crumbPage').textContent = t(TITLES[v]);
  let g = $(`.nav [data-t="${v}"]`)?.previousElementSibling;
  while (g && !g.classList.contains('nav-group')) g = g.previousElementSibling;
  $('#crumbGroup').textContent = g ? g.textContent.trim() : '';
  $$('#pageActions .pa').forEach(p => p.classList.toggle('hide', p.dataset.pa !== v));
  document.title = t(TITLES[v]) + ' · CrowdSec UI';
}
function go(v, { focus } = {}) {
  if (!TABS.includes(v)) v = 'dash';
  tab = v; ls.set('tab', v);
  $$('.nav [data-t]').forEach(b => { const on = b.dataset.t === v; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  TABS.forEach(s => $('#' + s).classList.toggle('hide', s !== v));
  updateHeader(); closePops();
  if (innerWidth < 1024) sbSet(false);
  hideTip();
  if (DATA_VIEWS.includes(v)) { if (v === 'map') { if (dirty.has('map') || !MAP.svg) renderMap(); } else renderActive(); }
  else if (v === 'st') loadSettings(); else ensure(v);
  try { VIEW_HOOKS[v]?.onShow?.(); } catch (e) { console.error(e); }
  if (focus) { const el = $(focus); el?.focus(); el?.closest('.filter-box')?.classList.add('flash'); setTimeout(() => el?.closest('.filter-box')?.classList.remove('flash'), 1300); }
  syncHash(); svDefault(v); svRenderBtn(v);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) go(b.dataset.t); });

/* =====================================================================
   SANTÉ MULTI-COMPOSANTS
   ===================================================================== */
const hset = (id, s, v, title = '') => { const el = $(id); el.dataset.s = s; const hv = el.querySelector('.hv'); hv.textContent = v; hv.title = title; };
async function loadHealth() {
  try {
    const h = await api('GET', '/api/health');
    document.body.classList.toggle('ro', !!h.ro);
    if (h.version) { const v = $('#appVer'); if (v) v.textContent = 'v' + h.version; }
    hset('#hLapi', h.lapi.ok === false ? 'err' : h.lapi.ok ? 'ok' : '', h.lapi.ok === false ? t('erreur') : h.lapi.fetchMs ? (h.lapi.fetchMs / 1000).toFixed(1) + ' s' : h.lapi.at ? ago(h.lapi.at) : '…', tr(h.lapi.err) || (h.lapi.fetchMs ? T('Durée du dernier chargement complet depuis le LAPI', 'Last full LAPI load time') : ''));
    $('#crumbDot').dataset.s = h.lapi.ok === false ? 'err' : h.lapi.ok ? 'ok' : '';
    hset('#hDocker', h.docker.ok ? 'ok' : 'err', h.docker.ok ? 'OK' : h.docker.socket ? t('erreur') : t('absent'), tr(h.docker.err) || '');
    hset('#hStats', h.stats.ok === false ? 'err' : h.stats.last ? 'ok' : '', h.stats.last ? ago(h.stats.last) : t('jamais'), h.stats.err || '');
    hset('#hDdns', h.ddns.errors ? 'warn' : h.ddns.last ? 'ok' : '', h.ddns.running ? '…' : h.ddns.errors ? h.ddns.errors + ' ' + t('erreur(s)') : h.ddns.last ? ago(h.ddns.last) : t('jamais'));
    hset('#hBl', h.blocklists.running ? 'warn' : h.blocklists.errors ? 'warn' : h.blocklists.last ? 'ok' : '', h.blocklists.running ? t('import…') : h.blocklists.last ? ago(h.blocklists.last) : t('jamais'));
  } catch (e) { hset('#hLapi', 'err', t('erreur'), e.message); }
}

/* =====================================================================
   UTILISATEUR CONNECTÉ / DÉCONNEXION
   ===================================================================== */
async function loadMe() {
  try {
    const me = await api('GET', '/api/me');
    if (!me.auth || me.via !== 'session') return;           // pas de compte (auth désactivée) ou accès script
    $('#whoUser').textContent = me.user; $('#whoUserTop').textContent = me.user; $('#userAv').textContent = String(me.user || '?').slice(0, 1);
    $('#whoRole').textContent = t(me.role === 'ro' ? 'Lecture seule' : 'Administrateur');
    $('#userBox').classList.remove('hide');
  } catch {}
}
$('#logout').onclick = async () => {
  try { await api('POST', '/api/logout'); } catch {}
  try { Object.keys(localStorage).filter(k => k.startsWith('D:')).forEach(k => localStorage.removeItem(k)); } catch {}
  location.replace('/login');
};

/* =====================================================================
   FILTRES : parseur, puces actives, insertion de champs
   ===================================================================== */
function parseQ(q) {
  const O = [[]];
  for (const m of q.matchAll(/(?:(\w+)(:|=|<>)("[^"]*"|\S+)|"([^"]*)"|(\S+))/g)) {
    if (m[5] === 'OR') { O.push([]); continue; }
    if (m[5] === 'AND') continue;
    O[O.length - 1].push(m[1] ? { f: m[1].toLowerCase(), o: m[2], v: m[3].replace(/^"|"$/g, '').toLowerCase() } : { f: null, o: ':', v: (m[4] ?? m[5]).toLowerCase() });
  }
  return O.filter((g, i) => g.length || i === 0);
}
const qv = v => (/[\s"]/.test(v) || !v ? `"${String(v).replace(/"/g, '')}"` : v);
const serQ = O => O.filter(g => g.length).map(g => g.map(c => (c.f ? c.f + c.o : '') + qv(c.v)).join(' AND ')).join(' OR ');
const FLD = {
  ip: a => a.ip, source: a => a.ip, value: a => a.ip, scenario: a => a.scenario, reason: a => a.scenario, country: a => a.cn, as: a => a.as, machine: a => a.m,
  origin: a => a.org, type: a => a.type, decision: a => (a.dec ? 'active' : ''), simulated: a => (a.sim ? 'true' : 'false'), category: a => cat(a.scenario),
};
const tst = (a, c) => {
  const raw = c.f ? (FLD[c.f]?.(a) ?? '') : [a.ip, a.scenario, a.cn, cname(a.cn), a.as, a.m, a.msg].join(' ');
  const s = String(raw).toLowerCase();
  if (c.f === 'country' && c.o !== '<>') { const x = c.v; if (s === x || cname(a.cn).toLowerCase() === x) return true; if (c.o === '=') return false; }
  return c.o === '=' ? s === c.v : c.o === '<>' ? s !== c.v : s.includes(c.v);
};
const filtO = (arr, O) => arr.filter(a => O.some(g => g.every(c => tst(a, c))));
const filt = (arr, q) => { q = (q || '').trim(); if (!q) return arr; return filtO(arr, parseQ(q)); };

/** Puces des conditions actives sous un champ de filtre ; chaque puce se retire d'un clic. */
function renderActiveChips(id) {
  const inp = $('#' + id), box = $('#' + id + 'Act'), q = inp.value.trim();
  inp.closest('.filter-box').classList.toggle('active', !!q);
  if (!q) { box.innerHTML = ''; return; }
  const O = parseQ(q);
  box.innerHTML = O.map((g, gi) => g.map((c, ci) => `<button class="chip${c.o === '<>' ? ' ex' : ''}" data-rmc="${id}|${gi}|${ci}" title="${t('Effacer le filtre')}">${gi && !ci ? '<span class="tx-muted">OR</span> ' : ''}${c.f ? esc(c.f) + ' ' + esc(c.o === ':' ? '∋' : c.o) + ' ' : ''}<b>${esc(c.v)}</b> ✕</button>`).join('')).join('')
    + `<button class="chip reset" data-clear="${id}">${t('Tout effacer')}</button>`;
}
const FILTER_RENDER = { aq: () => { pg('alr').page = 0; RENDER.alr(); }, df: () => { pg('dec').page = 0; RENDER.dec(); } };
function setFilter(id, q) { $('#' + id).value = q; renderActiveChips(id); FILTER_RENDER[id](); }
$$('.syntax').forEach(s => s.insertAdjacentHTML('afterend', `<div class="chips act" id="${s.dataset.target}Act" style="margin-top:8px"></div>`));
document.addEventListener('click', e => {
  const ins = e.target.closest('[data-ins]');
  if (ins) {
    const id = ins.closest('.syntax').dataset.target, inp = $('#' + id);
    const v = inp.value.trim();
    inp.value = (v ? v + ' AND ' : '') + ins.dataset.ins;
    inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    if (/[^:]$/.test(ins.dataset.ins)) { renderActiveChips(id); FILTER_RENDER[id](); }
    return;
  }
  const clr = e.target.closest('[data-clear]');
  if (clr) { setFilter(clr.dataset.clear, ''); $('#' + clr.dataset.clear).focus(); return; }
  const rm = e.target.closest('[data-rmc]');
  if (rm) { const [id, gi, ci] = rm.dataset.rmc.split('|'); const O = parseQ($('#' + id).value); O[+gi].splice(+ci, 1); setFilter(id, serQ(O)); }
});
let fT;
['aq', 'df'].forEach(id => { $('#' + id).addEventListener('input', () => { clearTimeout(fT); fT = setTimeout(() => { renderActiveChips(id); FILTER_RENDER[id](); }, 150); }); });

/** Filtrage croisé : depuis un classement du dashboard vers une vue filtrée. */
function crossFilter(target, q) {
  const id = target === 'dec' ? 'df' : 'aq';
  $('#' + id).value = q; renderActiveChips(id);
  pg(target).page = 0; dirty.add(target);
  go(target, { focus: '#' + id });
}
document.addEventListener('click', e => { const x = e.target.closest('[data-xf]'); if (!x) return; const i = x.dataset.xf.indexOf('|'); crossFilter(x.dataset.xf.slice(0, i), x.dataset.xf.slice(i + 1)); });

/* =====================================================================
   DASHBOARD
   ===================================================================== */
const topN = (a, f, n = 8) => { const m = {}; a.forEach(x => { const k = f(x); if (k) m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n); };
/** Classement : barres de proportion, filtrage croisé au clic (xf), bouton de ban rapide (ban). */
function list(title, r, { ban = false, fmt: f = k => esc(k), xf = null } = {}) {
  const mx = r[0] ? r[0][1] : 1, tot = r.reduce((s, [, v]) => s + v, 0) || 1;
  return `<div class="c"><h3>${t(title)}</h3><div class="rows">${r.map(([k, v], i) => {
    const lbl = f(k), x = xf ? xf(k) : null;
    return `<div class="row"><span class="row-k"><b class="rank">${i + 1}</b>${x ? `<button class="row-link" data-xf="${esc(x)}" title="${t('Cliquer pour filtrer')}">${lbl}</button>` : `<span class="row-label">${lbl}</span>`}</span>
      <span class="row-v">${fmt(v)} <small>${(v / tot * 100).toFixed(0)}%</small>${ban ? `<button class="red xs w" data-qban="${esc(k)}" aria-label="${t('Bannir')} ${esc(k)}">ban</button>` : ''}</span><i style="width:${v / mx * 100}%"></i></div>`;
  }).join('') || `<div class="empty">${t('Aucune donnée')}</div>`}</div></div>`;
}
RENDER.dash = function renderDash() {
  const A = D.alerts, h = +$('#rg').value;
  const kpis = [['Alertes', A.length, 'shield', 'red', 'alr'], ['IPs uniques', new Set(A.map(a => a.ip)).size, 'globe', 'green'], ['Pays', new Set(A.map(a => a.cn).filter(Boolean)).size, 'map', 'blue', 'map'],
    ['Scénarios', new Set(A.map(a => a.scenario)).size, 'layers', 'purple'], ['Bans actifs', D.decisions.length, 'gavel', 'red', 'dec'],
    ['Couverture', A.length ? Math.round(A.filter(a => a.dec > 0).length / A.length * 100) + ' %' : '0 %', 'shield', 'green'], ['Événements', A.reduce((s, a) => s + (a.n || 0), 0), 'activity', 'amber']];
  $('#kpi').innerHTML = kpis.map(([l, v, ic, cl, to]) => `<div class="c kpi${to ? ' link' : ''}"${to ? ` data-t="${to}" role="button" tabindex="0"` : ''}><div class="kpi-icon ${cl}">${ICO[ic]}</div><div><div class="kpi-label">${t(l)}</div><div class="kpi-value">${typeof v === 'number' ? fmt(v) : v}</div></div></div>`).join('');
  const b = h <= 48 ? 1 : h <= 168 ? 6 : 24, N = Math.ceil(h / b), now = Date.now(), bk = Array(N).fill(0);
  A.forEach(a => { const i = N - 1 - Math.floor((now - Date.parse(a.at)) / (b * 36e5)); if (i >= 0 && i < N) bk[i]++; });
  const start = i => now - (N - i) * b * 36e5;
  barChart($('#ts'), bk, {
    aria: t('Alertes dans le temps'), foot: `max ${fmt(Math.max(...bk, 0))} / ${b} h`,
    label: i => { const s = new Date(start(i)), e = new Date(start(i) + b * 36e5); return s.toLocaleString(DTL(), { dateStyle: 'short', timeStyle: 'short' }) + ' → ' + e.toLocaleTimeString(DTL(), { timeStyle: 'short' }); },
  });
  const ipCn = new Map(A.map(a => [a.ip, a.cn]));
  const D_ = D.decisions;
  $('#tops').innerHTML =
    list('Top scénarios', topN(A, a => a.scenario), { xf: k => 'alr|scenario=' + qv(k) }) +
    list('Top catégories', topN(A, a => cat(a.scenario)), { fmt: k => `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${COL[k]}"></span> ${esc(k)}`, xf: k => 'alr|category=' + qv(k) }) +
    list('Top pays', topN(A, a => a.cn), { fmt: cc, xf: k => 'alr|country=' + qv(k) }) +
    list('Top AS / hébergeurs', topN(A, a => a.as), { xf: k => 'alr|as=' + qv(k) }) +
    list('Top pays bannis', topN(D_, d => d.cn), { fmt: cc, xf: k => 'dec|country=' + qv(k) }) +
    list('Top IPs', topN(A, a => a.ip, 10), { ban: true, fmt: k => `${flagImg(ipCn.get(k))} <span class="ip">${esc(k)}</span>`, xf: k => 'alr|ip=' + qv(k) }) +
    list('Bans actifs par type/origine', topN(D_, d => d.type + ' · ' + d.origin), { xf: k => { const [ty, or] = k.split(' · '); return `dec|type=${qv(ty)} AND origin=${qv(or)}`; } }) +
    list('Alertes par heure du jour (UTC)', topN(A, a => String(new Date(a.at).getUTCHours()).padStart(2, '0') + 'h', 24).sort());
};
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.kpi.link')) { e.preventDefault(); go(e.target.dataset.t); } });

/* =====================================================================
   ACTIONS RAPIDES : ban, débannissement, allowlist, détail IP / alerte
   ===================================================================== */
const DURS = ['1h', '24h', '7d', '30d'], TYPES = ['ban', 'captcha', 'throttle'];
function banDlg(ip = '', { reason = '' } = {}) {
  let dur = '24h', type = 'ban';
  const seg = (name, vals, cur) => `<div class="seg" role="group" data-seg="${name}">${vals.map(v => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${v}</button>`).join('')}</div>`;
  openModal(`<h3 id="mdTitle">${t('Ban rapide')}</h3><form id="qbForm" class="form-grid">
    <div class="field"><label for="qbIp">${t('IP ou plage')}</label><input id="qbIp" value="${esc(ip)}" class="mono" spellcheck="false" ${ip ? '' : 'autofocus'} required></div>
    <div class="field"><label>${t('Durée')}</label><div class="toolbar">${seg('dur', DURS, dur)}<input id="qbDur" class="w-sm" placeholder="12h" aria-label="${t('Durée personnalisée')}"></div></div>
    <div class="field"><label>${t('Type')}</label>${seg('type', TYPES, type)}</div>
    <div class="field"><label for="qbR">${t('Raison')}</label><input id="qbR" value="${esc(reason || t('ban manuel (web-ui)'))}" maxlength="120"></div>
    <div class="md-actions"><button type="button" data-md="no">${t('Annuler')}</button><button type="submit" class="red" ${ip ? 'autofocus' : ''}>${t('Bannir')}</button></div></form>`, { size: 'sm' });
  $('#qbForm').addEventListener('click', e => {
    const b = e.target.closest('[data-seg] button'); if (!b) return;
    const g = b.closest('[data-seg]'); g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    if (g.dataset.seg === 'dur') { dur = b.dataset.v; $('#qbDur').value = ''; } else type = b.dataset.v;
  });
  $('#qbForm').onsubmit = async e => {
    e.preventDefault();
    const d = $('#qbDur').value.trim() || dur, target = $('#qbIp').value.trim();
    const btn = e.submitter; if (btn) btn.disabled = true;
    const body = { ip: target, duration: d, type, reason: $('#qbR').value.trim() };
    try { await postBan(body); if (mdOpen()) closeModal(true); toast(`${t('IP bannie')} : ${target} (${type}, ${d})`); load(); }
    catch (x) { if (!x.cancelled) fail(x); if (btn?.isConnected) btn.disabled = false; }
  };
}
/** Envoie un ban ; si le serveur refuse un auto-ban (409), demande une confirmation explicite puis force. */
async function postBan(body) {
  try { return await api('POST', '/api/ban', body); }
  catch (e) {
    if (e.status !== 409) throw e;
    const ok = await confirmDlg({ title: t('Bannir votre propre IP ?'), body: esc(e.message), target: [['IP', body.ip]], ok: t('Bannir quand même'), danger: true });
    if (!ok) { const c = new Error(t('Annulé')); c.cancelled = true; throw c; }
    return api('POST', '/api/ban', { ...body, force: true });
  }
}
async function unbanDecision(id, value) {
  if (!await confirmDlg({ title: t('Débannir cette décision ?'), target: [[t('Valeur'), value], [t('Identifiant'), '#' + id]], ok: t('Débannir'), danger: true })) return false;
  try { await api('DELETE', '/api/decision/' + id); toast(t('IP débannie') + ' : ' + (value || '#' + id)); load(); return true; } catch (e) { fail(e); return false; }
}
async function alQuickDlg(ip) {
  let lists = LOADERS.al.data?.lists;
  if (!lists) { try { lists = (await api('GET', '/api/allowlists')).lists; } catch (e) { return fail(e); } }
  const names = lists.map(l => l.name); if (!names.length) names.push('home-ddns');
  openModal(`<h3 id="mdTitle">${t('Ajouter à l\'allowlist')}</h3><form id="aqForm2" class="form-grid">
    <div class="field"><label for="aqL">${t('Liste')}</label><select id="aqL">${names.map(n => `<option>${esc(n)}</option>`).join('')}</select></div>
    <div class="field"><label for="aqV">${t('Valeur')}</label><input id="aqV" value="${esc(ip)}" class="mono"></div>
    <div class="field"><label for="aqDs">${t('Description')}</label><input id="aqDs" maxlength="120"></div>
    <div class="field"><label for="aqE">${t('Expiration')}</label><input id="aqE" placeholder="7d" class="w-sm"></div>
    <div class="md-actions"><button type="button" data-md="no">${t('Annuler')}</button><button type="submit" class="on" autofocus>${t('Ajouter')}</button></div></form>`, { size: 'sm' });
  $('#aqForm2').onsubmit = async e => {
    e.preventDefault();
    try { await api('POST', '/api/allowlists/add', { list: $('#aqL').value, value: $('#aqV').value.trim(), description: $('#aqDs').value, expiration: $('#aqE').value.trim() }); closeModal(true); toast(t('Action effectuée')); LOADERS.al.at = 0; load(); }
    catch (x) { fail(x); }
  };
}
const infoCell = (l, v) => `<div><div class="il">${t(l)}</div><div class="iv">${v}</div></div>`;
function decisionsBlock(info) {
  return `<div class="md-section"><h4>${t('Décisions actives sur cette IP')}</h4>${info?.decisions?.length
    ? `<div class="tw"><table><tr><th>${t('Valeur')}</th><th>${t('Type')}</th><th>${t('Origine')}</th><th>${t('Scénario')}</th><th>${t('Date du ban')}</th><th>${t('Durée restante')}</th><th></th></tr>${info.decisions.map(d => `<tr><td class="ip">${esc(d.value)}</td><td>${dtag(d)}</td><td>${esc(d.origin)}${d.ext ? ' <span class="badge sim">ext</span>' : ''}</td><td>${esc(d.scenario)}</td><td>${fd(d.at)}</td><td title="${esc(d.duration)}">${fmtDur(d.duration)}</td><td class="n"><button class="xs w" data-undec="${esc(d.id)}|${esc(d.value)}">${t('Débannir')}</button></td></tr>`).join('')}</table></div>`
    : `<div class="empty" style="padding:10px">${t('Aucune décision active')}</div>`}</div>`;
}
const ipActions = ip => `<button data-copy="${esc(ip)}">${ICO.copy} ${t('Copier l\'IP')}</button><button class="w" data-alq="${esc(ip)}">${t('Ajouter à l\'allowlist')}</button><button class="red w" data-qban="${esc(ip)}">${t('Bannir')}</button>`;

async function ipDlg(ip) {
  openModal(`<h3 id="mdTitle" class="ip">${esc(ip)}</h3><div class="empty">${t('Chargement…')}</div>`);
  let info;
  try { info = await api('GET', '/api/ipinfo?ip=' + encodeURIComponent(ip)); } catch (e) { info = { decisions: [], alerts: [], err: e.message }; }
  if (!mdOpen()) return;
  $('#mdb').innerHTML = `<h3 id="mdTitle" class="ip">${esc(ip)} <button class="xs copy-btn" data-copy="${esc(ip)}" aria-label="${t('Copier l\'IP')}">${ICO.copy}</button></h3>
    <div class="info-grid">${infoCell('Pays', cc(info.cn))}${infoCell('AS', esc(info.as || '-') + (info.asn ? ` <span class="tx-muted">AS${esc(info.asn)}</span>` : ''))}${infoCell('Plage', `<span class="ip">${esc(info.range || '-')}</span>`)}</div>
    ${info.geo === 'ipwho.is' ? `<p class="help" style="margin-top:-6px">${t('Pays et AS fournis par ipwho.is (IP inconnue des alertes CrowdSec).')}</p>` : ''}
    ${info.err ? `<div class="alert-warn">${esc(info.err)}</div>` : ''}${decisionsBlock(info)}
    <div class="md-section"><h4>${t('Alertes récentes de cette IP')}</h4>${info.alerts?.length ? `<div class="tw"><table><tr><th>#</th><th>${t('Date')}</th><th>${t('Scénario')}</th><th>${t('Machine')}</th></tr>${info.alerts.map(a => `<tr data-ad="${esc(a.id)}" tabindex="0"><td class="tx-muted">${esc(a.id)}</td><td>${fd(a.at)}</td><td>${esc(a.scenario)}</td><td>${esc(a.m)}</td></tr>`).join('')}</table></div>` : `<div class="empty" style="padding:10px">${t('Aucune alerte')}</div>`}</div>
    <div class="md-actions"><button data-md="no">${t('Fermer')}</button>${ipActions(ip)}</div>`;
}
async function showAlert(id) {
  openModal(`<h3 id="mdTitle">#${esc(id)}</h3><div class="empty">${t('Chargement…')}</div>`);
  try {
    const a = await api('GET', '/api/alert/' + id);
    const ip = a.source?.ip || a.source?.value || '';
    const info = ip ? await api('GET', '/api/ipinfo?ip=' + encodeURIComponent(ip)).catch(() => null) : null;
    if (!mdOpen()) return;
    $('#mdb').innerHTML = `<h3 id="mdTitle">#${esc(a.id)} · ${esc(a.scenario)}</h3><p class="tx-muted" style="margin:0">${esc(a.message)}</p>
      <div class="info-grid">${infoCell('IP', `<span class="ip">${esc(ip)}</span> <button class="xs copy-btn" data-copy="${esc(ip)}" aria-label="${t('Copier l\'IP')}">${ICO.copy}</button>`)}${infoCell('Pays', cc(a.source?.cn))}${infoCell('AS', esc(a.source?.as_name || '-'))}
        ${infoCell('Catégorie', esc(cat(a.scenario)))}${infoCell('Machine', esc(a.machine || '-'))}${infoCell('Date', fd(a.at))}</div>
      ${decisionsBlock(info)}
      <div class="md-section"><h4>${t('Événements (25 max)')}</h4>${(a.events || []).slice(0, 25).map(e => `<div class="md-event"><small>${fd(e.timestamp)}</small><br>${(e.meta || []).map(m => `<code>${esc(m.key)}</code> = ${esc(String(m.value).slice(0, 300))}`).join('<br>')}</div>`).join('') || `<div class="empty" style="padding:10px">${t('Aucune donnée')}</div>`}</div>
      <div class="md-actions"><button data-md="no">${t('Fermer')}</button><button class="w" data-ardel="${esc(a.id)}">${t('Supprimer l\'alerte')}</button>${ip ? ipActions(ip) : ''}</div>`;
  } catch (e) { closeModal(false); fail(e); }
}
document.addEventListener('click', async e => {
  const q = e.target.closest('[data-qban]'); if (q) { banDlg(q.dataset.qban); return; }
  const alq = e.target.closest('[data-alq]'); if (alq) { alQuickDlg(alq.dataset.alq); return; }
  const ipd = e.target.closest('[data-ipd]'); if (ipd) { ipDlg(ipd.dataset.ipd); return; }
  const un = e.target.closest('[data-undec]');
  if (un) { const [id, v] = un.dataset.undec.split('|'); const wasOpen = mdOpen() ? $('#mdTitle')?.textContent : null; if (await unbanDecision(id, v) && wasOpen) un.closest('tr')?.remove(); return; }
  const ad = e.target.closest('[data-ardel]');
  if (ad) {
    const id = ad.dataset.ardel;
    if (await confirmDlg({ title: t('Supprimer cette alerte ?'), target: [['#', id]], ok: t('Supprimer'), danger: true })) {
      try { await api('DELETE', '/api/alert/' + id); toast(t('Alerte supprimée')); load(); } catch (x) { fail(x); }
    }
    return;
  }
  const r = e.target.closest('tr[data-ad]'); if (r && !e.target.closest('button')) showAlert(r.dataset.ad);
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('tr[data-ad]')) { e.preventDefault(); showAlert(e.target.dataset.ad); } });

/* =====================================================================
   TRI, EXPORTS
   ===================================================================== */
let decSort = { k: 'id', d: -1 }, alrSort = { k: 'id', d: -1 };
const sortArrow = (k, s) => (s.k === k ? (s.d > 0 ? ' ▲' : ' ▼') : '');
const ariaSort = (k, s) => `aria-sort="${s.k === k ? (s.d > 0 ? 'ascending' : 'descending') : 'none'}"`;
const cmpVals = (x, y) => (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').toLowerCase().localeCompare(String(y ?? '').toLowerCase(), LOC()));
/** Durée Go (« 17491h44m9s », « -3m ») -> secondes. */
const durSec = v => { const m = String(v || '').match(/^(-)?(?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/); if (!m) return 0; const n = (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0); return m[1] ? -n : n; };
/** Durée lisible : « 728 j 19 h », « 4 h 36 min », « 12 min ». */
function fmtDur(v) {
  const s = durSec(v); if (!s) return esc(v || '-');
  const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  const J = T('j', 'd');
  return d ? `${fmt(d)} ${J}${h ? ' ' + h + ' h' : ''}` : h ? `${h} h${m ? ' ' + m + ' min' : ''}` : `${m || 1} min`;
}
const DEC_VAL = { value: d => d.value || '', type: d => d.type || '', scenario: d => d.scenario || '', origin: d => d.origin || '', cn: d => cname(d.cn), at: d => Date.parse(d.at) || 0, duration: d => durSec(d.duration), id: d => +d.id || 0 };
const ALR_VAL = { id: a => +a.id || 0, at: a => Date.parse(a.at) || 0, scenario: a => a.scenario || '', ip: a => a.ip || '', cn: a => cname(a.cn), as: a => a.as || '', m: a => a.m || '', org: a => a.org || '', dec: a => +a.dec || 0 };
const GRP_VAL = { ip: x => x.ip || '', cn: x => cname(x.cn), as: x => x.as || '', n: x => x.n || 0, at: x => Date.parse(x.at) || 0 };
const sortBy = (arr, map, s) => { const f = map[s.k] || Object.values(map)[0]; return arr.slice().sort((a, b) => cmpVals(f(a), f(b)) * s.d); };
const thSort = (cols, s, attr) => cols.map(([k, l]) => `<th class="sortable" data-${attr}="${k}" ${ariaSort(k, s)} tabindex="0"><span>${t(l)}</span>${sortArrow(k, s)}</th>`).join('');
function download(name, type, content) {
  const blob = new Blob([content], { type }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function downloadCsv(name, headers, rows) {
  // Anti « CSV injection » : une cellule commençant par = + - @ ou tabulation serait exécutée comme formule.
  const q = v => { let x = String(v ?? ''); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };
  download(name, 'text/csv;charset=utf-8', '﻿' + [headers, ...rows].map(r => r.map(q).join(',')).join('\r\n'));
}
const stamp = () => new Date().toISOString().slice(0, 10);
document.addEventListener('click', e => {
  const ds = e.target.closest('[data-dsort]'); if (ds) { const k = ds.dataset.dsort; decSort = { k, d: decSort.k === k ? -decSort.d : 1 }; RENDER.dec(); return; }
  const as = e.target.closest('[data-asort]'); if (as) { const k = as.dataset.asort; alrSort = { k, d: alrSort.k === k ? -alrSort.d : 1 }; RENDER.alr(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('th.sortable')) e.target.click(); });

/* =====================================================================
   DÉCISIONS
   ===================================================================== */
/** Décisions avant filtre de requête (champs alignés sur ceux des alertes, doublons masqués si demandé). */
function decBase() {
  let R = D.decisions.map(d => ({ ...d, ip: d.value, org: d.origin }));
  if ($('#dh').checked) { const s = new Set(); R = R.filter(d => { const k = d.value + d.type; return s.has(k) ? false : (s.add(k), true); }); }
  return R;
}
const decData = () => sortBy(filt(decBase(), $('#df').value), DEC_VAL, decSort);
PG_RENDER.dec = RENDER.dec = function renderDec() {
  const R = decData();
  $('#dn').textContent = R.length === D.decisions.length ? fmt(D.decisions.length) : fmt(R.length) + ' / ' + fmt(D.decisions.length);
  const head = '<tr>' + thSort([['value', 'IP'], ['type', 'Type'], ['scenario', 'Scénario'], ['origin', 'Origine'], ['cn', 'Pays'], ['at', 'Date du ban'], ['duration', 'Durée restante']], decSort, 'dsort') + '<th></th></tr>';
  const rows = pageSlice('dec', R).map(d => `<tr><td class="ip"><button class="row-link ip" data-ipd="${esc(d.value)}">${esc(d.value)}</button></td><td>${dtag(d)}</td><td>${esc(d.scenario)}</td><td>${esc(d.origin)}${d.ext ? ' <span class="badge sim">ext</span>' : ''}</td><td>${cc(d.cn)}</td><td>${fd(d.at)}</td><td title="${esc(d.duration)}">${fmtDur(d.duration)}</td><td class="n"><span class="row-actions"><button class="xs w" data-undec="${esc(d.id)}|${esc(d.value)}">${t('Débannir')}</button></span></td></tr>`).join('');
  $('#dt').innerHTML = head + (rows || `<tr class="empty-row"><td colspan="8">${t('Aucune décision')}</td></tr>`);
  $('#dtMore').innerHTML = pagerHtml('dec', R.length);
  renderFacets('dec', R, decBase); syncHashSoon();
};
$('#dh').onchange = () => { pg('dec').page = 0; RENDER.dec(); };
$('#bb').onclick = async () => {
  const ip = $('#bi').value.trim(), d = $('#bd').value.trim(), ty = $('#bt').value, r = $('#br').value.trim();
  if (!ip) { $('#bi').focus(); return; }
  if (!await confirmDlg({ title: t('Bannir') + ' ?', target: [['IP', ip], [t('Type'), ty], [t('Durée'), d], [t('Raison'), r]], ok: t('Bannir'), danger: true })) return;
  try { await postBan({ ip, duration: d, type: ty, reason: r }); toast(t('IP bannie') + ' : ' + ip); $('#bi').value = ''; load(); } catch (e) { if (!e.cancelled) fail(e); }
};
$('#bi').addEventListener('keydown', e => { if (e.key === 'Enter') $('#bb').click(); });
$('#decExport').onclick = () => downloadCsv('decisions-' + stamp() + '.csv', ['IP', t('Type'), t('Scénario'), t('Origine'), t('Pays'), t('Date du ban'), t('Durée restante')], decData().map(d => [d.value, d.type, d.scenario, d.origin, cname(d.cn), d.at || '', d.duration]));
$('#decExportJ').onclick = () => download('decisions-' + stamp() + '.json', 'application/json', JSON.stringify(decData().map(({ ip, org, ...d }) => d), null, 1));

/* =====================================================================
   ALERTES
   ===================================================================== */
const alrData = () => sortBy(filt(D.alerts, $('#aq').value), ALR_VAL, alrSort);
PG_RENDER.alr = RENDER.alr = function renderALR() {
  const L = alrData();
  $('#ac').textContent = fmt(L.length) + ' ' + t('alerte(s)') + (L.length !== D.alerts.length ? ' / ' + fmt(D.alerts.length) : '');
  const grp = $('#ag').checked;
  $('#alrTabN').textContent = fmt(L.length); $('#alrTabIpN').textContent = fmt(new Set(L.map(a => a.ip)).size);
  $('#alrTabList').setAttribute('aria-selected', String(!grp)); $('#alrTabIp').setAttribute('aria-selected', String(grp));
  renderFacets('alr', L, () => D.alerts); syncRangeChips(); syncHashSoon();
  if (grp) {
    const g = {};
    L.forEach(a => { const x = g[a.ip] = g[a.ip] || { ip: a.ip, cn: a.cn, as: a.as, n: 0, sc: new Set(), at: a.at }; x.n++; x.sc.add(a.scenario); if (Date.parse(a.at) > Date.parse(x.at)) x.at = a.at; });
    const G = sortBy(Object.values(g), GRP_VAL, GRP_VAL[alrSort.k] ? alrSort : { k: 'n', d: -1 });
    const head = '<tr>' + thSort([['ip', 'IP'], ['cn', 'Pays'], ['as', 'AS'], ['n', 'Alertes']], alrSort, 'asort') + `<th>${t('Scénarios')}</th>` + thSort([['at', 'Dernière']], alrSort, 'asort') + '<th></th></tr>';
    const rows = pageSlice('alr', G).map(x => `<tr><td class="ip"><button class="row-link ip" data-ipd="${esc(x.ip)}">${esc(x.ip)}</button></td><td>${cc(x.cn)}</td><td>${esc(x.as)}</td><td class="n">${fmt(x.n)}</td><td>${esc([...x.sc].join(', '))}</td><td>${fd(x.at)}</td><td class="n"><button class="red xs w" data-qban="${esc(x.ip)}">ban</button></td></tr>`).join('');
    $('#at').innerHTML = head + (rows || `<tr class="empty-row"><td colspan="7">${t('Aucune alerte')}</td></tr>`);
    $('#atMore').innerHTML = pagerHtml('alr', G.length);
  } else {
    const head = '<tr>' + thSort([['id', '#'], ['at', 'Date'], ['scenario', 'Scénario'], ['ip', 'IP'], ['cn', 'Pays'], ['as', 'AS'], ['m', 'Machine'], ['org', 'Origine'], ['dec', 'Déc.']], alrSort, 'asort') + '</tr>';
    const rows = pageSlice('alr', L).map(a => `<tr data-ad="${esc(a.id)}" tabindex="0"><td class="tx-muted">${esc(a.id)}</td><td>${fd(a.at)}</td><td>${esc(a.scenario)}${a.sim ? ` <span class="badge sim">${t('simulé')}</span>` : ''}</td><td class="ip">${esc(a.ip)}</td><td>${cc(a.cn)}</td><td>${esc(a.as)}</td><td>${esc(a.m)}</td><td>${esc(a.org)}</td><td class="n">${esc(a.dec || '')}</td></tr>`).join('');
    $('#at').innerHTML = head + (rows || `<tr class="empty-row"><td colspan="9">${t('Aucune alerte')}</td></tr>`);
    $('#atMore').innerHTML = pagerHtml('alr', L.length);
  }
};
$('#ag').onchange = () => { pg('alr').page = 0; RENDER.alr(); };
/* Onglets « Alertes / Grouper par IP » (pilotent la case #ag, conservée comme source de vérité) */
document.addEventListener('click', e => { const b = e.target.closest('[data-agv]'); if (!b) return; const g = b.dataset.agv === '1'; if ($('#ag').checked !== g) { $('#ag').checked = g; $('#ag').onchange(); } });
/* Sélecteur de période (puces) : reflète et pilote la période globale #rg */
function syncRangeChips() { $$('#alrRange [data-rgv]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rgv === $('#rg').value))); }
document.addEventListener('click', e => { const b = e.target.closest('[data-rgv]'); if (!b || $('#rg').value === b.dataset.rgv) return; $('#rg').value = b.dataset.rgv; $('#rg').dispatchEvent(new Event('change')); syncRangeChips(); syncHashSoon(); });
document.addEventListener('click', e => {
  const c = e.target.closest('[data-qf]'); if (!c) return;
  const i = c.dataset.qf.indexOf('|'), f = c.dataset.qf.slice(0, i), v = c.dataset.qf.slice(i + 1), cur = $('#aq').value.trim();
  setFilter('aq', (cur ? cur + ' AND ' : '') + f + '=' + qv(v));
});
$('#alrExport').onclick = () => downloadCsv('alerts-' + stamp() + '.csv', ['#', t('Date'), t('Scénario'), 'IP', t('Pays'), 'AS', t('Machine'), t('Origine'), t('Déc.'), t('Simulé')], alrData().map(a => [a.id, a.at, a.scenario, a.ip, cname(a.cn), a.as, a.m, a.org, a.dec, a.sim ? 'yes' : 'no']));
$('#alrExportJ').onclick = () => download('alerts-' + stamp() + '.json', 'application/json', JSON.stringify(alrData(), null, 1));

/* =====================================================================
   VISUALISEUR À FACETTES (Alertes, Décisions)
   Chaque valeur : clic = inclure (champ=valeur, une seule par champ), « − » = exclure (champ<>valeur).
   Comptes « à facettes » : pour chaque champ, la liste est filtrée par toutes les conditions sauf celles
   portant sur ce champ, ce qui permet de basculer d'une valeur à l'autre sans vider le filtre.
   ===================================================================== */
const FACETS = {
  alr: { inp: 'aq', el: '#alrFacets', defs: [
    ['ip', 'IP source', a => a.ip, 'ip'], ['as', 'AS source', a => a.as], ['country', 'Pays', a => a.cn, 'cc'],
    ['scenario', 'Scénarios', a => a.scenario], ['machine', 'Machines', a => a.m], ['origin', 'Origine', a => a.org]] },
  dec: { inp: 'df', el: '#decFacets', defs: [
    ['type', 'Type', d => d.type, 'type'], ['origin', 'Origine', d => d.origin], ['scenario', 'Scénarios', d => d.scenario],
    ['country', 'Pays', d => d.cn, 'cc'], ['as', 'AS source', d => d.as]] },
};
const FMORE = new Set();                 // facettes dépliées (« vue|champ »)
const FACET_N = 6, FACET_MAX = 25;
function facetLabel(kind, v) {
  if (kind === 'cc') return `${flagImg(v)}<span>${esc(cname(v))}</span>`;
  if (kind === 'ip') return `<span class="ip">${esc(v)}</span>`;
  if (kind === 'type') return `<span class="badge ${esc(String(v).toLowerCase())}">${esc(v)}</span>`;
  return `<span>${esc(v)}</span>`;
}
function renderFacets(view, L, base) {
  const F = FACETS[view], box = $(F.el); if (!box) return;
  const O = parseQ($('#' + F.inp).value || '');
  let B;
  box.innerHTML = F.defs.map(([f, title, get, kind]) => {
    const m = new Map();
    const others = O.map(g => g.filter(c => c.f !== f));
    const src = others.some((g, i) => g.length !== O[i].length) ? filtO(B ??= base(), others) : L;
    for (const a of src) { const k = get(a); if (k !== undefined && k !== null && k !== '') m.set(k, (m.get(k) || 0) + 1); }
    const conds = O.flat().filter(c => c.f === f && (c.o === '=' || c.o === '<>'));
    const st = v => { const x = String(v).toLowerCase(); const c = conds.find(c => c.v === x); return c ? (c.o === '=' ? 'in' : 'ex') : ''; };
    const all = [...m.entries()].sort((a, b) => b[1] - a[1]);
    const open = FMORE.has(view + '|' + f), shown = all.slice(0, open ? FACET_MAX : FACET_N);
    for (const e of all) if (st(e[0]) && !shown.includes(e)) shown.push(e);                       // valeur active hors du top
    for (const c of conds) if (c.o === '<>' && !shown.some(([k]) => String(k).toLowerCase() === c.v)) shown.push([c.v, 0]);  // valeur exclue (absente des résultats)
    const mx = all[0]?.[1] || 1;
    const rows = shown.map(([v, n]) => {
      const s_ = st(v), lbl = kind === 'cc' ? cname(v) : String(v);
      return `<li class="fv ${s_}"><button class="fv-main" data-fx="${view}|${f}|in|${esc(v)}" aria-pressed="${s_ === 'in'}" title="${esc((s_ === 'in' ? t('Retirer le filtre') : t('Inclure')) + ' : ' + lbl)}"><span class="fv-ck" aria-hidden="true">${s_ === 'ex' ? '−' : '✓'}</span><span class="fv-lbl">${facetLabel(kind, v)}</span><span class="fv-n">${n ? fmt(n) : '–'}</span>${n ? `<i style="--p:${Math.max(n / mx, .02).toFixed(3)}"></i>` : ''}</button><button class="fv-ex" data-fx="${view}|${f}|ex|${esc(v)}" aria-pressed="${s_ === 'ex'}" aria-label="${esc(t('Exclure') + ' ' + lbl)}" title="${esc((s_ === 'ex' ? t('Retirer l\'exclusion') : t('Exclure')) + ' : ' + lbl)}">−</button></li>`;
    }).join('');
    const more = all.length > FACET_N ? `<button class="facet-more" data-fmore="${view}|${f}" aria-expanded="${open}">${open ? t('Afficher moins') : t('Afficher plus') + ` (${fmt(Math.min(all.length, FACET_MAX) - FACET_N)})`}</button>` : '';
    return `<div class="facet" data-facet="${f}"><div class="facet-h"><span>${t(title)}</span><small>${fmt(all.length)}</small></div><ul>${rows || `<li class="facet-empty">${t('Aucune donnée')}</li>`}</ul>${more}</div>`;
  }).join('');
}
/** Inclut / exclut une valeur dans la requête de la vue (appliqué à chaque groupe OR). */
function facetToggle(view, f, mode, v) {
  const id = FACETS[view].inp, O = parseQ($('#' + id).value || ''), x = String(v).toLowerCase(), op = mode === 'in' ? '=' : '<>';
  const had = O.some(g => g.some(c => c.f === f && c.o === op && c.v === x));
  for (const g of O) {
    for (let i = g.length - 1; i >= 0; i--) { const c = g[i]; if (c.f === f && (c.v === x || (!had && op === '=' && c.o === '='))) g.splice(i, 1); }
    if (!had) g.push({ f, o: op, v: x });
  }
  setFilter(id, serQ(O));
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fx]');
  if (b) { const p = b.dataset.fx.split('|'); facetToggle(p[0], p[1], p[2], p.slice(3).join('|')); return; }
  const m = e.target.closest('[data-fmore]');
  if (m) { const k = m.dataset.fmore; FMORE.has(k) ? FMORE.delete(k) : FMORE.add(k); RENDER[k.split('|')[0]](); $(`[data-fmore="${k}"]`)?.focus(); }
});
/* Sur petit écran, le visualiseur est replié par défaut. */
if (innerWidth < 1181) $$('details.facets').forEach(d => { d.open = false; });

/* =====================================================================
   ÉTAT DES VUES FILTRABLES : lecture / application (vues enregistrées + liens partageables)
   hash : #<vue>?q=<requête>&<clé courte>=<valeur>… ; opts enregistrées avec des clés lisibles.
   ===================================================================== */
const bool = v => v === true || v === 1 || v === '1' || v === 'true';
const hasOpt = (sel, v) => [...$(sel).options].some(o => o.value === String(v));
const rgLabel = h => ({ 1: '1 h', 6: '6 h', 24: '24 h', 48: '48 h', 168: t('7 j'), 720: t('30 j') }[h] || h + ' h');
const SVIEW = {
  alr: {
    keys: { g: 'groupByIp', r: 'range' },
    get: () => ({ q: $('#aq').value.trim(), opts: { groupByIp: $('#ag').checked, range: $('#rg').value } }),
    empty: () => !$('#aq').value.trim(),
    set(q, o) {
      $('#aq').value = q || ''; renderActiveChips('aq');
      if ('groupByIp' in o) $('#ag').checked = bool(o.groupByIp);
      if (o.range != null && String(o.range) !== $('#rg').value && hasOpt('#rg', o.range)) { $('#rg').value = String(o.range); if (started) $('#rg').dispatchEvent(new Event('change')); }
      pg('alr').page = 0; dirty.add('alr'); if (tab === 'alr') renderActive();
    },
    sum: o => [o.groupByIp != null && bool(o.groupByIp) ? t('Groupé par IP') : '', o.range ? rgLabel(o.range) : ''],
  },
  dec: {
    keys: { dh: 'hideDup' },
    get: () => ({ q: $('#df').value.trim(), opts: { hideDup: $('#dh').checked } }),
    empty: () => !$('#df').value.trim(),
    set(q, o) { $('#df').value = q || ''; renderActiveChips('df'); if ('hideDup' in o) $('#dh').checked = bool(o.hideDup); pg('dec').page = 0; dirty.add('dec'); if (tab === 'dec') renderActive(); },
    sum: o => [bool(o.hideDup) ? t('Sans doublons') : ''],
  },
  map: {
    keys: { p: 'period', c: 'country', arc: 'arcInfo' },
    get: () => ({ q: $('#mq').value.trim(), opts: { period: $('#mapRange').value, country: MAP.cf || '', arcInfo: $('#arcInfo').checked } }),
    empty: () => !$('#mq').value.trim() && !MAP.cf,
    set(q, o) {
      $('#mq').value = q || '';
      if (o.period != null && hasOpt('#mapRange', o.period)) { $('#mapRange').value = String(o.period); ls.set('mapRange', $('#mapRange').value); }
      if ('country' in o) MAP.cf = /^[A-Za-z]{2}$/.test(o.country || '') ? String(o.country).toUpperCase() : '';
      if ('arcInfo' in o) { $('#arcInfo').checked = bool(o.arcInfo); ls.set('arcInfo', $('#arcInfo').checked ? '1' : '0'); }
      pg('map').page = 0; dirty.add('map'); if (tab === 'map') renderMap();
    },
    sum: o => [o.period && o.period !== '0' ? rgLabel(o.period) : '', o.country ? cname(o.country) : '', o.arcInfo != null && !bool(o.arcInfo) ? t('Sans infobulles') : ''],
  },
  hs: {
    keys: { r: 'range' },
    get: () => ({ q: '', opts: { range: $('#hr').value } }),
    empty: () => true,
    set(q, o) { if (o.range != null && hasOpt('#hr', o.range)) $('#hr').value = String(o.range); if (tab === 'hs' && LOADERS.hs.data) renderHS(); },
    sum: o => [o.range ? o.range + ' ' + t('jours') : ''],
  },
};
/** Paramètres de hash d'une vue (seulement ce qui diffère des valeurs par défaut, sauf la période). */
function viewParams(v) {
  const S = SVIEW[v]; if (!S) return '';
  const { q, opts } = S.get(), p = new URLSearchParams();
  if (q) p.set('q', q);
  for (const [k, name] of Object.entries(S.keys)) {
    const val = opts[name];
    if (typeof val === 'boolean') { if (val !== (name === 'arcInfo')) p.set(k, val ? '1' : '0'); }
    else if (val !== '' && val != null && !(name === 'period' && val === '0')) p.set(k, String(val));
  }
  return p.toString();
}
function hashFor(v) { const p = viewParams(v); return '#' + v + (p ? '?' + p : ''); }
let started = false, hashT;
function syncHash() {
  if (!started) return;
  const h = hashFor(tab);
  if (location.hash !== h) { try { history.replaceState(null, '', h); } catch {} }
  svRenderBtn(tab);
}
const syncHashSoon = () => { clearTimeout(hashT); hashT = setTimeout(syncHash, 120); };
/** Lit « #vue?… » ; renvoie { v, q, opts, explicit } ou null. */
function parseHash(h = location.hash) {
  const m = /^#([a-z][a-z0-9-]{1,30})(?:\?(.*))?$/.exec(h || ''); if (!m || !TABS.includes(m[1])) return null;
  const v = m[1], S = SVIEW[v], p = new URLSearchParams(m[2] || ''), opts = {};
  if (S) for (const [k, name] of Object.entries(S.keys)) if (p.has(k)) opts[name] = p.get(k);
  return { v, q: p.get('q') || '', opts, explicit: !!(S && m[2]) };
}
function applyHash(startup) {
  const H = parseHash(); if (!H) return false;
  if (H.explicit) { SV.fromUrl.add(H.v); SVIEW[H.v].set(H.q, H.opts); }
  if (startup || tab !== H.v) go(H.v); else syncHash();
  return true;
}
addEventListener('hashchange', () => { if (applyHash()) closePops(); });

/* =====================================================================
   VUES ENREGISTRÉES (filtres sauvegardés côté serveur, par vue)
   API : GET /api/filters?view=… · POST /api/filters {name, view, q, opts, isDefault} · DELETE /api/filters?name=…&view=…
   Compatibilité : une réponse contenant toutes les vues (ou des filtres sans « view » = alr) est filtrée ici.
   ===================================================================== */
const SV = { list: {}, at: {}, p: {}, defDone: new Set(), fromUrl: new Set() };
const svNorm = (v, r) => (Array.isArray(r) ? r : Array.isArray(r?.filters) ? r.filters : []).filter(f => f && (f.view || 'alr') === v);
function svLoad(v, force) {
  if (!force && SV.list[v] && Date.now() - SV.at[v] < 60000) return Promise.resolve(SV.list[v]);
  if (SV.p[v]) return SV.p[v];
  return (SV.p[v] = api('GET', '/api/filters?view=' + v).then(r => { SV.list[v] = svNorm(v, r); SV.at[v] = Date.now(); svRenderBtn(v); return SV.list[v]; }).finally(() => { SV.p[v] = null; }));
}
const svSet = (v, r) => { SV.list[v] = svNorm(v, r); SV.at[v] = Date.now(); svRenderBtn(v); svRenderPop(v); };
/** Nom de la vue enregistrée qui correspond exactement à l'état courant. */
function svMatch(v) {
  const S = SVIEW[v], L = SV.list[v]; if (!S || !L) return null;
  const { q, opts } = S.get();
  const same = (x, cur) => (typeof cur === 'boolean' ? bool(x) === cur : String(x ?? '') === String(cur ?? ''));
  return L.find(f => (f.q || '').trim() === q && Object.entries(f.opts || {}).every(([k, x]) => !(k in opts) || same(x, opts[k])))?.name || null;
}
function svSummary(v, f) {
  const parts = [(f.q || '').trim(), ...(SVIEW[v]?.sum(f.opts || {}) || [])].filter(Boolean);
  return parts.join(' · ') || t('(aucun filtre)');
}
function svRenderBtn(v) {
  const box = $(`.sv[data-sv="${v}"]`); if (!box) return;
  if (!box.firstChild) {
    box.innerHTML = `<button class="sv-btn" id="svb-${v}" data-svb="${v}" aria-haspopup="true" aria-expanded="false" aria-controls="svp-${v}">${ICO.bookmark}<span>${t('Vues enregistrées')}</span><span class="sv-cur"></span><span class="tab-count"></span>${ICO.chev}</button><div class="pop sv-pop hide" id="svp-${v}" role="dialog" aria-label="${t('Vues enregistrées')}"></div>`;
  }
  const L = SV.list[v], cur = svMatch(v);
  box.querySelector('.sv-btn>span').textContent = t('Vues enregistrées');
  box.querySelector('.sv-cur').textContent = cur || '';
  box.querySelector('.tab-count').textContent = L?.length ? fmt(L.length) : '';
}
function svRenderPop(v) {
  const p = $('#svp-' + v); if (!p) return;
  const L = SV.list[v], cur = svMatch(v);
  const rows = !L ? `<div class="sv-empty">${t('Chargement…')}</div>` : L.length ? L.map((f, i) => `<div class="sv-row${f.name === cur ? ' cur' : ''}">
      <button class="sv-apply" data-svapply="${v}|${i}" title="${t('Appliquer')}"><b><span style="overflow:hidden;text-overflow:ellipsis">${esc(f.name)}</span>${f.isDefault ? `<span class="sv-def">${t('par défaut')}</span>` : ''}</b><small>${esc(svSummary(v, f))}</small></button>
      <button class="sv-act star w" data-svdef="${v}|${i}" aria-pressed="${!!f.isDefault}" title="${t(f.isDefault ? 'Retirer le statut par défaut' : 'Définir par défaut')}" aria-label="${esc(t(f.isDefault ? 'Retirer le statut par défaut' : 'Définir par défaut') + ' : ' + f.name)}">${ICO.star}</button>
      <button class="sv-act w" data-svren="${v}|${i}" title="${t('Renommer')}" aria-label="${esc(t('Renommer') + ' : ' + f.name)}">${ICO.edit}</button>
      <button class="sv-act del w" data-svdel="${v}|${i}" title="${t('Supprimer')}" aria-label="${esc(t('Supprimer') + ' : ' + f.name)}">${ICO.trash}</button></div>`).join('')
    : `<div class="sv-empty">${t('Aucune vue enregistrée. Filtrez la page puis enregistrez la vue pour la retrouver en un clic.')}</div>`;
  p.innerHTML = `<div class="sv-pop-h"><span>${t('Vues enregistrées')}</span><span class="tab-count">${L?.length ? fmt(L.length) : ''}</span></div><div class="sv-list">${rows}</div>
    <div class="sv-foot"><button class="on w" data-svsave="${v}">${ICO.bookmark}${t('Enregistrer la vue…')}</button><button data-svlink="${v}">${ICO.link}${t('Copier le lien')}</button></div>`;
}
/** Applique la vue par défaut à la première ouverture de la page (si aucun filtre explicite). */
function svDefault(v) {
  if (!SVIEW[v] || SV.defDone.has(v)) return;
  SV.defDone.add(v);
  svLoad(v).then(L => {
    if (SV.fromUrl.has(v) || !SVIEW[v].empty()) return;
    const f = L.find(x => x.isDefault); if (!f) return;
    SVIEW[v].set(f.q || '', f.opts || {}); if (tab === v) syncHash();
  }).catch(() => {});
}
function svApply(v, f) {
  SVIEW[v].set(f.q || '', f.opts || {}); closePops(); syncHash();
  toast(t('Vue appliquée') + ' : ' + f.name);
}
function svSaveDlg(v) {
  const S = SVIEW[v], cur = S.get(), L = SV.list[v] || [], name0 = svMatch(v) || '';
  const def0 = !!L.find(f => f.name === name0)?.isDefault;
  closePops();
  openModal(`<h3 id="mdTitle">${ICO.bookmark} ${t('Enregistrer la vue')}</h3><form id="svForm" class="form-grid">
    <div class="field"><label for="svName">${t('Nom')}</label><input id="svName" value="${esc(name0)}" maxlength="60" autocomplete="off" list="svNames" autofocus required><datalist id="svNames">${L.map(f => `<option value="${esc(f.name)}">`).join('')}</datalist></div>
    <label class="check"><input type="checkbox" id="svDef" ${def0 ? 'checked' : ''}> ${t('Appliquer par défaut à l\'ouverture de la page')}</label>
    <div class="field"><label>${t('Contenu de la vue')}</label><div class="sv-sum">${esc(svSummary(v, cur))}</div></div>
    <p class="help" id="svHelp" style="margin:0"></p>
    <div class="md-actions"><button type="button" data-md="no">${t('Annuler')}</button><button type="submit" class="on" id="svOk">${t('Enregistrer')}</button></div></form>`, { size: 'sm' });
  const upd = () => { const ex = L.some(f => f.name === $('#svName').value.trim()); $('#svOk').textContent = t(ex ? 'Remplacer' : 'Enregistrer'); $('#svHelp').textContent = ex ? t('Une vue porte déjà ce nom : elle sera remplacée.') : ''; };
  $('#svName').addEventListener('input', upd); upd();
  $('#svForm').onsubmit = async e => {
    e.preventDefault();
    const name = $('#svName').value.trim(); if (!name) return;
    const btn = $('#svOk'); btn.disabled = true;
    try { svSet(v, await api('POST', '/api/filters', { name, view: v, q: cur.q, opts: cur.opts, isDefault: $('#svDef').checked })); closeModal(true); toast(t('Vue enregistrée') + ' : ' + name); }
    catch (x) { fail(x); btn.disabled = false; }
  };
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-svapply],[data-svdef],[data-svren],[data-svdel],[data-svsave],[data-svlink]'); if (!b) return;
  const [key, val] = Object.entries(b.dataset)[0], [v, i] = val.split('|'), f = (SV.list[v] || [])[+i];
  if (key === 'svsave') return svSaveDlg(v);
  if (key === 'svlink') { closePops(); return copyText(location.origin + location.pathname + hashFor(v)); }
  if (!f) return;
  if (key === 'svapply') return svApply(v, f);
  try {
    if (key === 'svdef') svSet(v, await api('POST', '/api/filters', { ...f, view: v, isDefault: !f.isDefault }));
    else if (key === 'svren') {
      closePops();
      const n = await promptDlg({ title: t('Renommer la vue'), label: t('Nouveau nom'), value: f.name }); if (!n || n === f.name) return;
      const clash = (SV.list[v] || []).find(x => x.name === n);
      if (clash && !await confirmDlg({ title: t('Remplacer la vue existante ?'), target: [[t('Nom'), n], [t('Filtre'), svSummary(v, clash)]], ok: t('Remplacer'), danger: true })) return;
      await api('POST', '/api/filters', { ...f, view: v, name: n });
      svSet(v, await api('DELETE', '/api/filters?name=' + encodeURIComponent(f.name) + '&view=' + v)); toast(t('Vue renommée') + ' : ' + n);
    } else if (key === 'svdel') {
      closePops();
      if (!await confirmDlg({ title: t('Supprimer la vue enregistrée ?'), target: [[t('Nom'), f.name], [t('Filtre'), svSummary(v, f)]], ok: t('Supprimer'), danger: true })) return;
      svSet(v, await api('DELETE', '/api/filters?name=' + encodeURIComponent(f.name) + '&view=' + v)); toast(t('Vue supprimée') + ' : ' + f.name);
    }
  } catch (x) { fail(x); }
});

/* =====================================================================
   MENUS CONTEXTUELS (vues enregistrées, menu utilisateur)
   ===================================================================== */
function closePops(focusBtn) {
  const open = $$('.pop:not(.hide)'); if (!open.length) return false;
  open.forEach(p => { p.classList.add('hide'); const b = $(`[aria-controls="${p.id}"]`); b?.setAttribute('aria-expanded', 'false'); if (focusBtn) b?.focus(); });
  return true;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[aria-haspopup][aria-controls]');
  if (b) {
    const p = $('#' + b.getAttribute('aria-controls')), was = p && !p.classList.contains('hide');
    closePops(); if (!p || was) return;
    if (b.dataset.svb) { svRenderPop(b.dataset.svb); svLoad(b.dataset.svb, true).then(() => svRenderPop(b.dataset.svb)).catch(fail); }
    p.classList.remove('hide'); b.setAttribute('aria-expanded', 'true');
    p.querySelector('button')?.focus({ preventScroll: true });
    return;
  }
  if (!e.target.closest('.pop') || e.target.closest('.pop [data-t]')) closePops();
});

/* =====================================================================
   RECHERCHE GLOBALE (barre supérieure) et compteurs de navigation
   ===================================================================== */
$('#gsForm').onsubmit = e => {
  e.preventDefault();
  const v = $('#gs').value.trim(); if (!v) return;
  if (/^[0-9a-f.:]+(\/\d{1,3})?$/i.test(v) && /[.:]/.test(v) && /\d/.test(v)) ipDlg(v);
  else crossFilter('alr', v);
  $('#gs').value = ''; $('#gs').blur();
};
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || mdOpen()) return;
  if (e.target.closest?.('input,select,textarea,[contenteditable]')) return;
  const g = $('#gs'); if (g.offsetParent === null) return;
  e.preventDefault(); g.focus();
});
function navCounts() {
  let cf; try { cf = new Intl.NumberFormat(LOC(), { notation: 'compact', maximumFractionDigits: 1 }); } catch { cf = { format: fmt }; }
  $('#ncAlr').textContent = D.alerts?.length ? cf.format(D.alerts.length) : '';
  $('#ncDec').textContent = D.decisions?.length ? cf.format(D.decisions.length) : '';
  $('#ncAlr').title = fmt(D.alerts?.length || 0) + ' ' + t('alertes');
  $('#ncDec').title = fmt(D.decisions?.length || 0) + ' ' + t('Décisions actives').toLowerCase();
}

/* =====================================================================
   CARTE : choroplèthe, arcs interactifs, tableau des attaques
   ===================================================================== */
const MAP = { svg: null, proj: null, world: null, gC: null, gA: null, gP: null, gS: null, ccFeat: new Map(), counts: new Map(), srcs: [], srcIdx: new Map(), pinned: null, cf: '', featNow: null };
let mapCfg, mapCfgAt = 0, mapSeq = 0;
async function loadMapCfg(force) {
  if (mapCfg && !force && Date.now() - mapCfgAt < 300000) return mapCfg;
  try { mapCfg = await api('GET', '/api/config' + (force ? '?refresh=1' : '')) || {}; } catch { mapCfg = {}; }
  mapCfgAt = Date.now(); return mapCfg;
}
async function loadWorld() {
  if (MAP.world) return MAP.world;
  let last;
  for (const url of ['https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json', 'https://unpkg.com/world-atlas@2/countries-110m.json']) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const topo = await r.json(); return (MAP.world = topojson.feature(topo, topo.objects.countries).features); } catch (e) { last = e; }
  }
  throw last || new Error('world-atlas');
}
function serverPos(cfg) {
  const s = cfg?.map?.server;
  return s && Number.isFinite(+s.lat) && Number.isFinite(+s.lon) && s.lat != null && s.lon != null ? { lat: +s.lat, lon: +s.lon, name: s.name || t('Serveur'), ip: s.ip || '' } : null;
}
const hasGeo = a => a.lat != null && a.lon != null && Number.isFinite(+a.lat) && Number.isFinite(+a.lon) && !(+a.lat === 0 && +a.lon === 0);
function mapAlerts() {
  const win = +($('#mapRange').value || 0), cutoff = win ? Date.now() - win * 36e5 : 0;
  return cutoff ? D.alerts.filter(a => Date.parse(a.at) >= cutoff) : D.alerts;
}
/** Agrège les alertes par IP source (pour les arcs et le tableau). */
function aggregateByIp(A) {
  const banned = new Set(D.decisions.map(d => d.value)), m = new Map();
  for (const a of A) {
    let x = m.get(a.ip);
    if (!x) m.set(a.ip, x = { ip: a.ip, cn: a.cn, as: a.as, lat: a.lat, lon: a.lon, n: 0, sc: new Map(), at: a.at, dec: 0, banned: banned.has(a.ip) });
    x.n++; x.dec += a.dec || 0; x.sc.set(a.scenario, (x.sc.get(a.scenario) || 0) + 1);
    if (Date.parse(a.at) > Date.parse(x.at)) { x.at = a.at; x.last = a.scenario; }
    if (!hasGeo(x) && hasGeo(a)) { x.lat = a.lat; x.lon = a.lon; }
  }
  for (const x of m.values()) { x.top = [...x.sc.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || ''; x.cat = cat(x.top); }
  return [...m.values()];
}
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
/*
 * Choroplèthe en 6 paliers de rouge nettement distincts.
 * Les seuils sont calculés par quantiles sur le nombre d'alertes par pays : chaque palier regroupe
 * une part comparable des pays touchés, donc les écarts restent visibles même si un pays domine.
 */
const RAMP = {
  dark: ['#5a1f26', '#8a1f28', '#b8232b', '#e0332f', '#ff6a5a', '#ffb8aa'],
  light: ['#fde4e1', '#f9b4ab', '#f27b6e', '#dc3b32', '#a71d1d', '#5e0b0b'],
};
function mapScale() {
  const ramp = RAMP[document.documentElement.dataset.th === 'light' ? 'light' : 'dark'];
  const vals = MAP.featCount.filter(n => n > 0).sort((a, b) => a - b);
  if (!vals.length) return { color: () => '', steps: [] };
  // Seuils uniques par quantiles (log pour lisser les très grands écarts).
  const qs = [];
  for (let k = 1; k < ramp.length; k++) qs.push(d3.quantileSorted(vals, k / ramp.length));
  const th = [...new Set(qs.map(Math.round))].filter(v => v > vals[0] && v <= vals[vals.length - 1]);
  const colors = ramp.slice(ramp.length - th.length - 1);   // utilise les paliers les plus contrastés quand il y a peu de seuils
  const color = n => colors[d3.bisectRight(th, n)];
  const bounds = [vals[0], ...th];
  const steps = colors.map((c, i) => ({ c, from: bounds[i], to: i < th.length ? th[i] - 1 : vals[vals.length - 1] }));
  return { color, steps };
}
function mapColorize() {
  if (!MAP.svg || !MAP.featCount) return;
  const { color, steps } = MAP.scale = mapScale();
  const cnt = MAP.featNow || MAP.featCount;
  MAP.gC.selectAll('path').each(function (f, i) {
    const n = cnt[i] || 0;
    this.style.fill = n ? color(n) : '';
  });
  const el = $('#lgSteps');
  if (el) el.innerHTML = steps.map(s => `<span class="step"><i style="background:${s.c}"></i><small>${s.from === s.to || s.to < s.from ? fmt(s.from) : fmt(s.from) + '–' + fmt(s.to)}</small></span>`).join('');
}
async function renderMap() {
  if (tab !== 'map') return;
  dirty.delete('map');
  const seq = ++mapSeq, el = $('#lm');
  if (!MAP.svg) el.innerHTML = `<div class="map-hint">${t('Chargement de la carte…')}</div>`;
  renderMapTable();
  if (typeof d3 === 'undefined' || typeof topojson === 'undefined') { el.innerHTML = `<div class="alert-warn map-err">${t('D3/topojson n\'a pas pu être chargé (CDN inaccessible).')}</div>`; return; }
  try {
    const [world, cfg] = await Promise.all([loadWorld(), loadMapCfg()]);
    if (seq !== mapSeq || tab !== 'map') return;
    const W = 960, H = 500;
    if (!MAP.svg) {
      el.innerHTML = '';
      MAP.svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('preserveAspectRatio', 'xMidYMid meet').attr('role', 'img').attr('aria-label', t('Carte mondiale des attaques'));
      MAP.proj = d3.geoNaturalEarth1().fitSize([W, H], { type: 'FeatureCollection', features: world });
      MAP.gC = MAP.svg.append('g');
      MAP.gC.selectAll('path').data(world).join('path').attr('class', 'country').attr('data-i', (d, i) => i).attr('d', d3.geoPath(MAP.proj)).attr('vector-effect', 'non-scaling-stroke');
      MAP.gA = MAP.svg.append('g').attr('class', 'arcs'); MAP.gP = MAP.svg.append('g').attr('class', 'pulses'); MAP.gS = MAP.svg.append('g').attr('class', 'srv');
    }
    const A = mapAlerts();
    // Choroplèthe : nombre d'alertes par pays, rattaché au polygone qui contient un point géolocalisé de ce pays.
    MAP.counts = new Map(); MAP.featCount = new Array(world.length).fill(0); MAP.featCc = new Array(world.length).fill(null);
    for (const a of A) {
      const c = ccOf(a.cn); if (!c) continue;
      MAP.counts.set(c, (MAP.counts.get(c) || 0) + 1);
      if (!MAP.ccFeat.has(c) && hasGeo(a)) MAP.ccFeat.set(c, world.findIndex(f => d3.geoContains(f, [+a.lon, +a.lat])));
    }
    for (const [c, n] of MAP.counts) { const i = MAP.ccFeat.get(c); if (i != null && i >= 0) { MAP.featCount[i] += n; MAP.featCc[i] = c; } }
    mapColorize();
    // Arcs : un arc par alerte, affiché au moment de l'alerte sur la barre de temps (voir TL plus bas).
    MAP.gS.selectAll('*').remove();
    const srv = serverPos(cfg);
    MAP.srcs = aggregateByIp(A).filter(hasGeo);
    MAP.srcIdx = new Map(MAP.srcs.map((s, k) => [s.ip, k]));
    const sp = srv ? MAP.proj([srv.lon, srv.lat]) : null;
    const fresh = tlBuild(A, sp);
    if (srv) {
      // Marqueur serveur sans libellé de ville (nom accessible via <title>).
      const halo = MAP.gS.append('circle').attr('class', 'srv-halo').attr('cx', sp[0]).attr('cy', sp[1]).attr('r', 10);
      if (!RM) halo.append('animate').attr('attributeName', 'r').attr('values', '8;16;8').attr('dur', '2.4s').attr('repeatCount', 'indefinite');
      MAP.gS.append('circle').attr('class', 'srv-core').attr('cx', sp[0]).attr('cy', sp[1]).attr('r', 4.5).append('title').text(t('Serveur'));
    } else el.querySelector('.map-hint') || el.insertAdjacentHTML('beforeend', `<div class="map-hint">${t('Position du serveur indisponible (accès Internet requis).')}</div>`);
    $('#lg').innerHTML = Object.entries(COL).map(([k, c]) => `<span><b style="background:${c}"></b>${k}</span>`).join('') + `<span><b class="srv"></b>${t('Serveur')}</span>`
      + `<span class="scale">${t('Volume d\'attaques')} (${t('alertes')}) : <span id="lgSteps" class="steps"></span></span><span class="ml-auto">${t('Un arc apparaît à l\'heure de chaque alerte (barre de temps).')} · ${t('Cliquer sur un arc pour l\'épingler.')}</span>`;
    mapColorize(); tlDraw(fresh && TL.live);
    if (MAP.pinned) pinArc(MAP.srcIdx.get(MAP.pinned) ?? -1);
  } catch (e) { if (seq === mapSeq) el.innerHTML = `<div class="alert-warn map-err">${t('Carte indisponible')} : ${esc(e.message)}</div>`; }
}
const arcHtml = s => `<small>${flagImg(s.cn)} ${esc(cname(s.cn))} · ${esc(s.as || '-')}</small><b class="ip">${esc(s.ip)}</b><small>${esc(s.top)} · ${esc(s.cat)}</small><small>${fmt(s.n)} ${t('alertes')} · ${fmt(s.dec)} ${t('Déc.')} · ${fd(s.at)}</small>`;
function pinArc(k) {
  const info = $('#mapInfo'); MAP.gA?.selectAll('.arc').classed('hl', false).classed('dim', false);
  const s = MAP.srcs[k];
  if (!s) { MAP.pinned = null; info.classList.add('hide'); return; }
  MAP.pinned = s.ip;
  MAP.gA.selectAll('.arc').classed('dim', true); MAP.gA.selectAll(`.arc[data-k="${k}"]`).classed('dim', false).classed('hl', true);
  const cell = (k_, v) => `<div><span class="mi-k">${t(k_)}</span><span class="mi-v">${v}</span></div>`;
  info.innerHTML = cell('IP', `<span class="ip">${esc(s.ip)}</span>`) + cell('Pays', cc(s.cn)) + cell('AS', esc(s.as || '-')) + cell('Scénario', esc(s.top)) + cell('Catégorie', esc(s.cat))
    + cell('Alertes', fmt(s.n)) + cell('Déc.', fmt(s.dec)) + cell('Dernière vue', fd(s.at))
    + `<div class="ml-auto row-actions"><button class="xs" data-ipd="${esc(s.ip)}">${t('Inspecter')}</button>${s.banned ? '' : `<button class="xs red w" data-qban="${esc(s.ip)}">${t('Bannir')}</button>`}<button class="xs icon-btn" data-unpin aria-label="${t('Fermer')}">✕</button></div>`;
  info.classList.remove('hide');
}
$('#lm').addEventListener('pointermove', e => {
  const h = e.target.closest('.arc-hit');
  if (h && $('#arcInfo').checked) { const s = MAP.srcs[+h.dataset.k]; if (s) { showTip(`<small class="tl-tip">${esc(h.dataset.sc || '')} · ${fd(h.dataset.at)}</small>` + arcHtml(s), e.clientX, e.clientY); MAP.gA.selectAll(`.arc[data-k="${h.dataset.k}"]`).classed('hl', true); } return; }
  MAP.gA?.selectAll('.arc.hl').classed('hl', false); if (MAP.pinned) MAP.gA?.selectAll(`.arc[data-k="${MAP.srcIdx.get(MAP.pinned)}"]`).classed('hl', true);
  const c = e.target.closest('.country');
  if (c) { const i = +c.dataset.i, n = (MAP.featNow || MAP.featCount)?.[i] || 0, f = MAP.world[i]; showTip(`<small>${esc(MAP.featCc[i] ? cname(MAP.featCc[i]) : f.properties?.name || '')}</small><b>${fmt(n)}</b> ${t('alertes')}`, e.clientX, e.clientY); return; }
  hideTip();
});
$('#lm').addEventListener('pointerleave', hideTip);
$('#lm').addEventListener('click', e => {
  const h = e.target.closest('.arc-hit'); if (h) { pinArc(+h.dataset.k); return; }
  const c = e.target.closest('.country');
  if (c) { const code = MAP.featCc?.[+c.dataset.i]; MAP.cf = code && MAP.cf !== code ? code : ''; pg('map').page = 0; renderMapTable(); }
});
document.addEventListener('click', e => { if (e.target.closest('[data-unpin]')) pinArc(-1); if (e.target.closest('[data-mapcf]')) { MAP.cf = ''; renderMapTable(); } });
PG_RENDER.map = renderMapTable;
function renderMapTable() {
  const q = $('#mq').value.trim().toLowerCase();
  let R = aggregateByIp(mapAlerts());
  if (MAP.cf) R = R.filter(x => ccOf(x.cn) === MAP.cf);
  if (q) R = R.filter(x => [x.ip, x.cn, cname(x.cn), x.as, x.top, x.cat].join(' ').toLowerCase().includes(q));
  R.sort((a, b) => b.n - a.n || Date.parse(b.at) - Date.parse(a.at));
  $('#mapCnt').textContent = fmt(R.length) + ' IP';
  $('#mapCf').innerHTML = MAP.cf ? `<button class="chip" data-mapcf title="${t('Effacer le filtre')}">${t('Pays filtré')} : ${flagImg(MAP.cf)} <b>${esc(cname(MAP.cf))}</b> ✕</button>` : '';
  const rows = pageSlice('map', R).map(x => `<tr><td class="ip"><button class="row-link ip" data-ipd="${esc(x.ip)}">${esc(x.ip)}</button></td><td>${cc(x.cn)}</td><td>${esc(x.as || '-')}</td><td>${esc(x.top)}</td><td><span class="cc"><span style="width:8px;height:8px;border-radius:50%;background:${COL[x.cat]}"></span>${esc(x.cat)}</span></td><td class="n">${fmt(x.n)}</td><td>${fd(x.at)}</td>
    <td class="n"><span class="row-actions"><button class="xs" data-ipd="${esc(x.ip)}">${t('Inspecter')}</button>${x.banned ? `<button class="xs w" data-unip="${esc(x.ip)}">${t('Débannir')}</button>` : `<button class="xs red w" data-qban="${esc(x.ip)}">ban</button>`}</span></td></tr>`).join('');
  $('#mapT').innerHTML = `<tr><th>IP</th><th>${t('Pays')}</th><th>AS</th><th>${t('Scénario')}</th><th>${t('Catégorie')}</th><th class="n">${t('Alertes')}</th><th>${t('Dernière vue')}</th><th></th></tr>` + (rows || `<tr class="empty-row"><td colspan="8">${t('Aucune alerte')}</td></tr>`);
  $('#mapPg').innerHTML = pagerHtml('map', R.length);
  syncHashSoon();
}
document.addEventListener('click', async e => {
  const u = e.target.closest('[data-unip]'); if (!u) return;
  const ip = u.dataset.unip;
  if (!await confirmDlg({ title: t('Débannir') + ' ?', target: [['IP', ip]], ok: t('Débannir'), danger: true })) return;
  try { await api('DELETE', '/api/unban?ip=' + encodeURIComponent(ip)); toast(t('IP débannie') + ' : ' + ip); load(); } catch (x) { fail(x); }
});
let mqT; $('#mq').addEventListener('input', () => { clearTimeout(mqT); mqT = setTimeout(() => { pg('map').page = 0; renderMapTable(); }, 150); });
$('#mapRange').value = ls.get('mapRange', '0');
$('#mapRange').onchange = () => { ls.set('mapRange', $('#mapRange').value); renderMap(); };
$('#arcInfo').checked = ls.get('arcInfo', '1') === '1';
$('#arcInfo').onchange = e => { ls.set('arcInfo', e.target.checked ? '1' : '0'); syncHashSoon(); };
RENDER.map = renderMap;

/* ---------------------------------------------------------------------
   BARRE DE TEMPS DE LA CARTE
   Chaque alerte géolocalisée devient un arc qui apparaît à son heure, puis s'estompe
   pendant la « traînée ». Mode Direct : le curseur suit l'heure actuelle et les
   nouvelles alertes apparaissent à leur arrivée. Mode relecture : lecture/pause,
   vitesse, déplacement libre sur l'histogramme ; la choroplèthe se cumule jusqu'au curseur.
   --------------------------------------------------------------------- */
const MAP_W = 960, MAP_H = 500, TL_BINS = 120, TL_MAX_ARCS = 220, SVGNS = 'http://www.w3.org/2000/svg';
const TL_TRAILS = { s: .03, m: .08, l: .2 };
const TL = { ev: [], ts: [], t0: 0, t1: 0, cur: 0, live: true, playing: false, raf: 0, last: 0, els: new Map(), sp: null, built: false, bin: -1, colorAt: 0, liveT: 0, pulses: 0 };
/** Courbe quadratique bombée vers le haut, hauteur proportionnelle à la distance, bornée au cadre. */
function flatArc(a, b) {
  if (!a || !b || !a.every(Number.isFinite)) return null;
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  if (len < 1) return null;
  let nx = -dy / len, ny = dx / len;            // normale à la corde
  if (ny > 0) { nx = -nx; ny = -ny; }           // toujours vers le haut
  const lift = Math.min(len * 0.28, 160);
  const cx = Math.min(Math.max((a[0] + b[0]) / 2 + nx * lift, 4), MAP_W - 4);
  const cy = Math.min(Math.max((a[1] + b[1]) / 2 + ny * lift, 4), MAP_H - 4);
  return `M${a[0].toFixed(1)},${a[1].toFixed(1)}Q${cx.toFixed(1)},${cy.toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`;
}
const tlTrail = () => Math.max((TL.t1 - TL.t0) * (TL_TRAILS[$('#tlTrail').value] || TL_TRAILS.m), 60000);
function tlBuild(A, sp) {
  const ev = [], seen = new Set();
  for (const a of A) {
    const tm = Date.parse(a.at); if (!Number.isFinite(tm)) continue;
    let id = a.id != null ? 'a' + a.id : `${a.ip}|${a.at}|${a.scenario}`;
    while (seen.has(id)) id += '+';
    seen.add(id);
    const c = ccOf(a.cn), f = c ? MAP.ccFeat.get(c) : null;
    ev.push({ id, t: tm, a, geo: hasGeo(a), f: f != null && f >= 0 ? f : -1, k: MAP.srcIdx.get(a.ip) ?? -1, col: COL[cat(a.scenario)] || '#f87171', d: undefined });
  }
  ev.sort((x, y) => x.t - y.t);
  const now = Date.now(), win = +($('#mapRange').value || 0);
  TL.ev = ev; TL.ts = ev.map(e => e.t);
  TL.t1 = Math.max(now, ev.length ? ev[ev.length - 1].t : 0);
  TL.t0 = win ? TL.t1 - win * 36e5 : Math.min(ev.length ? ev[0].t : TL.t1, TL.t1 - 36e5);
  if (TL.sp && sp && (TL.sp[0] !== sp[0] || TL.sp[1] !== sp[1])) tlClear();
  TL.sp = sp;
  if (TL.live) TL.cur = TL.t1;
  TL.cur = Math.min(Math.max(TL.cur || TL.t1, TL.t0), TL.t1);
  // Les arcs déjà affichés dont l'alerte a disparu (changement de période) sont retirés au prochain dessin.
  tlHist(); tlUi();
  const fresh = TL.built; TL.built = true;
  return fresh;
}
function tlClear() { for (const g of TL.els.values()) { g.arc.remove(); g.hit.remove(); } TL.els.clear(); }
function tlHist() {
  const svg = $('#tlHist'); if (!svg) return;
  const span = TL.t1 - TL.t0 || 1, bins = new Array(TL_BINS).fill(0);
  for (const tm of TL.ts) { if (tm < TL.t0) continue; bins[Math.min(TL_BINS - 1, Math.floor((tm - TL.t0) / span * TL_BINS))]++; }
  const max = Math.max(1, ...bins);
  svg.innerHTML = bins.map((n, i) => n ? `<rect class="tl-bar" data-b="${i}" x="${i + .12}" width=".76" y="${(30 - Math.max(1.5, 28 * Math.sqrt(n / max))).toFixed(2)}" height="${Math.max(1.5, 28 * Math.sqrt(n / max)).toFixed(2)}"><title>${fmt(n)} ${t('alertes')}</title></rect>` : '').join('');
  TL.bin = -1;
}
function tlPulse(x, y, color, cls, delay) {
  if (RM || !MAP.gP || TL.pulses > 40 || document.hidden) return;
  const c = document.createElementNS(SVGNS, 'circle');
  c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); c.setAttribute('r', '7'); c.setAttribute('class', cls); c.setAttribute('stroke', color);
  MAP.gP.node().appendChild(c); TL.pulses++;
  const an = c.animate([{ transform: 'scale(.2)', opacity: .95 }, { transform: 'scale(2.4)', opacity: 0 }], { duration: 1100, delay: delay || 0, easing: 'ease-out', fill: 'both' });
  an.onfinish = an.oncancel = () => { c.remove(); TL.pulses--; };
}
function tlMake(e, anim) {
  if (e.d === undefined) e.d = flatArc(MAP.proj([+e.a.lon, +e.a.lat]), TL.sp) || '';
  if (!e.d) return null;
  const arc = document.createElementNS(SVGNS, 'path'), hit = document.createElementNS(SVGNS, 'path');
  arc.setAttribute('class', 'arc' + (MAP.pinned ? (e.a.ip === MAP.pinned ? ' hl' : ' dim') : ''));
  arc.setAttribute('d', e.d); arc.setAttribute('stroke', e.col); arc.setAttribute('stroke-width', '1.6'); arc.setAttribute('data-k', e.k);
  hit.setAttribute('class', 'arc-hit'); hit.setAttribute('d', e.d); hit.setAttribute('data-k', e.k);
  hit.setAttribute('data-sc', e.a.scenario || ''); hit.setAttribute('data-at', e.a.at || '');
  MAP.gA.node().append(arc, hit);
  if (anim && !RM && !document.hidden) {
    // L'arc se « trace » de la source vers le serveur, puis impact sur le serveur.
    arc.setAttribute('pathLength', '1'); arc.setAttribute('stroke-dasharray', '1');
    arc.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 900, easing: 'ease-out', fill: 'backwards' });
    const p = MAP.proj([+e.a.lon, +e.a.lat]);
    if (p) tlPulse(p[0], p[1], e.col, 'tl-src', 0);
    tlPulse(TL.sp[0], TL.sp[1], e.col, 'tl-hit', 850);
  }
  return { arc, hit, k: e.k };
}
/** Dessine l'état de la carte au temps TL.cur. `fresh` = animer les arcs qui viennent d'apparaître. */
function tlDraw(fresh) {
  if (!MAP.gA || !TL.ev) return;
  const trail = tlTrail(), hi = d3.bisectRight(TL.ts, TL.cur), lo = d3.bisectRight(TL.ts, TL.cur - trail);
  const keep = new Set(); let shown = 0;
  if (TL.sp) for (let i = hi - 1; i >= lo && shown < TL_MAX_ARCS; i--) {
    const e = TL.ev[i]; if (!e.geo || e.k < 0) continue;
    const age = (TL.cur - e.t) / trail;
    let g = TL.els.get(e.id);
    if (!g) { g = tlMake(e, fresh && age < .35); if (!g) continue; TL.els.set(e.id, g); }
    else if (g.k !== e.k) { g.k = e.k; g.arc.setAttribute('data-k', e.k); g.hit.setAttribute('data-k', e.k); }
    keep.add(e.id); shown++;
    g.arc.setAttribute('stroke-opacity', (.18 + .8 * (1 - Math.min(1, Math.max(0, age)))).toFixed(2));
  }
  for (const [id, g] of TL.els) if (!keep.has(id)) { g.arc.remove(); g.hit.remove(); TL.els.delete(id); }
  // Choroplèthe cumulée jusqu'au curseur (limitée à ~6 rafraîchissements/s pendant la lecture).
  const atEnd = TL.cur >= TL.t1 - 1, nowMs = performance.now();
  if (atEnd ? MAP.featNow : nowMs - TL.colorAt > 160 || !TL.playing) {
    TL.colorAt = nowMs;
    if (atEnd) MAP.featNow = null;
    else { const c = new Array(MAP.featCount?.length || 0).fill(0); for (let i = 0; i < hi; i++) { const f = TL.ev[i].f; if (f >= 0 && TL.ev[i].t >= TL.t0) c[f]++; } MAP.featNow = c; }
    mapColorizeFill();
  }
  // Curseur, libellé, histogramme joué.
  const span = TL.t1 - TL.t0 || 1, pos = $('#tlPos');
  if (pos && document.activeElement !== pos) pos.value = String(Math.round((TL.cur - TL.t0) / span * 1000));
  const b = Math.floor((TL.cur - TL.t0) / span * TL_BINS);
  if (b !== TL.bin) { TL.bin = b; $$('#tlHist .tl-bar').forEach(r => r.classList.toggle('on', +r.dataset.b <= b)); }
  const lbl = $('#tlTime');
  if (lbl) lbl.innerHTML = TL.live ? `<b class="tl-now">${t('En direct')}</b> · ${fmt(shown)} ${t('arcs')}` : `<b>${esc(fd(new Date(TL.cur).toISOString()))}</b> · ${fmt(shown)} ${t('arcs')}`;
}
/** Remplit les pays selon MAP.featNow sans recalculer l'échelle (couleurs stables pendant la relecture). */
function mapColorizeFill() {
  if (!MAP.gC || !MAP.scale) return;
  const cnt = MAP.featNow || MAP.featCount || [], color = MAP.scale.color;
  MAP.gC.selectAll('path').each(function (f, i) { const n = cnt[i] || 0; this.style.fill = n ? color(n) : ''; });
}
function tlUi() {
  const p = $('#tlPlay'), l = $('#tlLive'); if (!p) return;
  p.innerHTML = TL.playing ? '<span aria-hidden="true">❚❚</span>' : '<span aria-hidden="true">▶</span>';
  p.setAttribute('aria-label', t(TL.playing ? 'Pause' : 'Relire la période')); p.title = p.getAttribute('aria-label');
  p.classList.toggle('on', TL.playing);
  l.classList.toggle('on', TL.live); l.setAttribute('aria-pressed', String(TL.live));
  $('#mapTl')?.classList.toggle('replay', !TL.live);
}
function tlTick(now) {
  if (!TL.playing) return;
  const dt = TL.last ? Math.min(now - TL.last, 100) : 16; TL.last = now;
  TL.cur += (TL.t1 - TL.t0) * dt / ((+$('#tlSpeed').value || 30) * 1000);
  if (TL.cur >= TL.t1) { tlSetLive(true); return; }
  tlDraw(true);
  TL.raf = requestAnimationFrame(tlTick);
}
function tlPlay() {
  if (!TL.ev.length) return;
  if (TL.cur >= TL.t1 - 1) { TL.cur = TL.t0; tlClear(); }
  TL.live = false; TL.playing = true; TL.last = 0; tlUi();
  cancelAnimationFrame(TL.raf); TL.raf = requestAnimationFrame(tlTick);
}
function tlPause() { TL.playing = false; cancelAnimationFrame(TL.raf); tlUi(); tlDraw(false); }
function tlSetLive(on) {
  TL.playing = false; cancelAnimationFrame(TL.raf); TL.live = on;
  if (on) { TL.t1 = Math.max(Date.now(), TL.t1); TL.cur = TL.t1; }
  tlUi(); tlDraw(false);
}
$('#tlPlay').onclick = () => (TL.playing ? tlPause() : tlPlay());
$('#tlLive').onclick = () => tlSetLive(true);
$('#tlPos').addEventListener('input', e => {
  TL.playing = false; cancelAnimationFrame(TL.raf);
  const v = +e.target.value;
  if (v >= 1000) { tlSetLive(true); return; }
  TL.live = false; TL.cur = TL.t0 + (TL.t1 - TL.t0) * v / 1000; tlUi(); tlDraw(false);
});
$('#tlPos').addEventListener('change', () => $('#tlPos').blur());
$('#tlSpeed').value = ls.get('tlSpeed', '30');
$('#tlSpeed').onchange = e => ls.set('tlSpeed', e.target.value);
$('#tlTrail').value = ls.get('tlTrail', 'm');
$('#tlTrail').onchange = e => { ls.set('tlTrail', e.target.value); tlDraw(false); };
// Raccourci : espace = lecture/pause quand le focus est dans la barre de temps.
$('#mapTl').addEventListener('keydown', e => { if (e.key === ' ' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'SELECT') { e.preventDefault(); TL.playing ? tlPause() : tlPlay(); } });
// En direct : le temps avance (les arcs s'estompent) même sans nouvelle donnée.
setInterval(() => {
  if (tab !== 'map' || !TL.live || document.hidden || !MAP.gA) return;
  TL.t1 = Math.max(TL.t1, Date.now()); TL.cur = TL.t1; tlDraw(true);
}, 5000);

/* =====================================================================
   ALLOWLISTS
   ===================================================================== */
LOADERS.al = { ttl: 30000, fetch: () => api('GET', '/api/allowlists'), skeleton() { $('#alc').innerHTML = `<div class="c empty">${t('Chargement…')}</div>`; }, render() {
  const AL = this.data, sv = $('#als').value;
  $('#als').innerHTML = AL.lists.map(l => `<option>${esc(l.name)}</option>`).join('') || '<option>home-ddns</option>';
  if (sv) $('#als').value = sv;
  $('#alc').innerHTML = (AL.docker ? '' : `<div class="alert-warn">${t('Socket Docker introuvable : lecture seule (voir docker-compose.yml).')}</div>`) + AL.lists.map(l => `<div class="c"><h3>${esc(l.name)} <span class="tx-muted" style="font-weight:400">${esc(l.description)}</span> <span class="badge ok">${l.items.length}</span></h3>
    <div class="tw"><table><tr><th>${t('Valeur')}</th><th>${t('Description')}</th><th>${t('Expire')}</th><th>${t('Ajouté')}</th><th></th></tr>${l.items.map(i => `<tr><td><code>${esc(i.value)}</code></td><td>${esc(i.description || '-')}</td><td>${i.expiration && !String(i.expiration).startsWith('0001') ? fd(i.expiration) : t('Jamais')}</td><td>${fd(i.created_at)}</td><td class="n"><button class="red xs w" data-alrm="${esc(l.name)}|${esc(i.value)}">${t('Retirer')}</button></td></tr>`).join('') || `<tr class="empty-row"><td colspan="5">${t('Aucune donnée')}</td></tr>`}</table></div></div>`).join('');
  $('#ddt').innerHTML = `<tr><th>${t('Domaine')}</th><th>${t('Liste')}</th><th>${t('IPs actuelles')}</th><th>${t('Dernière vérif.')}</th><th>${t('État')}</th><th></th></tr>` + (AL.ddns.map(e => `<tr><td>${esc(e.domain)}</td><td>${esc(e.list)}</td><td class="ip">${esc((e.ips || []).join(', '))}</td><td>${fd(e.checked)}</td><td>${okBadge(tr(e.error))}</td><td class="n"><button class="red xs w" data-ddel="${esc(e.list)}|${esc(e.domain)}">${t('Supprimer')}</button></td></tr>`).join('') || `<tr class="empty-row"><td colspan="6">${t('Aucune donnée')}</td></tr>`);
} };
const alAct = async (fn, btn) => { if (btn) btn.disabled = true; try { await fn(); toast(t('Action effectuée')); ensure('al', true); } catch (e) { fail(e); } finally { if (btn) btn.disabled = false; } };
$('#alb').onclick = e => alAct(async () => { await api('POST', '/api/allowlists/add', { list: $('#als').value, value: $('#alv').value.trim(), description: $('#ald').value, expiration: $('#ale').value.trim() }); $('#alv').value = ''; }, e.currentTarget);
$('#alnb').onclick = e => alAct(() => api('POST', '/api/allowlists/create', { name: $('#aln').value.trim(), description: $('#alnd').value }), e.currentTarget);
$('#dds').onclick = e => alAct(() => api('POST', '/api/ddns/sync'), e.currentTarget);
$('#alkb').onclick = async () => {
  const ip = $('#alk').value.trim(); if (!ip) return;
  try { const r = await api('GET', '/api/allowlists/check?ip=' + encodeURIComponent(ip)); const yes = !!(r.allowlisted ?? r.Allowlisted); $('#alkr').innerHTML = `<span class="badge ${yes ? 'ok' : 'err'}">${yes ? t('IP présente dans une allowlist') : t('IP absente des allowlists')}</span> <code>${esc(JSON.stringify(r))}</code>`; }
  catch (e) { $('#alkr').textContent = e.message; }
};
$('#alk').addEventListener('keydown', e => { if (e.key === 'Enter') $('#alkb').click(); });
document.addEventListener('click', async e => {
  const rm = e.target.closest('[data-alrm]');
  if (rm) { const [l, v] = rm.dataset.alrm.split('|'); if (await confirmDlg({ title: t('Retirer de l\'allowlist ?'), target: [[t('Liste'), l], [t('Valeur'), v]], ok: t('Retirer'), danger: true })) alAct(() => api('POST', '/api/allowlists/remove', { list: l, value: v })); return; }
  const dd = e.target.closest('[data-ddel]');
  if (dd) { const [l, d] = dd.dataset.ddel.split('|'); if (await confirmDlg({ title: t('Arrêter le suivi DDNS ?'), target: [[t('Domaine'), d], [t('Liste'), l]], ok: t('Supprimer'), danger: true })) alAct(() => api('DELETE', '/api/ddns?list=' + encodeURIComponent(l) + '&domain=' + encodeURIComponent(d))); }
});

/* =====================================================================
   MÉTRIQUES (cache client + squelette immédiat)
   ===================================================================== */
LOADERS.mt = { ttl: 15000, fetch: () => api('GET', '/api/metrics'),
  skeleton() { $('#mtc').innerHTML = `<div class="grid k">${'<div class="c stat sk"><div class="sk-line"></div><div class="sk-line lg"></div></div>'.repeat(6)}</div><div class="c"><div class="sk-line" style="width:40%"></div><div class="sk-line lg" style="width:100%;height:120px"></div></div>`; },
  render() {
    const MT = this.data, sv = $('#mts').value;
    $('#mts').innerHTML = `<option value="">${t('Combiné')}</option>` + MT.sources.map(s => `<option>${esc(s.name)}</option>`).join('');
    $('#mts').value = MT.sources.some(s => s.name === sv) ? sv : '';
    renderMT();
  } };
$('#mts').onchange = () => renderMT();
function renderMT() {
  const MT = LOADERS.mt.data; if (!MT?.sources) return;
  if (!MT.sources.length) { $('#mtc').innerHTML = `<div class="c empty">${t('Aucune source. Définis METRICS_URLS dans docker-compose.yml.')}</div>`; return; }
  const sel = $('#mts').value, rows = MT.sources.filter(s => !s.error && (!sel || s.name === sel)).flatMap(s => s.samples.map(x => ({ ...x, src: s.name })));
  const byN = {}; for (const r of rows) (byN[r.n] ??= []).push(r);
  const by = (n, ks) => { const m = {}; (byN[n] || []).forEach(r => { const k = ks.map(q => (q === 'src' ? r.src : (r.l[q] || ''))).join('\u0001'); m[k] = (m[k] || 0) + r.v; }); return Object.entries(m).map(([k, v]) => [...k.split('\u0001'), v]); };
  const sum = n => (byN[n] || []).reduce((a, r) => a + r.v, 0), ix = (n, ks) => Object.fromEntries(by(n, ks).map(a => [a.slice(0, -1).join('|'), a[a.length - 1]]));
  const tb = (title, hd, r) => `<div class="c"><h3>${t(title)}</h3><div class="tw"><table><tr>${hd.map(h => `<th>${t(h)}</th>`).join('')}</tr>${r.slice(0, 20).map(x => `<tr>${x.map(c => `<td${typeof c === 'number' ? ' class="n"' : ''}>${typeof c === 'number' ? fmt(c) : esc(c)}</td>`).join('')}</tr>`).join('') || `<tr class="empty-row"><td colspan="${hd.length}">${t('Aucune donnée')}</td></tr>`}</table></div></div>`;
  const ok = sum('cs_parser_hits_ok_total'), ko = sum('cs_parser_hits_ko_total');
  const kp = [['Décisions actives', sum('cs_active_decisions')], ['Alertes', sum('cs_alerts')], ['Appels API LAPI', sum('cs_lapi_route_requests_total')], ['Hits whitelist', sum('cs_node_wl_hits_total')], ['Événements lus', sum('cs_parser_hits_total')], ['Parsés avec succès', (ok + ko ? ok / (ok + ko) * 100 : 0).toFixed(1) + ' %']];
  const ver = MT.sources.map(s => s.error ? `<span class="badge err">${esc(s.name)}</span> <span class="tx-danger">${esc(s.error)}</span>` : `<span class="badge ok">${esc(s.name)}</span> <span class="tx-muted">${esc((s.samples.find(x => x.n === 'cs_info') || { l: {} }).l.version || 'OK')}</span>`).join(' &nbsp; ');
  const srt = a => a.sort((x, y) => y[y.length - 1] - x[x.length - 1]);
  const ok_ = ix('cs_parser_hits_ok_total', ['src', 'source', 'type']), ko_ = ix('cs_parser_hits_ko_total', ['src', 'source', 'type']);
  const pi = by('cs_parser_hits_total', ['src', 'source', 'type']).map(a => { const k = a.slice(0, 3).join('|'); return [a[0], a[1], ok_[k] || 0, ko_[k] || 0, a[3]]; });
  const cur = ix('cs_buckets', ['src', 'name']), ov = ix('cs_bucket_overflowed_total', ['src', 'name']), po = ix('cs_bucket_poured_total', ['src', 'name']), ex = ix('cs_bucket_underflowed_total', ['src', 'name']);
  const sc = by('cs_bucket_instantiation_total', ['src', 'name']).map(a => { const k = a[0] + '|' + a[1]; return [a[0], a[1], cur[k] || 0, a[2], ov[k] || 0, po[k] || 0, ex[k] || 0]; }).sort((x, y) => y[3] - x[3]);
  const lat = n => ix(n, ['src', 'method', 'endpoint']), lsum = lat('cs_lapi_request_duration_seconds_sum'), lc = lat('cs_lapi_request_duration_seconds_count');
  const la = Object.keys(lc).map(k => { const p = k.split('|'); return [p[0], p[1], p[2], lc[k], (lsum[k] || 0) / lc[k] * 1000]; }).sort((x, y) => y[3] - x[3]);
  const tsum = ix('cs_parsing_time_seconds_sum', ['src', 'source', 'type']), tc = ix('cs_parsing_time_seconds_count', ['src', 'source', 'type']);
  const pt = Object.keys(tc).map(k => { const p = k.split('|'); return [p[0], p[1], tc[k], (tsum[k] || 0) / tc[k] * 1e6]; }).sort((x, y) => y[2] - x[2]);
  $('#mtc').innerHTML = `<div class="c" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:13px">${ver}</div><div class="grid k">${kp.map(([l, v]) => `<div class="c stat"><div class="kpi-label">${t(l)}</div><div class="kpi-value">${typeof v === 'number' ? fmt(v) : v}</div></div>`).join('')}</div>`
    + tb('Machines (API LAPI)', ['Source', 'Machine', 'Méthode', 'Route', 'Appels'], srt(by('cs_lapi_machine_requests_total', ['src', 'machine', 'method', 'route'])))
    + tb('Bouncers (API LAPI)', ['Source', 'Bouncer', 'Méthode', 'Route', 'Appels'], srt(by('cs_lapi_bouncer_requests_total', ['src', 'bouncer', 'method', 'route'])))
    + tb('Sources de logs / parsers', ['Source', 'Fichier', 'OK', 'KO', 'Lus'], pi.sort((x, y) => y[4] - x[4]))
    + tb('Scénarios', ['Source', 'Scénario', 'Actuel', 'Instanciés', 'Overflow', 'Versés', 'Expirés'], sc)
    + tb('Latence LAPI', ['Source', 'Méthode', 'Endpoint', 'Requêtes', 'Moy. (ms)'], la.map(r => [r[0], r[1], r[2], r[3], +r[4].toFixed(1)]))
    + tb('Temps de parsing', ['Source', 'Fichier', 'Événements', 'Moy. (µs)'], pt.map(r => [r[0], r[1], r[2], +r[3].toFixed(1)]));
}

/* =====================================================================
   STATISTIQUES HISTORIQUES
   ===================================================================== */
LOADERS.hs = { ttl: 60000, fetch: () => api('GET', '/api/history'), skeleton() { $('#hc').innerHTML = `<div class="c empty">${t('Chargement…')}</div>`; }, render: () => renderHS() };
$('#hr').onchange = () => { renderHS(); syncHashSoon(); };
function renderHS() {
  const DH = LOADERS.hs.data?.days || {};
  const N = +$('#hr').value, dk = i => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10), cur = [...Array(N)].map((_, i) => dk(N - 1 - i)), prev = [...Array(N)].map((_, i) => dk(2 * N - 1 - i));
  const agg = ks => { const o = { n: 0, dec: 0, ips: {}, sc: {}, cn: {}, as: {}, m: {}, d: {} }; ks.forEach(k => { const d = DH[k]; if (!d) return; o.n += d.n; o.dec += d.dec; for (const f of ['sc', 'cn', 'as', 'm']) for (const x in d[f]) o[f][x] = (o[f][x] || 0) + d[f][x]; for (const x in d.ips) { o.ips[x] = (o.ips[x] || 0) + d.ips[x]; (o.d[x] = o.d[x] || new Set()).add(k); } }); return o; };
  const C = agg(cur), P = agg(prev), Ln = o => Object.keys(o).length;
  const pc = (a, b) => (b ? `<span class="delta ${a > b ? 'up' : 'down'}">${a > b ? '▲' : '▼'} ${Math.abs((a - b) / b * 100).toFixed(0)} %</span>` : a ? `<span class="delta up">▲ ${t('nouveau')}</span>` : '');
  const kp = [['Alertes', C.n, P.n], ['IPs uniques', Ln(C.ips), Ln(P.ips)], ['Pays', Ln(C.cn), Ln(P.cn)], ['Scénarios', Ln(C.sc), Ln(P.sc)]];
  const top10 = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const rec = Object.entries(C.d).filter(([, s]) => s.size >= 3).map(([ip, s]) => [ip, s.size]).sort((a, b) => b[1] - a[1]).slice(0, 10), quiet = Object.keys(P.m).filter(m => !C.m[m]).map(m => [m, P.m[m]]);
  $('#hc').innerHTML = `<div class="grid k">${kp.map(([l, a, b]) => `<div class="c stat"><div class="kpi-label">${t(l)}</div><div class="kpi-value">${fmt(a)}</div><div class="stat-foot">${pc(a, b)} <span>${t('vs période préc.')}</span></div></div>`).join('')}
    <div class="c stat"><div class="kpi-label">${t('Couverture')}</div><div class="kpi-value">${C.n ? Math.round(C.dec / C.n * 100) : 0} %</div><div class="stat-foot">${fmt(C.n - C.dec)} ${t('alertes sans décision')}</div></div></div>
    <div class="c"><h3>${t('Activité par jour')}</h3><div id="hsChart" class="chart-wrap"></div></div>
    <div class="grid g2">${list('Top IPs', top10(C.ips), { ban: true, fmt: k => `<span class="ip">${esc(k)}</span>` })}${list('Récidivistes (≥ 3 jours)', rec, { ban: true, fmt: k => `<span class="ip">${esc(k)}</span>` })}${list('Top scénarios', top10(C.sc))}${list('Top pays', top10(C.cn), { fmt: cc })}${list('Top AS', top10(C.as))}${list('Top machines', top10(C.m))}${list('Machines silencieuses (actives période préc.)', quiet)}</div>`;
  syncHashSoon();
  barChart($('#hsChart'), cur.map(k => DH[k]?.n || 0), { cls: 'amber', aria: t('Activité par jour'), label: i => new Date(cur[i] + 'T12:00:00Z').toLocaleDateString(DTL(), { weekday: 'short', day: 'numeric', month: 'short' }) });
}

/* =====================================================================
   NOTIFICATIONS
   ===================================================================== */
const RULE_LBL = { 'alert-threshold': 'Seuil d\'alertes', 'alert-spike': 'Pic d\'alertes', 'new-alert': 'Nouvelle alerte', 'ip-ban': 'Nouveau ban', 'new-cve': 'Nouveau CVE', 'lapi-availability': 'Disponibilité LAPI' };
LOADERS.nf = { ttl: 20000, fetch: () => api('GET', '/api/notif'), render: () => renderNF() };
const nfo = async (b, okMsg) => { try { await api('POST', '/api/notif', b); LOADERS.nf.data = await api('GET', '/api/notif'); LOADERS.nf.at = Date.now(); renderNF(); if (okMsg) toast(okMsg); return true; } catch (e) { fail(e); return false; } };
function renderNF() {
  const N = LOADERS.nf.data; if (!N) return;
  $('#nrc').innerHTML = N.channels.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  $('#nct').innerHTML = `<tr><th>${t('Nom')}</th><th>${t('Type')}</th><th>URL</th><th>${t('Token')}</th><th>${t('En-têtes')}</th><th></th></tr>` + (N.channels.map(c => `<tr><td>${esc(c.name)}</td><td><span class="badge ok">${esc(c.type)}</span></td><td class="ip">${esc(c.url)}</td><td>${c.k ? '••••' : '-'}</td><td class="ip">${esc(Object.keys(c.headers || {}).join(', ') || '-')}</td><td class="n"><span class="row-actions"><button class="xs w" data-nt="${esc(c.id)}">${t('Tester')}</button><button class="red xs w" data-ndc="${esc(c.id)}|${esc(c.name)}" aria-label="${t('Supprimer')}">✕</button></span></td></tr>`).join('') || `<tr class="empty-row"><td colspan="6">${t('Aucune donnée')}</td></tr>`);
  $('#nrt').innerHTML = `<tr><th>${t('Nom')}</th><th>${t('Type')}</th><th>${t('Canal')}</th><th>${t('Fenêtre / seuil')}</th><th>${t('Filtre')}</th><th></th></tr>` + (N.rules.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(t(RULE_LBL[r.type] || r.type))}</td><td>${esc((N.channels.find(c => c.id === r.channel) || {}).name)}</td><td>${esc(r.window)} min / ${esc(r.threshold)}</td><td>${esc(r.scenario || '-')}</td><td class="n"><span class="row-actions"><button class="xs w${r.enabled ? ' on' : ''}" data-ntg="${esc(r.id)}" aria-pressed="${r.enabled}">${t(r.enabled ? 'Actif' : 'Inactif')}</button><button class="red xs w" data-ndr="${esc(r.id)}|${esc(r.name)}" aria-label="${t('Supprimer')}">✕</button></span></td></tr>`).join('') || `<tr class="empty-row"><td colspan="6">${t('Aucune donnée')}</td></tr>`);
  renderNLog();
}
function renderNLog() {
  const N = LOADERS.nf.data; if (!N) return;
  const q = $('#nlq').value.trim().toLowerCase(), st = $('#nls').value;
  const L = N.log.filter(l => (!st || l.st === st) && (!q || [l.rule, l.title, l.er].join(' ').toLowerCase().includes(q)));
  $('#nlg').innerHTML = `<tr><th>${t('Date')}</th><th>${t('Règle')}</th><th>${t('Titre')}</th><th>${t('État')}</th></tr>` + (L.slice(0, 100).map(l => `<tr><td>${fd(l.t)}</td><td>${esc(l.rule)}</td><td>${esc(l.title)}</td><td>${l.st === 'ok' ? '<span class="badge ok">ok</span>' : `<span class="badge err">${esc(l.st)}</span> <span class="tx-muted">${esc(l.er)}</span>`}</td></tr>`).join('') || `<tr class="empty-row"><td colspan="4">${t('Aucune donnée')}</td></tr>`);
}
$('#nlq').addEventListener('input', renderNLog); $('#nls').onchange = renderNLog;
$('#nlc').onclick = async () => { if (await confirmDlg({ title: t('Vider l\'historique d\'envoi ?'), ok: t('Vider l\'historique'), danger: true })) nfo({ op: 'clearLog' }, t('Action effectuée')); };
function parseHeaderLines(txt) {
  const out = {};
  for (const line of txt.split('\n').map(s => s.trim()).filter(Boolean)) {
    const i = line.indexOf(':');
    if (i < 1) throw new Error(t('Ligne d\'en-tête invalide') + ' : ' + line);
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}
$('#nca').onclick = async () => {
  let headers; try { headers = parseHeaderLines($('#nh').value); } catch (e) { return fail(e); }
  if (await nfo({ op: 'addChannel', name: $('#nn').value, type: $('#nty').value, url: $('#nu').value.trim(), k: $('#nk').value, topic: $('#ntp').value, headers }, t('Action effectuée'))) ['#nn', '#nu', '#nk', '#ntp', '#nh'].forEach(s => { $(s).value = ''; });
};
$('#nra').onclick = async () => { if (await nfo({ op: 'addRule', name: $('#nrn').value, type: $('#nrty').value, channel: $('#nrc').value, window: $('#nrw').value, threshold: $('#nrth').value, scenario: $('#nrs').value }, t('Action effectuée'))) ['#nrn', '#nrw', '#nrth', '#nrs'].forEach(s => { $(s).value = ''; }); };
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-nt],[data-ndc],[data-ndr],[data-ntg]'); if (!b) return;
  if (b.dataset.nt) { b.disabled = true; await nfo({ op: 'test', id: b.dataset.nt }, t('Envoyé')); b.disabled = false; }
  else if (b.dataset.ntg) nfo({ op: 'toggle', id: b.dataset.ntg });
  else if (b.dataset.ndc) { const [id, n] = b.dataset.ndc.split('|'); if (await confirmDlg({ title: t('Supprimer ce canal et ses règles ?'), target: [[t('Canal'), n]], ok: t('Supprimer'), danger: true })) nfo({ op: 'delChannel', id }); }
  else if (b.dataset.ndr) { const [id, n] = b.dataset.ndr.split('|'); if (await confirmDlg({ title: t('Supprimer cette règle ?'), target: [[t('Règle'), n]], ok: t('Supprimer'), danger: true })) nfo({ op: 'delRule', id }); }
});

/* =====================================================================
   BLOCKLISTS
   ===================================================================== */
let blT = null;
LOADERS.bl = { ttl: 5000, fetch: () => api('GET', '/api/blocklists'), render() { renderBL(); clearTimeout(blT); if (this.data.running && tab === 'bl') blT = setTimeout(() => ensure('bl', true), 2500); } };
const blo = async (b, okMsg) => { try { await api('POST', '/api/blocklists', b); if (okMsg) toast(okMsg); ensure('bl', true); return true; } catch (e) { fail(e); return false; } };
function renderBL() {
  const BL = LOADERS.bl.data; if (!BL) return;
  const c = BL.cfg, l = BL.last, p = BL.progress;
  const errs = l?.exErr ? ` · <span class="tx-danger">${esc(tr(l.exErr))}</span>` : '';
  $('#blc').innerHTML = `<div class="card-head"><h3><span>${ICO.block}</span>${t('Import de blocklists')}</h3><span class="tx-muted" style="font-size:12.5px">${BL.feeds.length} ${t('flux')} · ${t('dédoublonnage, allowlists respectées')}</span></div>
    <fieldset class="w" style="border:0;padding:0;margin:0"><div class="toolbar">
      <label class="check"><input type="checkbox" id="ble" ${c.enabled ? 'checked' : ''}> ${t('Import automatique')}</label>
      <div class="field"><label for="blp">${t('Preset')}</label><select id="blp">${['embedded', 'server', 'max'].map(x => `<option ${x === c.preset ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="field"><label for="bld">${t('Durée')}</label><input id="bld" value="${esc(c.duration)}" class="w-sm" list="durList"></div>
      <div class="field"><label for="bli">${t('Intervalle (min)')}</label><input id="bli" value="${c.interval}" class="w-sm" inputmode="numeric" type="number" min="5" max="1440"></div>
      <div class="field"><label for="blm">${t('Max IPs')}</label><input id="blm" value="${c.max}" class="w-sm" inputmode="numeric" type="number" min="0" title="${t('0 = illimité (embedded : 15000)')}"></div>
      <div class="field"><label for="bln">${t('Notif')}</label><select id="bln"><option value="">${t('aucune')}</option>${BL.channels.map(x => `<option value="${esc(x.id)}" ${x.id === c.channel ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
    </div>
    <div class="toolbar"><button id="bls">${t('Enregistrer')}</button><button id="blr" class="on" ${BL.running ? 'disabled' : ''}>${t('Importer maintenant')}</button><button id="bly" ${BL.running ? 'disabled' : ''}>${t('Simulation')}</button><button id="blx" class="red ml-auto">${t('Purger les IPs importées')}</button></div></fieldset>
    ${p ? `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.done}"><span style="width:${p.total ? p.done / p.total * 100 : 0}%"></span></div><div class="note">⏳ ${t('Import en cours…')} ${p.done}/${p.total} · ${fmt(p.pushed)} ${t('envoyées')}${p.current.length ? ' · ' + esc(p.current.join(', ')) : ''}</div>`
      : `<div class="note">${l ? `${t('Dernier')} : ${fd(l.at)}${l.dry ? ' (simulation)' : ''} - ${fmt(l.pushed)} ${t('envoyées')}, ${fmt(l.skipped)} ${t('ignorées')}, ${fmt(l.errors)} ${t('erreurs')}, ${Math.round(l.dur / 1000)} s` : t('Aucun import')} · ${fmt(BL.total)} ${t('IPs suivies')} · ${t('prochain')} : ${c.enabled && BL.next > 1 ? fd(BL.next) : '-'}${BL.bouncerKey ? '' : ` · <span class="tx-danger">${t('dédoublonnage LAPI inactif (LAPI_BOUNCER_KEY)')}</span>`}${errs}</div>`}`;
  renderBLFeeds();
  $('#bls').onclick = () => blo({ op: 'cfg', enabled: $('#ble').checked, preset: $('#blp').value, duration: $('#bld').value.trim(), interval: $('#bli').value, max: $('#blm').value, channel: $('#bln').value }, t('Enregistré'));
  $('#blr').onclick = async () => { if (await confirmDlg({ title: t('Lancer l\'import maintenant ?'), target: [[t('Preset'), c.preset], [t('Durée'), c.duration], [t('Flux'), BL.feeds.filter(f => f.on).length + ' / ' + BL.feeds.length]], ok: t('Lancer') })) blo({ op: 'run' }, t('Import lancé')); };
  $('#bly').onclick = () => blo({ op: 'run', dry: true }, t('Import lancé'));
  $('#blx').onclick = async () => { if (await confirmDlg({ title: t('Supprimer toutes les décisions importées (origine blocklist-import) ?'), target: [[t('IPs suivies'), fmt(BL.total)]], ok: t('Purger'), danger: true })) blo({ op: 'purge' }, t('Action effectuée')); };
}
function renderBLFeeds() {
  const BL = LOADERS.bl.data; if (!BL) return;
  const q = $('#blq').value.trim().toLowerCase(), st = $('#blqs').value;
  const F = BL.feeds.filter(f => (!q || (f.name + ' ' + f.url).toLowerCase().includes(q)) && (!st || (st === 'on' ? f.on : !!f.last?.err)));
  $('#blt').innerHTML = `<tr><th></th><th>${t('Flux')}</th><th>${t('Dernière exécution')}</th><th class="n">${t('Lues')}</th><th class="n">${t('Nouvelles')}</th><th class="n">${t('Ignorées')}</th><th class="n">${t('Envoyées')}</th><th>${t('État')}</th><th></th></tr>`
    + (F.map(f => { const L = f.last; return `<tr><td><input type="checkbox" class="w" data-blt="${esc(f.id)}" ${f.on ? 'checked' : ''} aria-label="${esc(f.name)}"></td><td><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer" class="link">${esc(f.name)}</a>${f.custom ? ' <span class="badge sim">custom</span>' : ''}</td>
      <td class="feed-meta">${L?.at ? fd(L.at) + (L.dur ? ` · ${(L.dur / 1000).toFixed(1)} s` : '') + (L.dry ? ' · sim.' : '') : '-'}</td><td class="n">${L ? fmt(L.n) : '-'}</td><td class="n">${L ? fmt(L.new) : '-'}</td><td class="n">${L?.skipped != null ? fmt(L.skipped) : '-'}</td><td class="n">${L?.pushed != null ? fmt(L.pushed) : '-'}</td>
      <td>${L ? (L.err ? `<div class="err-detail">${esc(tr(L.err))}</div>` : '<span class="badge ok">OK</span>') : '<span class="tx-muted">-</span>'}</td><td class="n">${f.custom ? `<button class="red xs w" data-bld="${esc(f.id)}|${esc(f.name)}" aria-label="${t('Supprimer')}">✕</button>` : ''}</td></tr>`; }).join('') || `<tr class="empty-row"><td colspan="9">${t('Aucun flux')}</td></tr>`);
}
$('#blq').addEventListener('input', renderBLFeeds); $('#blqs').onchange = renderBLFeeds;
document.addEventListener('change', e => { if (e.target.dataset?.blt) blo({ op: 'toggle', id: e.target.dataset.blt, on: e.target.checked }); });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-bld]'); if (!b) return;
  const [id, n] = b.dataset.bld.split('|');
  if (await confirmDlg({ title: t('Supprimer ce flux personnalisé ?'), target: [[t('Flux'), n]], ok: t('Supprimer'), danger: true })) blo({ op: 'delCustom', id }, t('Action effectuée'));
});
$('#cba').onclick = async () => { if (await blo({ op: 'addCustom', name: $('#cbn').value, url: $('#cbu').value.trim(), c: $('#cbc').value, f: $('#cbf').value }, t('Action effectuée'))) { $('#cbn').value = ''; $('#cbu').value = ''; } };

/* =====================================================================
   PARAMÈTRES
   ===================================================================== */
async function loadSettings(force) {
  const el = $('#srvInfo'); el.textContent = t('Chargement…');
  try { const s = serverPos(await loadMapCfg(force)); el.textContent = s ? `${s.name} · ${s.lat.toFixed(3)}, ${s.lon.toFixed(3)}${s.ip ? ' · ' + s.ip : ''}` : t('Position indisponible (accès Internet requis).'); }
  catch { el.textContent = t('Position indisponible'); }
}
$('#srvRefresh').onclick = () => loadSettings(true);
$('#lang').value = I18N.lang;
$('#lang').onchange = e => {
  I18N.setLang(e.target.value);
  updateHeader(); navCounts(); Object.keys(SVIEW).forEach(svRenderBtn);
  DATA_VIEWS.forEach(v => dirty.add(v));
  if (DATA_VIEWS.includes(tab)) { if (tab === 'map') renderMap(); else renderActive(); }
  for (const k in LOADERS) if (LOADERS[k].data !== undefined) LOADERS[k].render();
  loadSettings(); loadHealth(); loadMe(); ['aq', 'df'].forEach(renderActiveChips);
  $('#sbStatus').textContent = clock();
};

/* =====================================================================
   DÉMARRAGE
   ===================================================================== */
/* =====================================================================
   API D'EXTENSION (window.CSUI) — utilisée par les modules (ex. engine.js)
   Un module s'enregistre de façon synchrone au chargement du script ; le démarrage
   a lieu ensuite, sur DOMContentLoaded, pour que ses vues et ses textes soient pris en compte.
   ===================================================================== */
/** Groupes de navigation (clés stables) et alias rétro-compatibles. */
const NAV_GROUPS = ['overview', 'threats', 'engine', 'config'];
const GROUP_ALIAS = { monitor: 'engine', surveillance: 'engine', security: 'engine', 'security-engine': 'engine', configuration: 'config', menaces: 'threats', overview: 'overview' };
/** Libellé de groupe existant, ou créé (avant « Configuration ») pour une clé inconnue. */
function navGroup(key, title) {
  let g = $(`.nav .nav-group[data-group="${key}"]`);
  if (g) return g;
  g = document.createElement('p'); g.className = 'nav-group'; g.dataset.group = key; g.textContent = title || key;
  const cfg = $('.nav .nav-group[data-group="config"]');
  if (cfg && key !== 'config') cfg.before(g); else $('.nav').appendChild(g);
  return g;
}
/**
 * Enregistre une nouvelle vue : bouton dans la barre latérale, section, titre, chargeur avec cache.
 * @param {object} v { id, title (texte source FR), group: 'overview'|'threats'|'engine'|'config' (alias : 'monitor' = 'engine'),
 *                     icon (clé ICO ou SVG), html, desc? (description FR sous le titre), actions? (HTML des actions d'en-tête),
 *                     groupTitle? (libellé si le groupe n'existe pas), loader?: { ttl, fetch(), render(), skeleton?() }, onShow?(),
 *                     after?: id de la vue après laquelle insérer, before?: id de la vue avant laquelle insérer }
 */
function registerView(v) {
  if (!/^[a-z][a-z0-9-]{1,30}$/.test(v.id) || TITLES[v.id]) throw new Error('registerView: id invalide ou déjà pris : ' + v.id);
  TITLES[v.id] = v.title; TABS.push(v.id);
  if (v.desc) DESCS[v.id] = v.desc;
  if (v.loader) LOADERS[v.id] = v.loader;
  if (v.onShow) VIEW_HOOKS[v.id] = { onShow: v.onShow };
  const sec = document.createElement('section');
  sec.id = v.id; sec.className = 'stack hide'; sec.innerHTML = v.html || '';
  $('#content').appendChild(sec);
  if (v.actions) { const pa = document.createElement('div'); pa.className = 'pa hide'; pa.dataset.pa = v.id; pa.innerHTML = v.actions; $('#pageActions').appendChild(pa); pa.querySelectorAll('[data-ico]').forEach(el => { el.innerHTML = ICO[el.dataset.ico] || ''; }); }
  const btn = document.createElement('button');
  btn.dataset.t = v.id; btn.className = 'nav-item';
  btn.innerHTML = `<span class="nav-ico">${ICO[v.icon] || v.icon || ''}</span><span>${esc(v.title)}</span>`;
  const after = v.after && $(`.nav [data-t="${v.after}"]`), before = v.before && $(`.nav [data-t="${v.before}"]`);
  if (after) after.after(btn);
  else if (before) before.before(btn);
  else {
    const key = GROUP_ALIAS[v.group] || v.group || 'engine';
    let last = navGroup(key, v.groupTitle);
    for (let n = last.nextElementSibling; n && !n.classList.contains('nav-group'); n = n.nextElementSibling) last = n;
    last.after(btn);
  }
  sec.querySelectorAll('[data-ico]').forEach(el => { el.innerHTML = ICO[el.dataset.ico] || ''; });
  return sec;
}
window.CSUI = Object.freeze({
  registerView, go, ensure, load, api, t, T, tr, esc, fmt, fd, ago, toast, fail, showErr,
  confirmDlg, promptDlg, openModal, closeModal, banDlg, ipDlg, showAlert, copyText,
  cc, cname, flagImg, ccOf, cat, COL, ICO, list, topN, barChart, pagerHtml, pageSlice, pg, PG_RENDER,
  onData: f => DATA_LISTENERS.push(f), get data() { return D; }, get tab() { return tab; }, ls,
  // v3 (ajouts) : groupes de navigation, langage de requête, en-tête de page
  groups: NAV_GROUPS, parseQ, serQ, filt, closePops, updateHeader,
});

/* =====================================================================
   DÉMARRAGE (après le chargement des modules)
   ===================================================================== */
function start() {
I18N.capture(); I18N.apply();
$('#thSel').value = ls.get('th', 'dark'); applyTheme();
$('#ext').checked = ls.get('ext', '0') === '1';
$('#ext').onchange = e => { ls.set('ext', e.target.checked ? '1' : '0'); paintSnapshot(); load(); };
$('#rg').onchange = () => { syncRangeChips(); paintSnapshot(); load(); syncHashSoon(); };
$('#rf').onclick = () => { load(); loadHealth(); if (LOADERS[tab]) ensure(tab, true); if (tab === 'st') loadSettings(true); };
Object.keys(SVIEW).forEach(svRenderBtn);
started = true;
// Lien partagé (#vue?q=…) prioritaire, sinon dernière vue ouverte.
if (!applyHash(true)) go(TABS.includes(ls.get('tab')) ? ls.get('tab') : 'dash');
paintSnapshot(); load(); loadHealth(); loadMe();
setInterval(() => { if (!document.hidden && !mdOpen()) load(); }, 60000);
setInterval(() => { if (!document.hidden) loadHealth(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); loadHealth(); } });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
