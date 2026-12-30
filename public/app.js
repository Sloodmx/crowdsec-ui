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
  ext: _svg('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'),
  cols: _svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path d="M15 3v18"/>'),
  expand: _svg('<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>'),
  check: _svg('<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>'),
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
  st: 'Interface, position du serveur, réputation CTI et connexion à CrowdSec.',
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
/** Pluriel simple FR/EN (1 alerte / 2 alertes), partagé via CSUI. */
const plural = (n, one, many) => (+n === 1 ? one : many);
const tPlural = (n, oneKey, manyKey) => plural(n, t(oneKey), t(manyKey));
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
const flagImg = cn => { const c = ccOf(cn); if (!c) return `<span title="${t('Pays inconnu')}" aria-hidden="true" class="unk-cc">-</span>`; return `<img src="https://flagcdn.com/w20/${c.toLowerCase()}.png" alt="${c}" title="${esc(cname(cn))}" width="20" height="15" loading="lazy" decoding="async" referrerpolicy="no-referrer">`; };
const cc = cn => { const c = ccOf(cn); if (!c) return esc(cn) || '-'; return `<span class="cc">${flagImg(c)}${esc(cname(cn))}</span>`; };
const dtag = d => `<span class="badge ${esc(String(d.type || '').toLowerCase())}">${esc(d.type || '?')}</span>`;
const okBadge = err => (err ? `<span class="badge err" title="${esc(err)}">${t('erreur')}</span>` : '<span class="badge ok">OK</span>');

/* =====================================================================
   API
   ===================================================================== */
let lastWrite = 0;                      // time of the last successful write: a /api/data request sent before it is outdated
async function api(m, u, b, { signal, timeout = 60000 } = {}) {
  const h = {};
  if (m !== 'GET') { h['X-Requested-With'] = 'crowdsec-ui'; if (b) h['Content-Type'] = 'application/json'; }
  const ctl = new AbortController();
  let timer = null, timedOut = false;
  const onAbort = () => ctl.abort();
  if (signal) { if (signal.aborted) ctl.abort(); else signal.addEventListener('abort', onAbort, { once: true }); }
  timer = setTimeout(() => { timedOut = true; ctl.abort(); }, Math.max(1000, +timeout || 60000));
  let r, txt;
  try {
    r = await fetch(u, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined, credentials: 'same-origin', signal: ctl.signal });
    if (r.status === 401) { toLogin(); throw new Error(t('Session expirée')); }
    txt = await r.text();
  } catch (e) {
    if (signal?.aborted) { const err = new Error(t('Requête annulée')); err.aborted = true; throw err; }
    if (timedOut) { const err = new Error(t('Délai dépassé (voir les logs du conteneur)')); err.timeout = true; throw err; }
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
  let j = {}; try { j = txt ? JSON.parse(txt) : {}; } catch {}
  if (!r.ok) { const e = new Error(tr(j.error || ('HTTP ' + r.status))); e.status = r.status; throw e; }
  if (m !== 'GET') lastWrite = performance.now();
  return j;
}
function clearSnapshots() {
  try { Object.keys(localStorage).filter(k => k.startsWith('D:')).forEach(k => localStorage.removeItem(k)); } catch {}
}
/** Session absente ou expirée : retour à la page de connexion, puis à la page courante. */
let leaving = false;
function toLogin() {
  clearSnapshots();                                                  // ne pas laisser les données d'un utilisateur à la session suivante
  if (leaving) return; leaving = true;
  const here = location.pathname + location.search + location.hash;   // le hash (vue + filtre partagé) survit à la connexion
  location.replace('/login' + (here && here !== '/' ? '?next=' + encodeURIComponent(here) : ''));
}
function setMsg(msg, err = false, src = '') {
  const el = $('#msg');
  el.textContent = msg || '';
  if (err) { el.dataset.err = '1'; el.dataset.src = src; }
  else { delete el.dataset.err; delete el.dataset.src; }
}
const showErr = (e, src = '') => setMsg(t('Erreur') + ' : ' + (e?.message || String(e)), true, src);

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

let mdReturn = null, mdCb = null, mdSeq = 0, mdBack = null, mdParents = [], mdRestoring = 0;
// mdSeq: changes on every open/close; mdBack: reopens the current sheet (IP, alert);
// mdParents: stack of parent sheets so Cancel/Close restores the sheet a confirmation/ban/allowlist was opened from.
const FOCUSABLE = 'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea,a[href],[tabindex]:not([tabindex="-1"])';
function shellInert(on) {
  const sh = $('.app-shell'); if (!sh) return;
  if (on) { sh.setAttribute('inert', ''); sh.setAttribute('aria-hidden', 'true'); }
  else { sh.removeAttribute('inert'); sh.removeAttribute('aria-hidden'); }
}
function openModal(html, { size = '', onClose, reopen } = {}) {
  const wasOpen = mdOpen();
  if (!wasOpen && !mdRestoring) mdReturn = document.activeElement;   // modal opened from a modal: keep the original element
  if (wasOpen && !mdRestoring && mdBack) mdParents.push(mdBack);     // keep the parent sheet for Cancel
  if (mdCb) { const cb = mdCb; mdCb = null; try { cb(undefined); } catch {} }
  mdCb = onClose || null; mdSeq++; mdBack = reopen || null;
  const box = $('#mdb'); box.className = size; box.innerHTML = html; box.tabIndex = -1;
  $('#md').classList.remove('hide'); document.body.style.overflow = 'hidden'; shellInert(true);
  (box.querySelector('[autofocus]') || box.querySelector(FOCUSABLE) || box).focus();
}
function closeModal(v, silent) {
  if ($('#md').classList.contains('hide')) return;
  const cb = mdCb; mdCb = null; mdSeq++;
  // Cancel/Close (falsy value): restore the parent sheet. Accept/silent navigation closes the whole stack.
  const restore = !silent && !v && mdParents.length ? mdParents.pop() : null;
  if (silent || v) mdParents = [];
  mdBack = restore || null;
  $('#md').classList.add('hide'); document.body.style.overflow = ''; shellInert(false);
  if (cb) cb(v);
  if (restore) {
    mdRestoring++;
    try { restore(); } catch (e) { console.error(e); }
    finally { mdRestoring--; }
  } else if (!silent) {
    mdBack = null;
    (mdReturn?.isConnected ? mdReturn : focusTwin(mdReturn))?.focus();
  }
}
/* Tables and facets are rebuilt on every render: find the new element standing for the old one (same data-* attributes, same row). */
const FOCUS_ATTRS = ['fx', 'fmore', 'pg', 'pgsize', 'asort', 'gsort', 'dsort', 'asel', 'ipd', 'qban', 'ardel', 'undec', 'xf', 'ad'];
function focusTwin(el) {
  const k = el?.dataset && FOCUS_ATTRS.find(a => a in el.dataset);
  if (!k) return el?.id ? document.getElementById(el.id) : null;
  const sel = `[data-${k}="${CSS.escape(el.dataset[k])}"]`, row = k !== 'ad' && el.closest('tr[data-ad]');
  return (row && $(`tr[data-ad="${CSS.escape(row.dataset.ad)}"] ${sel}`)) || $(`#content ${sel}`);
}
/** Runs a render and gives the focus back to the same control (keyboard use, automatic refresh). */
function keepFocus(render) {
  const el = document.activeElement; render();
  if (el && el !== document.body && !el.isConnected) focusTwin(el)?.focus({ preventScroll: true });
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
    if (!f.length) { e.preventDefault(); return; }
    if (!f.includes(document.activeElement)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    else if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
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
  showTip(`<small>${esc(c.label(i))}</small><b>${fmt(c.vals[i])}</b> ${tPlural(c.vals[i], 'alerte', 'alertes')}`, e.clientX, e.clientY);
});

/* =====================================================================
   GRAPHIQUE D'ACTIVITÉ (style Console CrowdSec)
   Onglets métriques avec total, barres empilées par catégorie, axe Y gradué, légende totaux / %.
   ===================================================================== */
const ACT = { metric: ls.get('actMetric', 'alerts'), gran: ls.get('actGran', 'auto'), data: null };
const ACT_METRICS = {
  alerts: { l: 'Alertes', info: 'Alertes levées par vos Security Engines sur la période.', add: (m, a) => m.n++ },
  dec: { l: 'Attaques bloquées', info: 'Décisions (bans, captchas…) créées à la suite des alertes.', add: (m, a) => { m.n += a.dec || 0; } },
  ips: { l: 'IPs uniques', info: 'Adresses IP distinctes à l\'origine des alertes.', add: (m, a) => { (m.s || (m.s = new Set())).add(a.ip); m.n = m.s.size; } },
  events: { l: 'Événements', info: 'Lignes de journaux ou requêtes ayant déclenché les scénarios.', add: (m, a) => { m.n += a.n || 0; } },
};
const kfmt = v => (v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(v >= 1e4 ? 1 : 2).replace(/\.?0+$/, '') + 'k' : fmt(v));
const kfmtAxis = v => (v >= 1e3 ? (v / 1e3).toFixed(2) + 'k' : fmt(v));
function renderActivity() {
  const el = $('#ts'); if (!el) return;
  const A = D.alerts, h = rangeH(), now = Date.now();
  const gran = ACT.gran === 'auto' ? (h <= 48 ? 'h' : 'd') : ACT.gran === 'h' && h > 168 ? 'd' : ACT.gran;
  // Seaux alignés : heure pleine ou minuit local.
  const t1 = new Date(now); if (gran === 'h') t1.setMinutes(0, 0, 0); else t1.setHours(0, 0, 0, 0);
  const step = gran === 'h' ? 36e5 : 864e5, start = now - h * 36e5, N = Math.max(1, Math.ceil((t1 - start) / step) + 1);   // first bucket is partial: it holds the start of the period
  const b0 = t1.getTime() - (N - 1) * step;
  const idx = ts => { if (gran === 'd') { const d = new Date(ts); d.setHours(0, 0, 0, 0); return Math.round((d - b0) / step); } return Math.floor((ts - b0) / step); };
  const cats = Object.keys(COL), M = ACT_METRICS[ACT.metric] ? ACT.metric : 'alerts';
  const totals = {}, tot = Object.fromEntries(Object.keys(ACT_METRICS).map(k => [k, { n: 0 }]));
  const B = Array.from({ length: N }, () => Object.fromEntries(cats.map(c => [c, { n: 0 }])));
  for (const a of A) {
    const ts = Date.parse(a.at); if (!Number.isFinite(ts) || ts < start) continue;
    for (const k of Object.keys(ACT_METRICS)) ACT_METRICS[k].add(tot[k], a);
    const i = idx(ts); if (i < 0 || i >= N) continue;
    const c = cat(a.scenario); ACT_METRICS[M].add(B[i][c], a);
    ACT_METRICS[M].add(totals[c] || (totals[c] = { n: 0 }), a);
  }
  const stacks = B.map(b => cats.map(c => b[c].n)), sums = stacks.map(s => s.reduce((x, y) => x + y, 0));
  // Axe Y « propre » : 0, max/2, max arrondis.
  const raw = Math.max(1, ...sums), p10 = 10 ** Math.floor(Math.log10(raw)), yst = Math.max(2, p10 >= 100 ? p10 / 2 : p10 / 5), top = Math.ceil(raw / yst) * yst;   // even, so that top / 2 is a whole number
  const W = Math.max(320, Math.round(el.clientWidth || 900)), H = 260, L = 52, R = 12, T = 14, Bm = 28, cw = (W - L - R) / N, bw = Math.max(2, Math.min(cw * (N > 60 ? .8 : .72), 120));
  const y = v => T + (H - T - Bm) * (1 - v / top);
  // Day labels are read at noon: across a DST change, b0 + i days can fall at 23:00 the day before.
  const lbl = i => { const d = new Date(b0 + i * step + (gran === 'd' ? 432e5 : 0)); return gran === 'h' ? d.toLocaleString(DTL(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(DTL(), { month: 'short', day: '2-digit' }); };
  const every = Math.max(1, Math.ceil(N / Math.floor((W - L) / (gran === 'h' ? 90 : 70))));
  const xl = i => { const d = new Date(b0 + i * step); return gran === 'h' ? (d.getHours() === 0 ? d.toLocaleDateString(DTL(), { month: 'short', day: '2-digit' }) : d.toLocaleTimeString(DTL(), { hour: '2-digit', minute: '2-digit' })) : lbl(i); };
  let svg = `<svg class="act-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc(t(ACT_METRICS[M].l))}"><defs>${cats.map((c, k) => `<linearGradient id="actg${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${COL[c]}" stop-opacity=".85"/><stop offset="1" stop-color="${COL[c]}" stop-opacity=".85"/></linearGradient>`).join('')}</defs>`;
  for (const v of [0, top / 2, top]) svg += `<line class="act-grid${v ? '' : ' base'}" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="act-yl" x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${kfmtAxis(v)}</text>`;
  stacks.forEach((s, i) => {
    const x = L + i * cw + (cw - bw) / 2; let acc = 0;
    svg += `<g class="act-col" data-i="${i}">`;
    s.forEach((v, k) => { if (!v) return; const y1 = y(acc + v), y0 = y(acc); acc += v; svg += `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, y0 - y1).toFixed(1)}" fill="url(#actg${k})"${k === s.findLastIndex(z => z) ? ' rx="2"' : ''}/>`; });
    svg += `<rect class="act-hit" x="${(L + i * cw).toFixed(1)}" y="${T}" width="${cw.toFixed(1)}" height="${H - T - Bm}"/></g>`;
    if (i % every === 0) svg += `<text class="act-xl" x="${(L + i * cw + cw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(xl(i))}</text>`;
  });
  svg += '</svg>';
  const all = Object.values(totals).reduce((s, x) => s + x.n, 0) || 0;
  const pressedGran = ACT.gran === 'auto' ? 'auto' : gran;   // effective granularity (an « h » choice forced to daily shows « Jour »)
  $('#tsTabs').innerHTML = `<div role="tablist" class="tablist" aria-label="${t('Métrique')}">` + Object.entries(ACT_METRICS).map(([k, m]) => `<button type="button" role="tab" class="act-tab" data-actm="${k}" aria-selected="${k === M}"><span class="act-tl">${t(m.l)} <span class="act-i" title="${esc(t(m.info))}" aria-label="${esc(t(m.info))}">i</span></span><b title="${fmt(tot[k].n)}">${tot[k].n >= 1e6 ? kfmt(tot[k].n) : fmt(tot[k].n)}</b></button>`).join('')
    + `</div><div class="act-gran seg" role="group" aria-label="${t('Granularité')}">${[['auto', 'Auto'], ['h', 'Heure'], ['d', 'Jour']].map(([v, l]) => `<button type="button" data-actg="${v}" aria-pressed="${pressedGran === v}">${t(l)}</button>`).join('')}</div>`;
  el.innerHTML = sums.some(Boolean) ? svg + `<div class="sr-only" role="status">${esc(t(ACT_METRICS[M].l))} : ${fmt(tot[M].n)}</div>` : `<div class="empty act-empty">${t('Aucune donnée')}</div>`;
  $('#tsLeg').innerHTML = cats.filter(c => totals[c]?.n).sort((a, b) => totals[b].n - totals[a].n).map(c => `<button class="act-leg" data-xf="alr|category=${esc(qv(c))}" title="${t('Cliquer pour filtrer')}"><span class="act-dot" style="background:${COL[c]}"></span><span class="act-ln">${esc(c)}</span><b>${kfmt(totals[c].n)}</b><span class="act-pc">${(totals[c].n / all * 100).toFixed(1)}%</span></button>`).join('') || '';
  ACT.data = { stacks, sums, cats, lbl, gran, step, b0 };
}
document.addEventListener('click', e => {
  const m = e.target.closest('[data-actm]'); if (m) { ACT.metric = m.dataset.actm; ls.set('actMetric', ACT.metric); renderActivity(); return; }
  const g = e.target.closest('[data-actg]'); if (g) { ACT.gran = g.dataset.actg; ls.set('actGran', ACT.gran); renderActivity(); }
});
$('#ts').addEventListener('pointermove', e => {
  const c = e.target.closest('.act-col'), d = ACT.data;
  $$('#ts .act-col.hl').forEach(x => x !== c && x.classList.remove('hl'));
  if (!c || !d) { hideTip(); return; }
  c.classList.add('hl'); const i = +c.dataset.i, s = d.stacks[i];
  const end = new Date(d.b0 + (i + 1) * d.step);
  showTip(`<small>${esc(d.lbl(i))}${d.gran === 'h' ? ' → ' + esc(end.toLocaleTimeString(DTL(), { hour: '2-digit', minute: '2-digit' })) : ''}</small><b>${fmt(d.sums[i])}</b> ${esc(t(ACT_METRICS[ACT.metric]?.l || 'Alertes').toLowerCase())}`
    + d.cats.map((k, j) => s[j] ? `<small class="tip-row"><span class="act-dot" style="background:${COL[k]}"></span>${esc(k)} <b>${fmt(s[j])}</b></small>` : '').join(''), e.clientX, e.clientY);
});
$('#ts').addEventListener('pointerleave', () => { $$('#ts .act-col.hl').forEach(x => x.classList.remove('hl')); hideTip(); });
let actRz; addEventListener('resize', () => { clearTimeout(actRz); actRz = setTimeout(() => { if (tab === 'dash') renderActivity(); }, 150); });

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
let D = { alerts: [], decisions: [] }, tab = 'dash', loading = null, loadKey = '', loadAt = 0, loadGen = 0, loadCtl = null;
const dirty = new Set();               // vues dépendant de D à re-rendre quand elles deviennent visibles
const DATA_VIEWS = ['dash', 'map', 'dec', 'alr'];
const RENDER = {};                      // tab -> fonction de rendu
const VIEW_HOOKS = {};                  // tab -> { onShow } pour les vues enregistrées par des modules
const DATA_LISTENERS = [];              // rappels appelés après chaque chargement de /api/data
const LOADERS = {};                     // tab -> { ttl, at, fetch, render }

function renderActive() {
  if (DATA_VIEWS.includes(tab) && dirty.has(tab)) { dirty.delete(tab); RENDER[tab](); }
}
/** Période en heures ; « Tout » (0) = depuis la plus ancienne alerte chargée. */
function rangeH() {
  const v = +$('#rg').value; if (v) return v;
  let min = Date.now(); for (const a of D.alerts || []) { const x = Date.parse(a.at); if (x < min) min = x; }
  return Math.max(1, Math.ceil((Date.now() - min) / 36e5));
}
const snapKey = () => 'D:' + $('#rg').value + ($('#ext').checked ? 'e' : '');
const SNAP_TTL = 30 * 60e3;             // 30 min: detailed alerts/decisions are not kept indefinitely in localStorage
/** Lit un instantané {t, D}; les anciens formats plats, les entrées corrompues ou expirées sont supprimés. */
function snapLoad(key) {
  try {
    const raw = localStorage.getItem(key); if (!raw) return null;
    const env = JSON.parse(raw);
    if (!env || typeof env !== 'object' || Array.isArray(env) || !('t' in env) || !('D' in env) || !Number.isFinite(env.t)) { localStorage.removeItem(key); return null; }
    const age = Date.now() - env.t;
    if (age > SNAP_TTL || age < -60000) { localStorage.removeItem(key); return null; }
    const d = env.D;
    if (!d || typeof d !== 'object' || !Array.isArray(d.alerts) || !Array.isArray(d.decisions)) { localStorage.removeItem(key); return null; }
    return d;
  } catch { try { localStorage.removeItem(key); } catch {} return null; }
}
function snapPrune() { try { for (const k of Object.keys(localStorage)) if (k.startsWith('D:')) snapLoad(k); } catch {} }
function snapSave(key, d) {
  try {
    const raw = JSON.stringify({ t: Date.now(), D: d });
    if (raw.length < 3e6) localStorage.setItem(key, raw); else localStorage.removeItem(key);
  } catch { try { localStorage.removeItem(key); } catch {} }
}
/** Affiche immédiatement la dernière vue connue (localStorage) en attendant la réponse du serveur. */
function paintSnapshot() {
  const s = snapLoad(snapKey()); if (!s) return false;
  D = s; DATA_VIEWS.forEach(v => dirty.add(v)); renderActive();
  $('#sbStatus').textContent = '…'; return true;
}
async function load(fresh) {
  const key = snapKey();
  // Reuse the in-flight request only if it still answers the same question (same period/options, no write since it was sent).
  if (loading && !fresh && loadKey === key && loadAt >= lastWrite) return loading;
  // Supersede any request in flight (period/options changed or forced refresh): abort it and ignore its answer.
  const gen = ++loadGen;
  try { loadCtl?.abort(); } catch {}
  const ctl = loadCtl = new AbortController();
  loadKey = key; loadAt = performance.now();
  const rf = $('#rf'); rf.classList.add('is-loading'); rf.setAttribute('aria-busy', 'true');
  let relaunch = false;
  const p = (async () => {
    try {
      const ext = $('#ext').checked ? '&ext=1' : '';
      const res = await api('GET', '/api/data?hours=' + $('#rg').value + ext + (fresh ? '&fresh=1' : ''), undefined, { signal: ctl.signal, timeout: 60000 });
      if (gen !== loadGen) return false;                         // superseded by a newer load()
      if (key !== snapKey()) { relaunch = true; return false; }   // controls changed while in flight: never apply stale data
      D = res;
      snapSave(key, D);
      const msgs = [];
      if (res.truncated) msgs.push(t('Affichage limité aux 50 000 premières décisions : les external blocklists en contiennent davantage.'));
      if (res.alertsOk === false || res.decisionsOk === false) msgs.push(t('Données LAPI partielles : alertes/décisions indisponibles'));
      setMsg(msgs.join(' · '));
      const hc = $('#extCount'), hn = D.hidden?.n || 0;
      hc.hidden = !hn || D.ext;
      hc.textContent = fmt(hn) + ' ' + t('masquées');
      hc.title = Object.entries(D.hidden?.origins || {}).map(([o, n]) => `${o} : ${fmt(n)}`).join(' · ');
      DATA_VIEWS.forEach(v => dirty.add(v));
      if (tab === 'map' && dirty.has('map')) { dirty.delete('map'); renderMap(); } else renderActive();
      navCounts();
      for (const f of DATA_LISTENERS) { try { f(D); } catch (x) { console.error(x); } }
      $('#sbStatus').textContent = clock();
      $('#sbStatus').title = D.ms ? `LAPI : ${(D.ms / 1000).toFixed(1)} s` + (D.stale ? ` · cache ${D.stale} s` : '') : '';
      return true;
    } catch (e) {
      if (gen !== loadGen || e?.aborted || e?.name === 'AbortError') return false;
      showErr(e, 'load'); $('#sbStatus').textContent = t('Erreur LAPI');
      if ($('#kpi .sk')) {
        DATA_VIEWS.forEach(v => dirty.add(v));
        if (DATA_VIEWS.includes(tab)) { if (tab === 'map') renderMap(); else renderActive(); }
      }
      return false;
    } finally {
      if (gen === loadGen) {
        rf.classList.remove('is-loading'); rf.removeAttribute('aria-busy');
        loading = null; loadCtl = null;
        if (relaunch) load();
      }
    }
  })();
  loading = p;
  return p;
}
function clearLoaderError(v) { const sec = $('#' + v); if (sec) sec.querySelectorAll('.ld-err').forEach(x => x.remove()); }
function renderLoaderError(v, L, e) {
  const sec = $('#' + v); if (!sec) return;
  clearLoaderError(v);
  const html = `<div class="alert-warn ld-err" role="alert"><span>${esc(e?.message || String(e))}</span> <button type="button" class="xs" data-ld-retry="${esc(v)}">${t('Réessayer')}</button></div>`;
  const target = L.errorTarget ? $(L.errorTarget) : null;
  if (target) target.innerHTML = html; else sec.insertAdjacentHTML('afterbegin', html);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-ld-retry]'); if (b) ensure(b.dataset.ldRetry, true); });
/** Chargeur de vue avec cache client : rendu immédiat du cache puis rafraîchissement non bloquant. */
function ensure(v, force) {
  const L = LOADERS[v]; if (!L) return;
  if (L.data !== undefined) L.render(); else L.skeleton?.();
  if (!force && L.at && L.err == null && Date.now() - L.at < L.ttl) return;
  if (L.p && !force) return L.p;
  // force=true supersedes the request in flight instead of waiting for it.
  try { L.ctl?.abort(); } catch {}
  const gen = L.gen = (L.gen || 0) + 1;
  const ctl = L.ctl = new AbortController();
  clearLoaderError(v);
  const p = Promise.resolve().then(() => L.fetch(ctl.signal)).then(d => {
    if (gen !== L.gen) return;
    L.data = d; L.at = Date.now(); L.err = null;
    clearLoaderError(v);
    if ($('#msg').dataset.src === 'loader:' + v) setMsg('');
    if (tab === v) L.render();
  }).catch(e => {
    if (gen !== L.gen || e?.aborted || e?.name === 'AbortError') return;
    L.err = e; L.at = 0;
    if (tab === v) { showErr(e, 'loader:' + v); renderLoaderError(v, L, e); }
  }).finally(() => {
    if (gen === L.gen) { L.p = null; L.ctl = null; }
  });
  L.p = p;
  return p;
}
/* Topbar controls appear only where they act: period (Alerts and Sites have their own selector) and external blocklists. */
const TOP_RG = new Set(['dash', 'map', 'scn', 'mt']), TOP_EXT = new Set(['dash', 'map', 'alr', 'sites', 'dec', 'scn']);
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
  $('.ext-toggle').classList.toggle('hide', !TOP_EXT.has(v)); $('#rg').classList.toggle('hide', !TOP_RG.has(v));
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
const hset = (id, s, v, title = '') => {
  const el = $(id); el.dataset.s = s; const hv = el.querySelector('.hv');
  hv.textContent = v; hv.title = title;
  const label = el.querySelector('.hl')?.textContent || '';
  hv.setAttribute('aria-label', label + ' : ' + v + (title ? ' — ' + title : ''));   // not only a title tooltip
};
async function loadHealth() {
  try {
    const h = await api('GET', '/api/health');
    document.body.classList.toggle('ro', !!h.ro);
    if (h.version) { const v = $('#appVer'); if (v) v.textContent = 'v' + h.version; }
    hset('#hLapi', h.lapi.ok === false ? 'err' : h.lapi.ok ? 'ok' : '', h.lapi.ok === false ? t('erreur') : h.lapi.fetchMs ? (h.lapi.fetchMs / 1000).toFixed(1) + ' s' : h.lapi.at ? ago(h.lapi.at) : '…', tr(h.lapi.err) || (h.lapi.fetchMs ? T('Durée du dernier chargement complet depuis le LAPI', 'Last full LAPI load time') : ''));
    $('#crumbDot').dataset.s = h.lapi.ok === false ? 'err' : h.lapi.ok ? 'ok' : '';
    hset('#hDocker', h.docker.ok ? 'ok' : 'err', h.docker.ok ? 'OK' : h.docker.socket ? t('erreur') : t('absent'), tr(h.docker.err) || '');
    hset('#hStats', h.stats.ok === false ? 'err' : h.stats.last ? 'ok' : '', h.stats.ok === false ? t('échec') : h.stats.last ? ago(h.stats.last) : t('jamais'), h.stats.ok === false ? `${tr(h.stats.err || '')}${h.stats.last ? ` · ${t('dernier succès')} : ${ago(h.stats.last)}` : ''}` : '');
    hset('#hDdns', h.ddns.errors ? 'warn' : h.ddns.last ? 'ok' : '', h.ddns.running ? '…' : h.ddns.errors ? h.ddns.errors + ' ' + t('erreur(s)') : h.ddns.last ? ago(h.ddns.last) : t('jamais'));
    hset('#hBl', h.blocklists.running ? 'warn' : h.blocklists.errors ? 'warn' : h.blocklists.last ? 'ok' : '', h.blocklists.running ? t('import…') : h.blocklists.last ? ago(h.blocklists.last) : t('jamais'));
  } catch (e) { hset('#hLapi', 'err', t('erreur'), e.message); }
  healthSum();
}
/** One-line health summary: worst component and how many others need attention, or "Operational". */
function healthSum() {
  const rows = $$('#hList .hrow'), bad = [...rows.filter(r => r.dataset.s === 'err'), ...rows.filter(r => r.dataset.s === 'warn')];
  const s = bad[0]?.dataset.s || ($('#hLapi').dataset.s === 'ok' ? 'ok' : ''), txt = r => r.querySelector('.hl').textContent + ' : ' + r.querySelector('.hv').textContent;
  $('#health').dataset.s = s;
  $('#hSum').title = bad.map(txt).join('\n') || t('Détail par composant');
  $('#hSum').setAttribute('aria-label', t('Détail par composant') + (bad.length ? ' : ' + bad.map(txt).join(' · ') : ''));
  const v = bad.length ? txt(bad[0]) + (bad.length > 1 ? ` (+${bad.length - 1})` : '') : t(s === 'ok' ? 'Opérationnel' : 'Connexion…');
  if ($('#hState').textContent !== v) $('#hState').textContent = v;      // live region: announce changes only
}
function healthOpen(o) { $('#hList').classList.toggle('hide', !o); $('#hSum').setAttribute('aria-expanded', String(o)); }
healthOpen(ls.get('hOpen', '0') === '1');
$('#hSum').onclick = () => { const o = $('#hSum').getAttribute('aria-expanded') !== 'true'; ls.set('hOpen', o ? '1' : '0'); healthOpen(o); };

/* =====================================================================
   UTILISATEUR CONNECTÉ / DÉCONNEXION
   ===================================================================== */
async function loadMe() {
  try {
    const me = await api('GET', '/api/me');
    document.body.classList.toggle('ro', me.role === 'ro');   // read-only immediately, without waiting for /api/health
    if (!me.auth || me.via !== 'session') return;             // pas de compte (auth désactivée) ou accès script
    $('#whoUser').textContent = me.user; $('#whoUserTop').textContent = me.user; $('#userAv').textContent = String(me.user || '?').slice(0, 1);
    $('#whoRole').textContent = t(me.role === 'ro' ? 'Lecture seule' : 'Administrateur');
    $('#userBox').classList.remove('hide');
  } catch {}
}
$('#logout').onclick = async () => {
  // Ne fermer la session locale (données, redirection) que si le serveur a bien révoqué le cookie.
  try { await api('POST', '/api/logout'); }
  catch (e) { fail(e); return; }
  clearSnapshots();
  location.replace('/login');
};

/* =====================================================================
   FILTRES : parseur, puces actives, insertion de champs
   ===================================================================== */
const isFld = f => { f = f.toLowerCase(); return f === 'at' || Object.hasOwn(FLD, f); };
function parseQ(q) {
  const O = [[]];
  for (const m of q.matchAll(/(?:(\w+)(>=|<=|<>|:|=|>|<)("(?:\\"|[^"])*"|\S+)|"((?:\\"|[^"])*)"|(\S+))/g)) {
    if (m[5] === 'OR') { O.push([]); continue; }
    if (m[5] === 'AND') continue;
    if (/^\w+(>=|<=|<>|:|=|>|<)$/.test(m[0]) && isFld(m[0].match(/^\w+/)[0])) continue;      // "ip:" still being typed
    if (m[1] && !isFld(m[1])) { O[O.length - 1].push({ f: null, o: ':', v: m[0].replace(/"/g, '').toLowerCase() }); continue; }   // IPv6, URL...: plain text
    O[O.length - 1].push(m[1] ? { f: m[1].toLowerCase(), o: m[2], v: m[3].replace(/^"|"$/g, '').replace(/\\"/g, '"').toLowerCase() } : { f: null, o: ':', v: (m[4]?.replace(/\\"/g, '"') ?? m[5]).toLowerCase() });
  }
  return O.filter((g, i) => g.length || i === 0);
}
const qv = v => (/[\s"]/.test(v) || !v ? `"${String(v).replace(/"/g, '\\"')}"` : v);
const serQ = O => O.filter(g => g.length).map(g => g.map(c => (c.f ? c.f + c.o : '') + qv(c.v)).join(' AND ')).join(' OR ');
const FLD = {
  ip: a => a.ip, source: a => a.ip, value: a => a.ip, scenario: a => a.scenario, reason: a => a.scenario, country: a => a.cn, as: a => a.as, machine: a => a.m,
  origin: a => a.org, type: a => a.type, decision: a => (a.dec ? (bannedBy(a) ? 'active' : 'expired') : ''), simulated: a => (a.sim ? 'true' : 'false'), category: a => cat(a.scenario),
  target: a => a.tg, domain: a => a.tg, uri: a => a.uri, path: a => a.uri, ua: a => a.ua, useragent: a => a.ua, verb: a => a.vb, method: a => a.vb, status: a => a.st,
  service: a => a.svc, logtype: a => a.lt, user: a => a.usr, kind: a => a.kd, id: a => a.id, events: a => a.n, range: a => a.rg, date: a => a.at,
};
/** Champs multi-valeurs : une alerte correspond si l'une de ses valeurs correspond. */
const FLD_MULTI = { target: a => a.tgs, domain: a => a.tgs, uri: a => a.uris, path: a => a.uris };
/** Comparaison de date : date>=2026-03-24, date<2026-03-25T12:00 (heure locale si pas de fuseau). */
const cmpOp = (x, o, y) => (o === '>' ? x > y : o === '<' ? x < y : o === '>=' ? x >= y : o === '<=' ? x <= y : x === y);
const tst = (a, c) => {
  if (/[<>]/.test(c.o) && c.o !== '<>') {
    if (c.f === 'date' || c.f === 'at') { const x = Date.parse(a.at), day = /^\d{4}-\d\d-\d\d$/.test(c.v), y = Date.parse(day ? c.v + (c.o === '>' || c.o === '<=' ? 'T23:59:59.999' : 'T00:00') : c.v.toUpperCase()); return Number.isFinite(x) && Number.isFinite(y) && cmpOp(x, c.o, y); }
    const x = parseFloat(FLD[c.f]?.(a)), y = parseFloat(c.v); return Number.isFinite(x) && Number.isFinite(y) && cmpOp(x, c.o, y);
  }
  if (c.f && FLD_MULTI[c.f] && FLD_MULTI[c.f](a)?.length && c.o !== '<>') return FLD_MULTI[c.f](a).some(v => tst({ ...a, [c.f === 'uri' || c.f === 'path' ? 'uri' : 'tg']: v, tgs: null, uris: null }, c));
  if (c.f && FLD_MULTI[c.f] && FLD_MULTI[c.f](a)?.length && c.o === '<>') return FLD_MULTI[c.f](a).every(v => tst({ ...a, [c.f === 'uri' || c.f === 'path' ? 'uri' : 'tg']: v, tgs: null, uris: null }, c));
  if (c.f === 'date' || c.f === 'at') { const d = new Date(a.at); if (isNaN(d)) return false; const iso = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16).replace('T', ' '); const v = c.v.replace('t', ' '); return c.o === '=' ? iso.startsWith(v) : c.o === '<>' ? !iso.startsWith(v) : iso.includes(v); }
  const raw = c.f ? (FLD[c.f]?.(a) ?? '') : [a.ip, a.scenario, a.cn, cname(a.cn), a.as, a.m, a.msg, a.tg, a.uri].join(' ');
  const s = String(raw).toLowerCase();
  if (c.f === 'country') { const n = cname(a.cn).toLowerCase(), eq = s === c.v || n === c.v; return c.o === '<>' ? !eq : eq || (c.o === ':' && (c.v.length > 2 ? n : s).includes(c.v)); }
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
    if (/[^:=]$/.test(ins.dataset.ins)) { renderActiveChips(id); FILTER_RENDER[id](); }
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
const XF_HOOKS = {};
function crossFilter(target, q) {
  if (XF_HOOKS[target]) { if (mdOpen()) closeModal(undefined, true); XF_HOOKS[target](q); return; }
  const id = target === 'dec' ? 'df' : 'aq';
  if (mdOpen()) closeModal(undefined, true);
  $('#' + id).value = q; renderActiveChips(id);
  pg(target).page = 0; dirty.add(target);
  go(target, { focus: '#' + id });
}
document.addEventListener('click', e => { const x = e.target.closest('[data-xf]'); if (!x) return; const i = x.dataset.xf.indexOf('|'); crossFilter(x.dataset.xf.slice(0, i), x.dataset.xf.slice(i + 1)); });

/* =====================================================================
   DASHBOARD
   ===================================================================== */
const topN = (a, f, n = 8) => { const m = {}; a.forEach(x => { const k = f(x); if (k) m[k] = (m[k] || 0) + 1; }); const all = Object.entries(m).sort((a, b) => b[1] - a[1]), r = all.slice(0, n); r.total = all.reduce((s, e) => s + e[1], 0); return r; };
/* ---------- Adresses IP / CIDR côté client (couverture des décisions, IP privées) ---------- */
function ipv4Num(s) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s ?? '').trim());
  if (!m) return null;
  let n = 0n;
  for (let i = 1; i <= 4; i++) { const v = +m[i]; if (v > 255) return null; n = (n << 8n) | BigInt(v); }
  return n;
}
function ipv6Num(s) {
  s = String(s ?? '').split('%')[0];
  if (!s.includes(':')) return null;
  let head = s;
  if (s.includes('.')) {
    const i = s.lastIndexOf(':');
    if (i < 0) return null;
    const n4 = ipv4Num(s.slice(i + 1)); if (n4 === null) return null;
    head = s.slice(0, i + 1) + (n4 >> 16n).toString(16) + ':' + (n4 & 0xffffn).toString(16);
  }
  const parts = head.split('::');
  if (parts.length > 2) return null;
  const left = parts[0] ? parts[0].split(':') : [];
  const right = parts.length === 2 && parts[1] ? parts[1].split(':') : [];
  const total = left.length + right.length;
  if (parts.length === 2 ? total > 7 : total !== 8) return null;
  const groups = [...left, ...Array(parts.length === 2 ? 8 - total : 0).fill('0'), ...right];
  let n = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(g)) return null;
    n = (n << 16n) | BigInt(parseInt(g, 16));
  }
  return n;
}
function parseAddr(s) {
  s = String(s ?? '').trim();
  if (s.startsWith('[') && s.endsWith(']')) s = s.slice(1, -1);
  const v4 = ipv4Num(s);
  if (v4 !== null) return { ver: 4, n: v4, bits: 32 };
  const v6 = ipv6Num(s);
  if (v6 !== null) return { ver: 6, n: v6, bits: 128 };
  return null;
}
/** 'ip[/mask]' -> {ver, bits, mask, start, end} (bornes numériques BigInt). */
function parseCidr(v) {
  const p = String(v ?? '').trim().split('/');
  if (p.length > 2) return null;
  const a = parseAddr(p[0]); if (!a) return null;
  const mask = p.length === 2 ? Number(p[1]) : a.bits;
  if (!Number.isInteger(mask) || mask < 0 || mask > a.bits) return null;
  const host = BigInt(a.bits - mask);
  const low = host === 0n ? 0n : (1n << host) - 1n;
  const start = (a.n >> host) << host;
  return { ver: a.ver, bits: a.bits, mask, start, end: start | low };
}
function privateV4(n) {
  const b0 = Number((n >> 24n) & 0xffn), b1 = Number((n >> 16n) & 0xffn);
  return b0 === 0 || b0 === 10 || b0 === 127 || (b0 === 100 && b1 >= 64 && b1 <= 127) || (b0 === 169 && b1 === 254)
    || (b0 === 172 && b1 >= 16 && b1 <= 31) || (b0 === 192 && b1 === 168) || b0 >= 224;
}
/** Adresse privée / réservée, IPv4 et IPv6 (formes étendues et IPv4 mappées comprises). */
function isPrivateIp(ip) {
  const s = String(ip ?? '').trim().replace(/^\[|\]$/g, '').split('/')[0];
  const a = parseAddr(s); if (!a) return false;
  if (a.ver === 4) return privateV4(a.n);
  if (a.n === 0n || a.n === 1n) return true;                              // :: et ::1
  if ((a.n >> 32n) === 0xffffn) return privateV4(a.n & 0xffffffffn);     // ::ffff:a.b.c.d
  if ((a.n >> 32n) === 0n) return privateV4(a.n & 0xffffffffn);          // ::a.b.c.d
  const hi = a.n >> 112n;
  if ((hi & 0xfe00n) === 0xfc00n) return true;                            // fc00::/7
  if ((hi & 0xffc0n) === 0xfe80n) return true;                            // fe80::/10
  if ((hi & 0xff00n) === 0xff00n) return true;                            // ff00::/8
  if ((a.n >> 96n) === 0x20010db8n) return true;                          // 2001:db8::/32
  return false;
}
/** Index des décisions actives (mémorisé par jeu de données) : correspondance exacte + couverture CIDR. */
const BANNED = new WeakMap();
function bannedIndex() {
  const key = Array.isArray(D?.decisions) ? D.decisions : (D.decisions = []);
  let b = BANNED.get(key);
  if (b) return b;
  const exact = new Set(), hosts = new Set(), ranges = [];
  for (const d of D.decisions || []) {
    const raw = String(d?.value ?? '').trim(); if (!raw) continue;
    exact.add(raw.toLowerCase());
    if (raw.includes('/')) { const r = parseCidr(raw); if (r) ranges.push({ ...r, value: raw }); }
    else { const a = parseAddr(raw); if (a) hosts.add(a.ver + ':' + a.n.toString()); }
  }
  BANNED.set(key, b = { exact, hosts, ranges, cache: new Map() });
  return b;
}
/** Valeur de la décision active qui couvre une IP/plage (ou un objet {ip, rg}), sinon ''. */
function bannedValue(target) {
  if (target == null) return '';
  if (typeof target === 'object') return bannedValue(target.ip) || (target.rg ? bannedValue(target.rg) : '');
  const raw = String(target).trim(); if (!raw) return '';
  const idx = bannedIndex();
  if (idx.cache.has(raw)) return idx.cache.get(raw);
  let out = '';
  if (idx.exact.has(raw.toLowerCase())) out = raw;
  else {
    const rule = parseCidr(raw);
    if (rule && !raw.includes('/')) { const a = parseAddr(raw); if (a && idx.hosts.has(a.ver + ':' + a.n.toString())) out = raw; }
    if (!out && rule) for (const r of idx.ranges) { if (r.ver === rule.ver && rule.start >= r.start && rule.end <= r.end) { out = r.value; break; } }
  }
  if (idx.cache.size < 5000) idx.cache.set(raw, out);
  return out;
}
/** Active decision value covering an alert: its IP, or its range when the whole range is banned ('' if none). */
const bannedBy = a => bannedValue(a);
/** Le cache D.decisions contient-il toutes les décisions ? (sinon une décision absente n'est pas forcément expirée) */
const decCacheComplete = () => !(D?.truncated || (!D?.ext && (D?.hidden?.n || 0) > 0));
/** Classement : barres de proportion, filtrage croisé au clic (xf), bouton de ban rapide (ban). */
function list(title, r, { ban = false, fmt: f = k => esc(k), xf = null } = {}) {
  const mx = r[0] ? r[0][1] : 1, tot = r.total || r.reduce((s, [, v]) => s + v, 0) || 1;
  return `<div class="c"><h3>${t(title)}</h3><div class="rows">${r.map(([k, v], i) => {
    const lbl = f(k), x = xf ? xf(k) : null;
    return `<div class="row"><span class="row-k"><b class="rank">${i + 1}</b>${x ? `<button class="row-link" data-xf="${esc(x)}" title="${esc(k)}&#10;${t('Cliquer pour filtrer')}">${lbl}</button>` : `<span class="row-label">${lbl}</span>`}</span>
      <span class="row-v">${fmt(v)} <small>${(v / tot * 100).toFixed(0)}%</small>${ban ? (bannedValue(k) ? `<button class="dec-pill on" data-xf="dec|ip=${esc(qv(k))}" title="${t('Voir les décisions actives')}">${ICO.shield}<span>${t('Banni')}</span></button>` : `<button class="red xs w" data-qban="${esc(k)}" aria-label="${t('Bannir')} ${esc(k)}">ban</button>`) : ''}</span><i style="width:${v / mx * 100}%"></i></div>`;
  }).join('') || `<div class="empty">${t('Aucune donnée')}</div>`}</div></div>`;
}
RENDER.dash = function renderDash() {
  const A = D.alerts, h = +$('#rg').value;
  // Alerts, unique IPs and events are shown (and charted) by the activity tabs.
  const kpis = [[T('Pays', 'Countries'), new Set(A.map(a => a.cn).filter(Boolean)).size, 'map', 'blue', 'map'],
    ['Scénarios', new Set(A.map(a => a.scenario)).size, 'layers', 'purple'], ['IPs bannies', D.bans?.total ?? D.decisions.length, 'gavel', 'red', 'dec', D.bans ? `${fmt(D.bans.local)} ${t('locales')} · ${fmt(D.bans.ext)} ${t('blocklists')} · ${fmt(D.bans.capi)} CAPI` : ''],
    ['Couverture', A.length ? Math.round(A.filter(a => a.dec > 0).length / A.length * 100) + ' %' : '0 %', 'shield', 'green']];
  $('#kpi').innerHTML = kpis.map(([l, v, ic, cl, to, sub]) => `<div class="c kpi${to ? ' link' : ''}"${to ? ` data-t="${to}" role="button" tabindex="0"` : ''}${sub ? ` title="${esc(sub)}"` : ''}><div class="kpi-icon ${cl}">${ICO[ic]}</div><div><div class="kpi-label">${t(l)}</div><div class="kpi-value">${typeof v === 'number' ? fmt(v) : v}</div>${sub ? `<div class="kpi-sub">${esc(sub)}</div>` : ''}</div></div>`).join('');
  renderActivity();
  const ipCn = new Map(A.map(a => [a.ip, a.cn]));
  const D_ = D.decisions;
  $('#tops').innerHTML =
    list('Top scénarios', topN(A, a => a.scenario), { xf: k => 'alr|scenario=' + qv(k) }) +
    list('Top cibles', topN(A, a => a.tg), { xf: k => 'alr|target=' + qv(k) }) +
    list('Top catégories', topN(A, a => cat(a.scenario)), { fmt: k => `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${COL[k]}"></span> ${esc(k)}`, xf: k => 'alr|category=' + qv(k) }) +
    list('Top pays', topN(A, a => a.cn), { fmt: cc, xf: k => 'alr|country=' + qv(k) }) +
    list('Top AS / hébergeurs', topN(A, a => a.as), { xf: k => 'alr|as=' + qv(k) }) +
    list('Top pays bannis', topN(D_, d => d.cn), { fmt: cc, xf: k => 'dec|country=' + qv(k) }) +
    list('Top IPs', topN(A, a => a.ip, 10), { ban: true, fmt: k => `${flagImg(ipCn.get(k))} <span class="ip">${esc(k)}</span>`, xf: k => 'alr|ip=' + qv(k) }) +
    list('Bans actifs par type/origine', topN(D_, d => d.type + ' · ' + d.origin), { xf: k => { const [ty, or] = k.split(' · '); return `dec|type=${qv(ty)} AND origin=${qv(or)}`; } });
};
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.kpi.link')) { e.preventDefault(); go(e.target.dataset.t); } });

/* =====================================================================
   ACTIONS RAPIDES : ban, débannissement, allowlist, détail IP / alerte
   ===================================================================== */
const DURS = ['1h', '24h', '7d', '30d'], TYPES = ['ban', 'captcha', 'throttle'];
/** Décision provisoire (optimiste) ou identifiant non numérique : pas encore débannissable. */
const isPendingDec = d => d?.pending === true || !/^\d+$/.test(String(d?.id ?? ''));
const pendingBadge = () => `<span class="badge sim">${t('en cours')}</span>`;
const decCoversValue = (decVal, val) => {
  const r = parseCidr(decVal), t = parseCidr(val);
  return !!(r && t && r.ver === t.ver && t.start >= r.start && t.end <= r.end);
};
function banDlg(ip = '', { reason = '' } = {}) {
  let dur = '24h', type = 'ban';
  const seg = (name, vals, cur) => `<div class="seg" role="group" data-seg="${name}">${vals.map(v => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${v}</button>`).join('')}</div>`;
  openModal(`<h3 id="mdTitle">${t('Ban rapide')}</h3><form id="qbForm" class="form-grid">
    <div class="field"><label for="qbIp">${t('IP ou plage')}</label><input id="qbIp" value="${esc(ip)}" class="mono" spellcheck="false" ${ip ? '' : 'autofocus'} required></div>
    <div class="field"><label>${t('Durée')}</label><div class="toolbar">${seg('dur', DURS, dur)}<input id="qbDur" class="w-sm" placeholder="12h" aria-label="${t('Durée personnalisée')}"></div></div>
    <div class="field"><label>${t('Type')}</label>${seg('type', TYPES, type)}</div>
    <div class="field"><label for="qbR">${t('Raison')}</label><input id="qbR" value="${esc(reason || t('ban manuel (web-ui)'))}" maxlength="120"></div>
    <div class="md-actions"><button type="button" data-md="no">${t('Annuler')}</button><button type="submit" class="red" ${ip ? 'autofocus' : ''}>${t('Bannir')}</button></div></form>`, { size: 'sm', reopen: () => banDlg(ip, { reason }) });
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
  if (!/^\d+$/.test(String(id ?? ''))) return false;            // décision provisoire : pas encore débannissable
  if (!await confirmDlg({ title: t('Débannir cette décision ?'), target: [[t('Valeur'), value], [t('Identifiant'), '#' + id]], ok: t('Débannir'), danger: true })) return false;
  try { await api('DELETE', '/api/decision/' + encodeURIComponent(id)); toast(t('IP débannie') + ' : ' + (value || '#' + id)); load(); return true; } catch (e) { fail(e); return false; }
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
    <div class="md-actions"><button type="button" data-md="no">${t('Annuler')}</button><button type="submit" class="on" autofocus>${t('Ajouter')}</button></div></form>`, { size: 'sm', reopen: () => alQuickDlg(ip) });
  $('#aqForm2').onsubmit = async e => {
    e.preventDefault();
    try { await api('POST', '/api/allowlists/add', { list: $('#aqL').value, value: $('#aqV').value.trim(), description: $('#aqDs').value, expiration: $('#aqE').value.trim() }); closeModal(true); toast(t('Action effectuée')); LOADERS.al.at = 0; ensure('al', true); load(); }
    catch (x) { fail(x); }
  };
}
const infoCell = (l, v) => `<div><div class="il">${t(l)}</div><div class="iv">${v}</div></div>`;
function decisionsBlock(info) {
  const err = info?.err || (info?.decisionsOk === false ? t('Décisions indisponibles') : '');
  const head = `<div class="md-section"><h4>${t('Décisions actives sur cette IP')}</h4>`;
  if (err) return head + `<div class="alert-warn">${esc(err)}</div></div>`;
  if (!info?.decisions?.length) return head + `<div class="empty" style="padding:10px">${t('Aucune décision active')}</div></div>`;
  return head + `<div class="tw"><table><tr><th>${t('Valeur')}</th><th>${t('Type')}</th><th>${t('Origine')}</th><th>${t('Scénario')}</th><th>${t('Date du ban')}</th><th>${t('Durée restante')}</th><th></th></tr>${info.decisions.map(d => `<tr><td class="ip">${esc(d.value)}</td><td>${dtag(d)}</td><td>${esc(d.origin)}${d.ext ? ' <span class="badge sim">ext</span>' : ''}</td><td>${esc(d.scenario)}</td><td>${fd(d.at)}</td><td title="${esc(d.duration)}">${fmtDur(d.duration)}</td><td class="n">${isPendingDec(d) ? pendingBadge() : `<button class="xs w" data-undec="${esc(d.id)}|${esc(d.value)}">${t('Débannir')}</button>`}</td></tr>`).join('')}</table></div></div>`;
}
const ipActions = ip => `<button data-copy="${esc(ip)}">${ICO.copy} ${t('Copier l\'IP')}</button><button class="w" data-alq="${esc(ip)}">${t('Ajouter à l\'allowlist')}</button><button class="red w" data-qban="${esc(ip)}">${t('Bannir')}</button>`;

async function ipDlg(ip) {
  openModal(`<h3 id="mdTitle" class="ip">${esc(ip)}</h3><div class="empty">${t('Chargement…')}</div>`, { reopen: () => ipDlg(ip) });
  const seq = mdSeq; mdBack = () => ipDlg(ip);
  let info;
  try { info = await api('GET', '/api/ipinfo?ip=' + encodeURIComponent(ip)); } catch (e) { info = { decisions: [], alerts: [], err: e.message, decisionsOk: false }; }
  if (seq !== mdSeq) return;                                   // closed or replaced by another dialog meanwhile
  if (info && !Array.isArray(info.decisions)) info.decisionsOk = false;
  $('#mdb').innerHTML = `<h3 id="mdTitle" class="ip">${esc(ip)} <button class="xs copy-btn" data-copy="${esc(ip)}" aria-label="${t('Copier l\'IP')}">${ICO.copy}</button></h3>
    <div class="info-grid">${infoCell('Pays', cc(info.cn))}${infoCell('AS', esc(info.as || '-') + (info.asn ? ` <span class="tx-muted">AS${esc(info.asn)}</span>` : ''))}${infoCell('Plage', `<span class="ip">${esc(info.range || '-')}</span>`)}</div>
    ${info.geo === 'ipwho.is' ? `<p class="help" style="margin-top:-6px">${t('Pays et AS fournis par ipwho.is (IP inconnue des alertes CrowdSec).')}</p>` : ''}
    ${info.err ? `<div class="alert-warn">${esc(info.err)}</div>` : ''}<div class="md-section cti-box" id="ctiBox" data-ip="${esc(ip)}"></div>${decisionsBlock(info)}
    <div class="md-section"><h4>${t('Alertes récentes de cette IP')}</h4>${info.err && !(info.alerts?.length) ? `<div class="alert-warn">${esc(t('Alertes indisponibles'))}</div>` : info.alerts?.length ? `<div class="tw"><table><tr><th>#</th><th>${t('Date')}</th><th>${t('Scénario')}</th><th>${t('Machine')}</th></tr>${info.alerts.map(a => `<tr data-ad="${esc(a.id)}" tabindex="0"><td class="tx-muted">${esc(a.id)}</td><td>${fd(a.at)}</td><td>${esc(a.scenario)}</td><td>${esc(a.m)}</td></tr>`).join('')}</table></div>` : `<div class="empty" style="padding:10px">${t('Aucune alerte')}</div>`}</div>
    <div class="md-actions"><button data-md="no">${t('Fermer')}</button>${ipActions(ip)}</div>`;
  paintCti(ip);
}

/* =====================================================================
   RÉPUTATION CROWDSEC CTI (recherche à la demande, résultat mis en cache côté serveur)
   ===================================================================== */
let CTI_ST = null, ctiStAt = 0;
async function ctiStatus(force) { if (force || !CTI_ST || Date.now() - ctiStAt > 60000) { try { CTI_ST = await api('GET', '/api/cti/status'); ctiStAt = Date.now(); } catch { CTI_ST = null; } } return CTI_ST; }
const REP = { malicious: ['Malveillante', 'rep-bad'], suspicious: ['Suspecte', 'rep-sus'], known: ['Connue', 'rep-known'], safe: ['Sûre', 'rep-ok'], benign: ['Bénigne', 'rep-ok'], unknown: ['Inconnue', 'rep-unk'] };
const repBadge = r => { const [l, c] = REP[r] || REP.unknown; return `<span class="rep ${c}">${t(l)}</span>`; };
const bar5 = (l, v) => `<div class="cti-sc"><span>${t(l)}</span><span class="cti-bar"><i style="width:${Math.min(100, (v || 0) / 5 * 100)}%"></i></span><b>${v ?? 0}/5</b></div>`;
function ctiHtml(r, st) {
  const d = r.data, ip = r.ip, link = extA('https://app.crowdsec.net/cti/' + encodeURIComponent(ip), t('Voir sur app.crowdsec.net'));
  const head = `<h4>${t('Réputation CrowdSec CTI')} ${link} <span class="tx-muted cti-when">${t('consultée')} ${ago(r.t)}</span><button class="xs w ml-auto" data-cti-look="${esc(ip)}" data-refresh="1" title="${t('Consomme 1 jeton')}">${ICO.refresh || '↻'} ${t('Actualiser')}</button></h4>`;
  if (d?.known === false) return head + `<div class="cti-grid"><div>${repBadge('unknown')} <span class="tx-muted">${t('IP absente de la base CTI : aucun signalement de la communauté CrowdSec.')}</span></div></div>`;
  const chips = (a, cls = '') => a.map(x => `<span class="chip-s ${cls}" title="${esc(x.description || '')}">${esc(x.label)}</span>`).join(' ');
  const s = d.scores?.overall || {};
  return head + `<div class="cti-grid">
    <div class="cti-main">${repBadge(d.reputation)}${d.confidence ? ` <span class="tx-muted">${t('confiance')} : ${esc(t(d.confidence))}</span>` : ''}
      <div class="cti-noise"><span>${t('Bruit de fond')}</span><span class="cti-bar"><i style="width:${(d.background_noise_score || 0) * 10}%"></i></span><b>${d.background_noise_score || 0}/10</b></div>
      ${d.false_positives.length ? `<div class="alert-info">${t('Faux positif connu')} : ${chips(d.false_positives)}</div>` : ''}
      <div class="cti-meta">${d.first_seen ? `<span>${t('Vue la première fois')} : <b>${esc(new Date(d.first_seen).toLocaleDateString(DTL()))}</b></span>` : ''}${d.last_seen ? `<span>${t('Dernière activité')} : <b>${ago(Date.parse(d.last_seen))}</b></span>` : ''}${d.reverse_dns ? `<span>rDNS : <code>${esc(d.reverse_dns)}</code></span>` : ''}${d.ip_range ? `<span>${t('Plage')} <code>${esc(d.ip_range)}</code> · ${t('score')} ${esc(d.ip_range_score)}/5</span>` : ''}</div></div>
    <div class="cti-scores">${bar5('Agressivité', s.aggressiveness)}${bar5('Menace', s.threat)}${bar5('Confiance', s.trust)}${bar5('Anomalie', s.anomaly)}</div>
    ${d.behaviors.length ? `<div class="cti-row"><span class="il">${t('Comportements')}</span><div>${chips(d.behaviors, 'beh')}</div></div>` : ''}
    ${d.attack_details.length ? `<div class="cti-row"><span class="il">${t('Attaques connues')}</span><div>${chips(d.attack_details)}</div></div>` : ''}
    ${d.classifications.length ? `<div class="cti-row"><span class="il">${t('Classifications')}</span><div>${chips(d.classifications)}</div></div>` : ''}
    ${d.cves.length ? `<div class="cti-row"><span class="il">CVE</span><div>${d.cves.map(c => `<span class="chip-s">${esc(c)}</span>`).join(' ')}</div></div>` : ''}
    ${d.target_countries.length ? `<div class="cti-row"><span class="il">${t('Pays ciblés')}</span><div>${d.target_countries.map(([c, p]) => `<span class="chip-s">${flagImg(c)} ${esc(c)} ${esc(p)} %</span>`).join(' ')}</div></div>` : ''}
  </div>${st ? `<p class="help cti-q">${t('Quota du mois')} : ${fmt(st.used)} / ${fmt(st.limit)}</p>` : ''}`;
}
async function paintCti(ip) {
  const box = $('#ctiBox'); if (!box || box.dataset.ip !== ip) return;
  let r = null; try { r = await api('GET', '/api/cti?ip=' + encodeURIComponent(ip)); } catch {}
  const st = await ctiStatus();
  if (!$('#ctiBox') || $('#ctiBox').dataset.ip !== ip) return;
  if (r?.data) { box.innerHTML = ctiHtml(r, st); return; }
  const priv = isPrivateIp(ip);
  box.innerHTML = `<h4>${t('Réputation CrowdSec CTI')}</h4>` + (priv ? `<p class="help">${t('Adresse privée : pas de réputation publique.')}</p>`
    : !st?.configured ? `<p class="help">${t('Ajoute une clé CTI gratuite dans Paramètres pour voir la réputation de cette IP.')} <button class="xs" data-go="st">${t('Paramètres')}</button></p>`
    : `<div class="cti-ask"><button class="w" data-cti-look="${esc(ip)}">${ICO.shield} ${t('Consulter la réputation')}</button><span class="tx-muted">${t('1 jeton')} · ${t('quota du mois')} ${fmt(st.used)} / ${fmt(st.limit)}</span></div><p class="help ro-only">${t('Recherche réservée aux administrateurs (consomme le quota).')}</p>`);
}
document.addEventListener('click', async e => {
  const g = e.target.closest('[data-go]'); if (g && g.closest('#mdb')) { closeModal(undefined, true); go(g.dataset.go); return; }
  const b = e.target.closest('[data-cti-look]'); if (!b) return;
  const ip = b.dataset.ctiLook; b.disabled = true;
  try { const r = await api('POST', '/api/cti/lookup', { ip, refresh: b.dataset.refresh === '1' }); CTI_ST = r.status; ctiStAt = Date.now(); const box = $('#ctiBox'); if (box && box.dataset.ip === ip) box.innerHTML = ctiHtml(r, r.status); $$(`[data-ctib="${CSS.escape(ip)}"]`).forEach(x => { x.innerHTML = r.data?.known === false ? repBadge('unknown') : repBadge(r.data?.reputation); }); }
  catch (err) { fail(err); b.disabled = false; }
});
/* Détail d'une alerte : cartes (scénario, localisation, IP, cible), décisions prises, contexte, événements. */
const EV_PREF = ['target_fqdn', 'target_host', 'http_verb', 'method', 'http_path', 'target_uri', 'http_status', 'status', 'http_user_agent', 'user_agent', 'target_user', 'service', 'log_type'];
const EV_SKIP = new Set(['source_ip', 'IsInEU', 'IsoCode', 'ASNNumber', 'ASNOrg', 'SourceRange', 'ASNumber', 'datasource_path', 'datasource_type', 'machine']);
const extA = (u, label) => `<a class="ext-lnk" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(label)}" aria-label="${esc(label)}">${ICO.ext}</a>`;
function eventsTable(evs) {
  const keys = new Map();
  evs.forEach(e => (e.meta || []).forEach(m => { if (!EV_SKIP.has(m.key)) keys.set(m.key, (keys.get(m.key) || 0) + 1); }));
  const cols = [...keys.keys()].sort((a, b) => { const ia = EV_PREF.indexOf(a), ib = EV_PREF.indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || keys.get(b) - keys.get(a); }).slice(0, 7);
  const val = (e, k) => (e.meta || []).find(m => m.key === k)?.value ?? '';
  return `<div class="tw"><table class="ev-t"><tr><th>${t('Horodatage')}</th>${cols.map(k => `<th>${esc(k)}</th>`).join('')}</tr>${evs.map(e => `<tr><td class="nowrap">${fd(e.timestamp)}</td>${cols.map(k => { const v = String(val(e, k)); return `<td><span class="trunc" title="${esc(v)}">${esc(v.slice(0, 200)) || '<span class="tx-muted">-</span>'}</span></td>`; }).join('')}</tr>`).join('')}</table></div>`;
}
async function showAlert(id) {
  openModal(`<h3 id="mdTitle">${t('Alerte')} #${esc(id)}</h3><div class="empty">${t('Chargement…')}</div>`, { size: 'xl', reopen: () => showAlert(id) });
  const seq = mdSeq; mdBack = () => showAlert(id);
  try {
    const a = await api('GET', '/api/alert/' + id);
    if (seq !== mdSeq) return;
    const src = a.source || {}, ip = src.ip || src.value || '', cx = a.ctx || {}, [au, nm] = String(a.scenario || '').includes('/') ? String(a.scenario).split(/\/(.*)/s) : ['', a.scenario || ''];
    // État actif réel des décisions : celles de /api/ipinfo (le cache D peut être filtré par ext ou tronqué).
    let info = null;
    if (ip) { try { info = await api('GET', '/api/ipinfo?ip=' + encodeURIComponent(ip), undefined, { timeout: 15000 }); } catch {} }
    if (seq !== mdSeq) return;
    const activeDec = Array.isArray(info?.decisions) ? info.decisions : null;
    const cacheReliable = decCacheComplete();
    const decActive = d => {
      if (isPendingDec(d)) return null;
      const pool = activeDec || (cacheReliable ? (D?.decisions || []) : null);
      return pool ? pool.some(x => String(x.id) === String(d.id) || x.value === d.value || decCoversValue(x.value, d.value)) : null;
    };
    const decRows = (a.decisions || []).map(d => {
      const pend = isPendingDec(d), on = pend ? null : decActive(d);
      const state = pend ? pendingBadge() : on === true ? `<button class="dec-pill on" data-xf="dec|ip=${esc(qv(d.value))}">${ICO.shield}<span>${t('Active')}</span></button>`
        : on === false ? `<span class="dec-pill">${t('Expirée')}</span>` : `<span class="dec-pill">${t('Inconnue')}</span>`;
      return `<tr><td class="tx-muted">#${esc(d.id)}</td><td>${dtag(d)}</td><td class="ip">${esc(d.value)}</td><td title="${esc(d.duration || '')}">${durSec(d.duration) < 0 ? ago(Date.now() + durSec(d.duration) * 1000) : fmtDur(d.duration)}</td><td>${esc(d.origin || '-')}</td><td>${state}</td><td class="n">${on === true ? `<button class="xs w" data-undec="${esc(d.id)}|${esc(d.value)}">${t('Débannir')}</button>` : ''}</td></tr>`;
    }).join('');
    const hub = hubScen(a.scenario);
    const lat = +src.latitude, lon = +src.longitude, geo = Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon);
    const card = (l, body) => `<div class="ad-card"><div class="il">${t(l)}</div>${body}</div>`;
    const targets = cx.tgs || (cx.tg ? [cx.tg] : []);
    const evN = a.events_count ?? a.eventsTotal ?? 0;
    $('#mdb').innerHTML = `<div class="ad-head"><div><h3 id="mdTitle">${t('Alerte')} #${esc(a.id)}</h3><p class="tx-muted">${t('Capturée le')} ${fd(a.at)}${a.simulated ? ` · <span class="badge sim">${t('simulé')}</span>` : ''}</p></div>
        <div class="ad-acts">${ip ? `<button class="red w" data-qban="${esc(ip)}">${ICO.gavel} ${t('Bannir')}</button><button class="w" data-alq="${esc(ip)}">${t('Ajouter à l\'allowlist')}</button>` : ''}<button class="w" data-ardel="${esc(a.id)}">${ICO.trash} ${t('Supprimer')}</button></div></div>
      <div class="ad-cards">
        ${card('Scénario', `${au ? `<small class="tx-muted">${esc(au)}</small>` : ''}<div class="ad-v">${esc(nm)} ${hub ? extA(hub, t('Voir sur le Hub CrowdSec')) : ''}</div><small class="tx-muted">${esc(cat(a.scenario))}${a.scenario_version ? ' · v' + esc(a.scenario_version) : ''}</small>`)}
        ${card('Localisation', `<div class="ad-v">${cc(src.cn)}</div>${geo ? `<small class="mono tx-muted">${lat.toFixed(4)}, ${lon.toFixed(4)} ${extA(`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=6/${lat}/${lon}`, 'OpenStreetMap')}</small>` : ''}`)}
        ${card('IP / plage', `<div class="ad-v"><span class="ip">${esc(ip || src.value || '-')}</span> ${ip && src.scope !== 'Range' ? extA('https://app.crowdsec.net/cti/' + encodeURIComponent(ip), t('Réputation CrowdSec CTI')) : ''} ${ip ? `<button class="xs icon-btn copy-btn" data-copy="${esc(ip)}" aria-label="${t('Copier l\'IP')}">${ICO.copy}</button>` : ''}</div>${ip ? `<span class="cti-b" data-ctib="${esc(ip)}"></span>` : ''}<small class="tx-muted trunc" title="${esc(src.as_name || '')}">${esc(src.as_name || '-')}${src.as_number ? ' · AS' + esc(src.as_number) : ''}</small>${src.range ? `<small class="mono tx-muted">${esc(src.range)}</small>` : ''}`)}
        ${card('Cible', targets.length ? `<div class="ad-v">${esc(targets[0])}</div>${targets.length > 1 ? `<small class="tx-muted" title="${esc(targets.join(', '))}">+${targets.length - 1} : ${esc(targets.slice(1, 4).join(', '))}</small>` : ''}${cx.tgi ? `<small class="tx-muted">${t('déduit du scénario')}</small>` : ''}` : '<div class="ad-v tx-muted">-</div>')}
        ${card('Machine', `<div class="ad-v">${esc(a.machine || '-')}</div><small class="tx-muted">${cx.kd === 'waf' ? 'WAF / AppSec' : esc(cx.lt || t('Journaux'))}</small>`)}
      </div>
      <div class="ad-banner">${ICO.activity}<span>${t(evN === 1 ? '{n} événement a déclenché {s} depuis {ip}' : '{n} événements ont déclenché {s} depuis {ip}').replace('{n}', `<b>${fmt(evN)}</b>`).replace('{s}', `<b>${esc(a.scenario)}</b>`).replace('{ip}', `<b class="ip">${esc(ip || '-')}</b>`)}${a.start_at && a.stop_at ? ` <span class="tx-muted">· ${fd(a.start_at)} → ${fd(a.stop_at)}</span>` : ''}</span></div>
      ${a.message ? `<p class="tx-muted ad-msg">${esc(a.message)}</p>` : ''}
      <div class="md-section"><h4>${t('Décisions prises')}${a.decisionsTotal > (a.decisions || []).length ? ` <span class="tx-muted">(${fmt(a.decisions.length)} / ${fmt(a.decisionsTotal)})</span>` : ''}</h4>${(a.decisions || []).length ? `<div class="tw"><table><tr><th>ID</th><th>${t('Type')}</th><th>${t('Valeur')}</th><th>${t('Durée')}</th><th>${t('Origine')}</th><th>${t('État')}</th><th></th></tr>${decRows}</table></div>` : `<div class="empty" style="padding:10px">${t('Aucune décision')}</div>`}</div>
      <div class="md-section"><h4>${t('Contexte')}</h4>${(a.meta || []).length ? `<div class="ctx-t">${a.meta.map(m => `<div class="ctx-k">${esc(m.key)}</div><div class="ctx-v">${(m.values.length ? m.values : ['']).map(v => `<code>${esc(v)}</code>`).join('')}</div>`).join('')}</div>` : `<div class="empty" style="padding:10px">${t('Aucun contexte d\'alerte (voir console/context.yaml de CrowdSec).')}</div>`}</div>
      <details class="md-section ad-ev" ${(a.meta || []).length ? '' : 'open'}><summary><h4>${t('Événements')} (${fmt(a.eventsTotal || 0)})</h4></summary>${(a.events || []).length ? eventsTable(a.events) : `<div class="empty" style="padding:10px">${t('Aucune donnée')}</div>`}</details>
      <div class="md-actions"><button data-md="no">${t('Fermer')}</button>${ip ? `<button data-ipd="${esc(ip)}">${t('Fiche de l\'IP')}</button>` : ''}</div>`;
    if (ip) api('GET', '/api/cti?ip=' + encodeURIComponent(ip)).then(r => { const el = $(`[data-ctib="${CSS.escape(ip)}"]`); if (el && r?.data) el.innerHTML = (r.data.known === false ? repBadge('unknown') : repBadge(r.data.reputation)) + ` <small class="tx-muted">CTI</small>`; }).catch(() => {});
  } catch (e) { if (seq === mdSeq) closeModal(false); fail(e); }
}
document.addEventListener('click', async e => {
  const q = e.target.closest('[data-qban]'); if (q) { banDlg(q.dataset.qban); return; }
  const alq = e.target.closest('[data-alq]'); if (alq) { alQuickDlg(alq.dataset.alq); return; }
  const ipd = e.target.closest('[data-ipd]'); if (ipd) { ipDlg(ipd.dataset.ipd); return; }
  const un = e.target.closest('[data-undec]');
  if (un) { const [id, v] = un.dataset.undec.split('|'); const back = mdBack; if (await unbanDecision(id, v)) D.decisions = D.decisions.filter(d => (/^\d+$/.test(id) ? String(d.id) !== id : d.value !== v)); if (back && !mdOpen()) back(); return; }
  const ad = e.target.closest('[data-ardel]');
  if (ad) {
    const id = ad.dataset.ardel, back = mdBack;
    if (await confirmDlg({ title: t('Supprimer cette alerte ?'), target: [['#', id]], ok: t('Supprimer'), danger: true })) {
      try { await api('DELETE', '/api/alert/' + id); toast(t('Alerte supprimée')); load(); } catch (x) { fail(x); }
    } else if (back && !mdOpen()) back();
    return;
  }
  const r = e.target.closest('tr[data-ad]'); if (r && !e.target.closest('button,a,input,label,td.sel')) showAlert(r.dataset.ad);
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('tr[data-ad]')) { e.preventDefault(); showAlert(e.target.dataset.ad); } });

/* =====================================================================
   TRI, EXPORTS
   ===================================================================== */
let decSort = { k: 'id', d: -1 }, alrSort = { k: 'at', d: -1 }, grpSort = { k: 'n', d: -1 };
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
/** Sort key of an address: 9.0.0.1 comes before 10.0.0.1. */
const ipKey = v => (/^[\d./]+$/.test(v || '') ? v.replace(/\d+/g, n => n.padStart(3, '0')) : v || '');
const DEC_VAL = { value: d => ipKey(d.value), type: d => d.type || '', scenario: d => d.scenario || '', origin: d => d.origin || '', cn: d => cname(d.cn), at: d => Date.parse(d.at) || 0, duration: d => durSec(d.duration), id: d => +d.id || 0 };
const ALR_VAL = { id: a => +a.id || 0, at: a => Date.parse(a.at) || 0, scenario: a => a.scenario || '', ip: a => ipKey(a.ip), cn: a => cname(a.cn), as: a => a.as || '', m: a => a.m || '', org: a => a.org || '', dec: a => +a.dec || 0,
  tg: a => a.tg || '', uri: a => a.uri || '', ua: a => a.ua || '', st: a => +a.st || 0, svc: a => a.svc || '', n: a => +a.n || 0, kd: a => a.kd || '' };
const GRP_VAL = { ip: x => ipKey(x.ip), cn: x => cname(x.cn), as: x => x.as || '', n: x => x.n || 0, at: x => Date.parse(x.at) || 0 };
const sortBy = (arr, map, s) => { const f = map[s.k] || Object.values(map)[0]; return arr.slice().sort((a, b) => cmpVals(f(a), f(b)) * s.d); };
const thSort = (cols, s, attr) => cols.map(([k, l]) => `<th class="sortable" data-${attr}="${k}" ${ariaSort(k, s)} tabindex="0"><span>${t(l)}</span>${sortArrow(k, s)}</th>`).join('');
function download(name, type, content) {
  const blob = new Blob([content], { type }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function downloadCsv(name, headers, rows) {
  // Anti « CSV injection » : une cellule commençant par = + - @, tabulation, CR ou LF serait exécutée comme formule.
  const q = v => { let x = String(v ?? ''); if (/^[=+\-@\t\r\n]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };
  download(name, 'text/csv;charset=utf-8', '﻿' + [headers, ...rows].map(r => r.map(q).join(',')).join('\r\n'));
}
const stamp = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };   // local date
document.addEventListener('click', e => {
  const ds = e.target.closest('[data-dsort]'); if (ds) { const k = ds.dataset.dsort; decSort = { k, d: decSort.k === k ? -decSort.d : 1 }; pg('dec').page = 0; RENDER.dec(); return; }
  const gs = e.target.closest('[data-gsort]'); if (gs) { const k = gs.dataset.gsort; grpSort = { k, d: grpSort.k === k ? -grpSort.d : 1 }; pg('alr').page = 0; RENDER.alr(); return; }
  const as = e.target.closest('[data-asort]'); if (as) { const k = as.dataset.asort; alrSort = { k, d: alrSort.k === k ? -alrSort.d : 1 }; pg('alr').page = 0; RENDER.alr(); }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('th.sortable')) { e.preventDefault(); e.target.click(); } });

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
  const rows = pageSlice('dec', R).map(d => `<tr><td class="ip"><button class="row-link ip" data-ipd="${esc(d.value)}" title="${esc(d.value)}">${esc(d.value)}</button></td><td>${dtag(d)}</td><td title="${esc(d.scenario)}">${hubScen(d.scenario) ? scenCell(d.scenario) : esc(d.scenario)}</td><td>${esc(d.origin)}${d.ext ? ' <span class="badge sim">ext</span>' : ''}</td><td>${cc(d.cn)}</td><td>${dt2(d.at)}</td><td title="${esc(d.duration)}">${fmtDur(d.duration)}</td><td class="n"><span class="row-actions">${isPendingDec(d) ? pendingBadge() : `<button class="xs w" data-undec="${esc(d.id)}|${esc(d.value)}">${t('Débannir')}</button>`}</span></td></tr>`).join('');
  $('#dt').innerHTML = head + (rows || `<tr class="empty-row"><td colspan="8">${D.decisionsOk === false ? t('Décisions indisponibles') : t('Aucune décision')}</td></tr>`);
  $('#dtMore').innerHTML = pagerHtml('dec', R.length);
  renderFacets('dec', R, decBase); syncHashSoon();
};
{ const f = RENDER.dec; PG_RENDER.dec = RENDER.dec = () => keepFocus(f); }
$('#dh').onchange = () => { pg('dec').page = 0; RENDER.dec(); };
$('#bb').onclick = async () => {
  const ip = $('#bi').value.trim(), d = $('#bd').value.trim(), ty = $('#bt').value, r = $('#br').value.trim();
  if (!ip) { $('#bi').focus(); return; }
  if (!await confirmDlg({ title: t('Bannir') + ' ?', target: [['IP', ip], [t('Type'), ty], [t('Durée'), d], [t('Raison'), r]], ok: t('Bannir'), danger: true })) return;
  try { await postBan({ ip, duration: d, type: ty, reason: r }); toast(t('IP bannie') + ' : ' + ip); $('#bi').value = ''; load(); } catch (e) { if (!e.cancelled) fail(e); }
};
$('#bi').addEventListener('keydown', e => { if (e.key === 'Enter') $('#bb').click(); });
$('#decExport').onclick = () => downloadCsv('decisions-' + stamp() + '.csv', ['IP', t('Type'), t('Scénario'), t('Origine'), t('Pays'), t('Date du ban'), t('Durée restante')], decData().map(d => [d.value, d.type, d.scenario, d.origin, d.cn ? cname(d.cn) : '', d.at || '', d.duration]));
$('#decExportJ').onclick = () => download('decisions-' + stamp() + '.json', 'application/json', JSON.stringify(decData().map(({ ip, org, ...d }) => d), null, 1));

/* =====================================================================
   ALERTES
   ===================================================================== */
const alrData = () => sortBy(filt(D.alerts, $('#aq').value), ALR_VAL, alrSort);
/* Colonnes du tableau des alertes : [clé, libellé, cellule, visible par défaut]. Choix mémorisé par navigateur. */
const hubScen = s => { const [au, nm] = String(s || '').split('/'); return nm && /^[\w.-]+$/.test(au) && /^[\w.-]+$/.test(nm) ? `https://app.crowdsec.net/hub/author/${au}/scenarios/${nm}` : ''; };
function scenCell(s, sim) {
  const [au, nm] = String(s || '').includes('/') ? String(s).split(/\/(.*)/s) : ['', s || ''], u = hubScen(s);
  return `<span class="sc2">${au ? `<small>${esc(au)}</small>` : ''}<span>${esc(nm)}${u ? ` <a class="ext-lnk" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${t('Voir sur le Hub CrowdSec')}" aria-label="${t('Voir sur le Hub CrowdSec')}">${ICO.ext}</a>` : ''}${sim ? ` <span class="badge sim">${t('simulé')}</span>` : ''}</span></span>`;
}
const dt2 = v => { const d = new Date(v); return isNaN(d) ? '-' : `<span class="dt2"><small>${esc(d.toLocaleDateString(DTL(), { dateStyle: 'medium' }))}</small><span>${esc(d.toLocaleTimeString(DTL(), { timeStyle: 'medium' }))}</span></span>`; };
const tgCell = a => !a.tg ? '<span class="tx-muted">-</span>' : `<span class="tg${a.tgi ? ' tg-i' : ''}" title="${esc((a.tgs || [a.tg]).join(', '))}${a.tgi ? ' · ' + t('déduit du scénario') : ''}">${esc(a.tg)}</span>${a.tgs?.length > 1 ? ` <span class="badge">+${a.tgs.length - 1}</span>` : ''}`;
const decCell = a => !a.dec ? '<span class="tx-muted">-</span>' : bannedBy(a) ? `<button class="dec-pill on" data-xf="dec|ip=${esc(qv(bannedBy(a)))}" title="${t('Voir les décisions actives')}">${ICO.shield}<span>${t('Active')} : ${fmt(a.dec)}</span></button>` : decCacheComplete() ? `<span class="dec-pill">${t('Expirée')} : ${fmt(a.dec)}</span>` : `<span class="dec-pill" title="${esc(t('Décisions externes masquées'))}">${fmt(a.dec)}</span>`;
const ALR_COLS = [
  ['id', '#', a => `<span class="tx-muted">${esc(a.id)}</span>`, 0],
  ['at', 'Date', a => dt2(a.at), 1],
  ['scenario', 'Scénario', a => scenCell(a.scenario, a.sim), 1],
  ['ip', 'IP / plage', a => `<button class="row-link ip" data-ipd="${esc(a.ip)}" title="${esc(a.ip)}">${esc(a.ip)}</button>`, 1],
  ['cn', 'Pays', a => cc(a.cn), 1],
  ['as', 'AS', a => `<span class="trunc" title="${esc(a.as || '')}">${esc(a.as || '-')}</span>`, 1],
  ['tg', 'Cible', tgCell, 1],
  ['uri', 'URI', a => a.uri ? `<code class="trunc" title="${esc((a.uris || [a.uri]).join('\n'))}">${esc(a.uri)}</code>${a.uris?.length > 1 ? ` <span class="badge">+${a.uris.length - 1}</span>` : ''}` : '<span class="tx-muted">-</span>', 0],
  ['ua', 'User-agent', a => `<span class="trunc" title="${esc(a.ua || '')}">${esc(a.ua || '-')}</span>`, 0],
  ['st', 'Statut HTTP', a => a.st ? `<span class="badge st${String(a.st)[0]}">${esc(a.vb ? a.vb + ' ' : '')}${esc(a.st)}</span>` : '<span class="tx-muted">-</span>', 0],
  ['svc', 'Service', a => esc(a.svc || '-'), 0],
  ['kd', 'Type', a => `<span class="badge ${a.kd === 'waf' ? 'captcha' : ''}">${a.kd === 'waf' ? 'WAF' : t('Journaux')}</span>`, 0],
  ['n', 'Événements', a => fmt(a.n || 0), 0],
  ['m', 'Machine', a => esc(a.m || '-'), 0],
  ['org', 'Origine', a => esc(a.org || '-'), 0],
  ['dec', 'Décisions', decCell, 1],
];
let alrCols = (() => { try { const v = JSON.parse(ls.get('alrCols', 'null')); if (Array.isArray(v) && v.length) return new Set(v); } catch {} return new Set(ALR_COLS.filter(c => c[3]).map(c => c[0])); })();
const ALSEL = new Set();
function paintColPop() {
  $('#alrColsPop').innerHTML = `<div class="pop-title">${t('Colonnes du tableau')}</div>` + ALR_COLS.map(([k, l]) => `<label class="pop-check"><input type="checkbox" data-acol="${k}" ${alrCols.has(k) ? 'checked' : ''}> ${t(l)}</label>`).join('')
    + `<div class="pop-sep"></div><button class="pop-item" data-acol-reset>${ICO.refresh}<span>${t('Colonnes par défaut')}</span></button>`;
}
document.addEventListener('change', e => {
  const c = e.target.closest('[data-acol]');
  if (c) { if (c.checked) alrCols.add(c.dataset.acol); else if (alrCols.size > 1) alrCols.delete(c.dataset.acol); else c.checked = true; ls.set('alrCols', JSON.stringify([...alrCols])); RENDER.alr(); return; }
  const s = e.target.closest('[data-asel]');
  if (s) { if (s.checked) ALSEL.add(s.dataset.asel); else ALSEL.delete(s.dataset.asel); paintSel(); return; }
  if (e.target.id === 'aselAll') { $$('#at [data-asel]').forEach(x => { x.checked = e.target.checked; if (x.checked) ALSEL.add(x.dataset.asel); else ALSEL.delete(x.dataset.asel); }); paintSel(); }
});
paintColPop();
$('#alrColsBtn').addEventListener('pointerdown', paintColPop); $('#alrColsBtn').addEventListener('keydown', paintColPop);
document.addEventListener('click', e => { if (e.target.closest('[data-acol-reset]')) { alrCols = new Set(ALR_COLS.filter(c => c[3]).map(c => c[0])); ls.set('alrCols', JSON.stringify([...alrCols])); paintColPop(); RENDER.alr(); } });
function paintSel() {
  const n = ALSEL.size, b = $('#alrDelSel');
  b.classList.toggle('hide', !n || $('#ag').checked); b.querySelector('span:not([data-ico])').textContent = t('Supprimer la sélection') + ` (${fmt(n)})`;
  const all = $('#aselAll'); if (all) { const boxes = $$('#at [data-asel]'); all.checked = boxes.length > 0 && boxes.every(x => x.checked); all.indeterminate = !all.checked && boxes.some(x => x.checked); }
}
$('#alrDelSel').onclick = async () => {
  const ids = [...ALSEL]; if (!ids.length) return;
  if (!await confirmDlg({ title: t('Supprimer ces alertes ?'), body: esc(t('Les alertes et leurs décisions liées sont supprimées du LAPI.')), target: [[t('Alertes'), fmt(ids.length)]], ok: t('Supprimer'), danger: true })) return;
  let ok = 0, ko = 0; const q = ids.slice(), btn = $('#alrDelSel'); btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  await Promise.all(Array.from({ length: Math.min(4, q.length) }, async () => { while (q.length) { const id = q.shift(); try { await api('DELETE', '/api/alert/' + encodeURIComponent(id)); ok++; ALSEL.delete(id); } catch { ko++; } } }));
  toast(fmt(ok) + ' ' + tPlural(ok, 'alerte supprimée', 'alertes supprimées') + (ko ? ` · ${fmt(ko)} ${t('échec(s)')}` : ''), ko ? 'err' : undefined); btn.disabled = false; btn.removeAttribute('aria-busy'); paintSel(); load();
};
PG_RENDER.alr = RENDER.alr = function renderALR() {
  const L = alrData();
  // Alerts deleted or filtered out leave the selection: the delete button must only act on listed rows.
  if (ALSEL.size) { const ids = new Set(L.map(a => String(a.id))); for (const id of ALSEL) if (!ids.has(id)) ALSEL.delete(id); }
  $('#ac').textContent = fmt(L.length) + ' ' + tPlural(L.length, 'alerte', 'alertes') + (L.length !== D.alerts.length ? ' / ' + fmt(D.alerts.length) : '');
  const grp = $('#ag').checked;
  $('#alrTabN').textContent = fmt(L.length); $('#alrTabIpN').textContent = fmt(new Set(L.map(a => a.ip)).size);
  const tabL = $('#alrTabList'), tabI = $('#alrTabIp');
  tabL.setAttribute('aria-selected', String(!grp)); tabI.setAttribute('aria-selected', String(grp));
  tabL.tabIndex = grp ? -1 : 0; tabI.tabIndex = grp ? 0 : -1;
  $('#alrPanel')?.setAttribute('aria-labelledby', grp ? 'alrTabIp' : 'alrTabList');
  $('#alrColsBtn').classList.toggle('hide', grp);
  renderFacets('alr', L, () => D.alerts); syncRangeChips(); syncHashSoon();
  if (grp) {
    const g = {};
    L.forEach(a => { const x = g[a.ip] = g[a.ip] || { ip: a.ip, rg: a.rg, cn: a.cn, as: a.as, n: 0, sc: new Set(), tg: new Set(), at: a.at }; x.n++; x.sc.add(a.scenario); if (a.tg) x.tg.add(a.tg); if (Date.parse(a.at) > Date.parse(x.at)) x.at = a.at; });
    const G = sortBy(Object.values(g), GRP_VAL, grpSort);
    const head = '<tr>' + thSort([['ip', 'IP'], ['cn', 'Pays'], ['as', 'AS'], ['n', 'Alertes']], grpSort, 'gsort') + `<th>${t('Scénarios')}</th><th>${t('Cibles')}</th>` + thSort([['at', 'Dernière']], grpSort, 'gsort') + '<th></th></tr>';
    const rows = pageSlice('alr', G).map(x => `<tr><td class="ip"><button class="row-link ip" data-ipd="${esc(x.ip)}">${esc(x.ip)}</button></td><td>${cc(x.cn)}</td><td title="${esc(x.as || '')}">${esc(x.as)}</td><td class="n">${fmt(x.n)}</td><td title="${esc([...x.sc].join(', '))}">${esc([...x.sc].join(', '))}</td><td title="${esc([...x.tg].join(', '))}">${esc([...x.tg].slice(0, 4).join(', ') || '-')}</td><td>${dt2(x.at)}</td><td class="n">${bannedBy(x) ? `<span class="dec-pill on">${t('Banni')}</span>` : `<button class="red xs w" data-qban="${esc(x.ip)}">ban</button>`}</td></tr>`).join('');
    $('#at').innerHTML = head + (rows || `<tr class="empty-row"><td colspan="8">${D.alertsOk === false ? t('Alertes indisponibles') : t('Aucune alerte')}</td></tr>`);
    $('#atMore').innerHTML = pagerHtml('alr', G.length); paintSel();
  } else {
    const cols = ALR_COLS.filter(c => alrCols.has(c[0]));
    const head = `<tr><th class="sel w"><input type="checkbox" id="aselAll" aria-label="${t('Tout sélectionner')}"></th>` + thSort(cols.map(c => [c[0], c[1]]), alrSort, 'asort') + `<th class="n">${t('Actions')}</th></tr>`;
    const rows = pageSlice('alr', L).map(a => `<tr data-ad="${esc(a.id)}" tabindex="0"><td class="sel w"><input type="checkbox" data-asel="${esc(a.id)}" ${ALSEL.has(String(a.id)) ? 'checked' : ''} aria-label="${t('Sélectionner')} #${esc(a.id)}"></td>${cols.map(c => `<td class="col-${c[0]}">${c[2](a)}</td>`).join('')}
      <td class="n"><span class="row-actions">${bannedBy(a) ? '' : `<button class="xs icon-btn red w" data-qban="${esc(a.ip)}" title="${t('Bannir')}" aria-label="${t('Bannir')} ${esc(a.ip)}">${ICO.gavel}</button>`}<button class="xs icon-btn w" data-ardel="${esc(a.id)}" title="${t('Supprimer l\'alerte')}" aria-label="${t('Supprimer l\'alerte')} #${esc(a.id)}">${ICO.trash}</button></span></td></tr>`).join('');
    $('#at').innerHTML = head + (rows || `<tr class="empty-row"><td colspan="${cols.length + 2}">${D.alertsOk === false ? t('Alertes indisponibles') : t('Aucune alerte')}</td></tr>`);
    $('#atMore').innerHTML = pagerHtml('alr', L.length);
    paintSel();
  }
};
{ const f = RENDER.alr; PG_RENDER.alr = RENDER.alr = () => keepFocus(f); }
$('#ag').onchange = () => { pg('alr').page = 0; RENDER.alr(); };
/* Onglets « Alertes / Grouper par IP » (pilotent la case #ag, conservée comme source de vérité) */
document.addEventListener('click', e => { const b = e.target.closest('[data-agv]'); if (!b) return; const g = b.dataset.agv === '1'; if ($('#ag').checked !== g) { $('#ag').checked = g; $('#ag').onchange(); } });
$('#alrTablist')?.addEventListener('keydown', e => {
  const tabs = [$('#alrTabList'), $('#alrTabIp')], i = tabs.indexOf(document.activeElement); if (i < 0) return;
  let n = null;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % tabs.length;
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + tabs.length) % tabs.length;
  else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = tabs.length - 1; else return;
  e.preventDefault(); tabs[n].focus(); tabs[n].click();
});
/* Sélecteur de période (puces) : reflète et pilote la période globale #rg */
function syncRangeChips() { $$('#alrRange [data-rgv]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rgv === $('#rg').value))); }
document.addEventListener('click', e => { const b = e.target.closest('[data-rgv]'); if (!b || $('#rg').value === b.dataset.rgv) return; $('#rg').value = b.dataset.rgv; $('#rg').dispatchEvent(new Event('change')); syncRangeChips(); syncHashSoon(); });
document.addEventListener('click', e => {
  const c = e.target.closest('[data-qf]'); if (!c) return;
  const i = c.dataset.qf.indexOf('|'), f = c.dataset.qf.slice(0, i), v = c.dataset.qf.slice(i + 1), cur = $('#aq').value.trim();
  setFilter('aq', (cur ? cur + ' AND ' : '') + f + '=' + qv(v));
});
$('#alrExport').onclick = () => downloadCsv('alerts-' + stamp() + '.csv', ['#', t('Date'), t('Scénario'), 'IP', t('Pays'), 'AS', t('Cible'), 'URI', 'User-agent', t('Statut HTTP'), t('Service'), t('Événements'), t('Machine'), t('Origine'), t('Déc.'), t('Simulé')], alrData().map(a => [a.id, a.at, a.scenario, a.ip, a.cn ? cname(a.cn) : '', a.as, (a.tgs || [a.tg || '']).join(' | '), (a.uris || [a.uri || '']).join(' | '), a.ua || '', a.st || '', a.svc || '', a.n || 0, a.m, a.org, a.dec, a.sim ? 'yes' : 'no']));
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
    ['scenario', 'Scénarios', a => a.scenario, 'sc'], ['target', 'Cibles', a => a.tg], ['service', 'Services', a => a.svc], ['machine', 'Machines', a => a.m], ['origin', 'Origine', a => a.org]] },
  dec: { inp: 'df', el: '#decFacets', defs: [
    ['type', 'Type', d => d.type, 'type'], ['origin', 'Origine', d => d.origin], ['scenario', 'Scénarios', d => d.scenario, 'sc'],
    ['country', 'Pays', d => d.cn, 'cc'], ['as', 'AS source', d => d.as]] },
};
const FMORE = new Set();                 // facettes dépliées (« vue|champ »)
const FACET_N = 6, FACET_MAX = 25;
function facetLabel(kind, v) {
  if (kind === 'cc') return `${flagImg(v)}<span>${esc(cname(v))}</span>`;
  if (kind === 'ip') return `<span class="ip">${esc(v)}</span>`;
  if (kind === 'sc') return `<span>${esc(String(v).replace(/^crowdsecurity\//, ''))}</span>`;   // full name in the tooltip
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
const rgLabel = h => ({ 0: t('Tout'), 1: '1 h', 6: '6 h', 24: '24 h', 48: '48 h', 168: t('7 j'), 720: t('30 j') }[h] || h + ' h');
/** Effective map period encoded in the URL: explicit map range, else the global period while map range is « Tout ». */
function mapPeriodCode() {
  const mr = $('#mapRange').value;
  if (mr !== '0') return String(mr);
  const g = $('#rg').value;
  return g === '0' ? 'all' : String(g);
}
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
      if (o.period != null) {
        const pv = String(o.period);
        if (pv === 'all' || pv === '0') {
          if ($('#rg').value !== '0' && hasOpt('#rg', '0')) { $('#rg').value = '0'; if (started) $('#rg').dispatchEvent(new Event('change')); }
          if (hasOpt('#mapRange', '0')) { $('#mapRange').value = '0'; ls.set('mapRange', '0'); }
        } else if (hasOpt('#mapRange', pv)) {
          $('#mapRange').value = pv; ls.set('mapRange', pv);
        } else if (hasOpt('#rg', pv)) {                       // e.g. p=720 (30 j) : période globale + carte « Tout »
          if ($('#rg').value !== pv) { $('#rg').value = pv; if (started) $('#rg').dispatchEvent(new Event('change')); }
          if (hasOpt('#mapRange', '0')) { $('#mapRange').value = '0'; ls.set('mapRange', '0'); }
        }
      }
      if ('country' in o) MAP.cf = /^[A-Za-z]{2}$/.test(o.country || '') ? String(o.country).toUpperCase() : '';
      if ('arcInfo' in o) { $('#arcInfo').checked = bool(o.arcInfo); ls.set('arcInfo', $('#arcInfo').checked ? '1' : '0'); }
      pg('map').page = 0; dirty.add('map'); if (tab === 'map') renderMap();
    },
    sum: o => [o.period && o.period !== '0' ? (o.period === 'all' ? t('Tout') : rgLabel(o.period)) : '', o.country ? cname(o.country) : '', o.arcInfo != null && !bool(o.arcInfo) ? t('Sans infobulles') : ''],
  },
  hs: {
    keys: { r: 'range' },
    get: () => ({ q: '', opts: { range: $('#hr').value } }),
    empty: () => true,
    set(q, o) { if (o.range != null && hasOpt('#hr', o.range)) $('#hr').value = String(o.range); if (tab === 'hs' && LOADERS.hs.data) renderHS(); },
    sum: o => [o.range ? o.range + ' ' + tPlural(o.range, 'jour', 'jours') : ''],
  },
};
/** Paramètres de hash d'une vue (seulement ce qui diffère des valeurs par défaut, sauf la période). */
function viewParams(v) {
  const S = SVIEW[v]; if (!S) return '';
  const { q, opts } = S.get(), p = new URLSearchParams();
  if (q) p.set('q', q);
  for (const [k, name] of Object.entries(S.keys)) {
    let val = opts[name];
    if (v === 'map' && name === 'period') val = mapPeriodCode();   // always encode the effective period (all / 720 / …)
    if (typeof val === 'boolean') { if (val !== (name === 'arcInfo')) p.set(k, val ? '1' : '0'); }
    else if (val !== '' && val != null && !(name === 'period' && val === '0')) p.set(k, String(val));
  }
  return p.toString();
}
function hashFor(v) { const p = viewParams(v); return '#' + v + (p ? '?' + p : ''); }
let started = false, hashT;
let histTab = null;                     // view of the current history entry: opening another view adds one, filters only update it
function syncHash() {
  if (!started) return;
  const h = hashFor(tab), push = histTab !== null && histTab !== tab;
  histTab = tab;
  if (location.hash !== h) { try { history[push ? 'pushState' : 'replaceState'](null, '', h); } catch {} }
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
  histTab = H.v;                                               // the browser already moved to this entry
  if (H.explicit) { SV.fromUrl.add(H.v); SVIEW[H.v].set(H.q, H.opts); }
  else if (!startup && tab !== H.v && SVIEW[H.v]) SVIEW[H.v].set('', {});        // Back to an entry without a filter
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
  box.querySelector('.sv-pop').setAttribute('aria-label', t('Vues enregistrées'));
  box.querySelector('.sv-cur').textContent = cur || '';
  box.querySelector('.tab-count').textContent = L?.length ? fmt(L.length) : '';
}
function svRenderPop(v) {
  const p = $('#svp-' + v); if (!p) return;
  const L = SV.list[v], cur = svMatch(v);
  const rows = !L ? `<div class="sv-empty">${t('Chargement…')}</div>` : L.length ? L.map(f => { const k = esc(encodeURIComponent(f.name)); return `<div class="sv-row${f.name === cur ? ' cur' : ''}">
      <button class="sv-apply" data-svapply="${v}|${k}" title="${t('Appliquer')}"><b><span style="overflow:hidden;text-overflow:ellipsis">${esc(f.name)}</span>${f.isDefault ? `<span class="sv-def">${t('par défaut')}</span>` : ''}</b><small>${esc(svSummary(v, f))}</small></button>
      <button class="sv-act star w" data-svdef="${v}|${k}" aria-pressed="${!!f.isDefault}" title="${t(f.isDefault ? 'Retirer le statut par défaut' : 'Définir par défaut')}" aria-label="${esc(t(f.isDefault ? 'Retirer le statut par défaut' : 'Définir par défaut') + ' : ' + f.name)}">${ICO.star}</button>
      <button class="sv-act w" data-svren="${v}|${k}" title="${t('Renommer')}" aria-label="${esc(t('Renommer') + ' : ' + f.name)}">${ICO.edit}</button>
      <button class="sv-act del w" data-svdel="${v}|${k}" title="${t('Supprimer')}" aria-label="${esc(t('Supprimer') + ' : ' + f.name)}">${ICO.trash}</button></div>`; }).join('')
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
  const [key, val] = Object.entries(b.dataset)[0], [v, enc] = val.split('|');
  let name = ''; try { name = enc != null ? decodeURIComponent(enc) : ''; } catch { return; }
  const f = enc != null ? (SV.list[v] || []).find(x => x.name === name) : null;   // nom stable (pas l'index de la liste)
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
  if (/^((\d{1,3}\.){3}\d{1,3}|(?=.*:.*:)[0-9a-f:.]+)(\/\d{1,3})?$/i.test(v)) ipDlg(v);   // whole IP; a partial one filters the alerts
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
  $('#ncAlr').title = fmt(D.alerts?.length || 0) + ' ' + tPlural(D.alerts?.length || 0, 'alerte', 'alertes');
  $('#ncDec').title = fmt(D.decisions?.length || 0) + ' ' + t('Décisions actives').toLowerCase();
}

/* =====================================================================
   CARTE : choroplèthe, arcs interactifs, tableau des attaques
   ===================================================================== */
const MAP = { svg: null, proj: null, world: null, worldP: null, gC: null, gA: null, gP: null, gS: null, ccFeat: new Map(), counts: new Map(), srcs: [], srcIdx: new Map(), pinned: null, cf: '', featNow: null };
const mapAria = () => t('Carte mondiale des attaques') + ' — ' + t('Alternative accessible : tableau des attaques ci-dessous.');
let mapCfg, mapCfgAt = 0, mapSeq = 0;
async function loadMapCfg(force) {
  if (mapCfg && !force && Date.now() - mapCfgAt < 300000) return mapCfg;
  try { mapCfg = await api('GET', '/api/config' + (force ? '?refresh=1' : '')) || {}; } catch { mapCfg = {}; }
  mapCfgAt = Date.now(); return mapCfg;
}
async function loadWorld() {
  if (MAP.world) return MAP.world;
  if (MAP.worldP) return MAP.worldP;                         // un seul téléchargement même si renderMap/autre appel est concurrent
  const p = (async () => {
    let last;
    for (const url of ['https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json', 'https://unpkg.com/world-atlas@2/countries-110m.json']) {
      try { const r = await fetch(url, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const topo = await r.json(); return (MAP.world = topojson.feature(topo, topo.objects.countries).features); } catch (e) { last = e; }
    }
    throw last || new Error('world-atlas');
  })();
  MAP.worldP = p;
  p.then(() => { if (MAP.worldP === p) MAP.worldP = null; }, () => { if (MAP.worldP === p) MAP.worldP = null; });
  return p;
}
/* Atlas names that Intl.DisplayNames does not know, and withdrawn ISO codes it can return for a current name. */
const ATLAS_CC = { 'W. Sahara': 'EH', 'United States of America': 'US', 'Dem. Rep. Congo': 'CD', 'Dominican Rep.': 'DO', 'Falkland Is.': 'FK', 'Fr. S. Antarctic Lands': 'TF', 'Central African Rep.': 'CF', Congo: 'CG', 'Eq. Guinea': 'GQ', Palestine: 'PS', Myanmar: 'MM', Turkey: 'TR', 'Solomon Is.': 'SB', 'Bosnia and Herz.': 'BA', Macedonia: 'MK', 'Trinidad and Tobago': 'TT', 'S. Sudan': 'SS' };
const OLD_CC = { SU: 'RU', UK: 'GB', FX: 'FR', DD: 'DE', DY: 'BJ', HV: 'BF', YU: 'RS', CS: 'RS', TP: 'TL', BU: 'MM', RH: 'ZW', VD: 'VN', YD: 'YE', ZR: 'CD', NH: 'VU' };
const atlasCc = f => { const n = f.properties?.name || '', c = ATLAS_CC[n] || ccOf(n); return OLD_CC[c] || c; };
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
  const m = new Map();
  for (const a of A) {
    let x = m.get(a.ip);
    if (!x) { const bv = bannedValue(a); m.set(a.ip, x = { ip: a.ip, cn: a.cn, as: a.as, lat: a.lat, lon: a.lon, n: 0, sc: new Map(), at: a.at, dec: 0, banned: !!bv, banVal: bv }); }
    const bv = bannedValue(a);
    if (bv && !x.banned) { x.banned = true; x.banVal = bv; }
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
/* Du rouge clair (peu d'alertes) au rouge très foncé (le plus d'alertes), sans jamais tirer vers le blanc. */
const RAMP = {
  dark: ['#ff8a80', '#f45b50', '#dd342c', '#b81f1f', '#8c1418', '#5f0a10'],
  light: ['#f7a198', '#ef6a5f', '#d93a31', '#b42222', '#881517', '#5a0a0d'],
};
function mapScale() {
  const ramp = RAMP[document.documentElement.dataset.th === 'light' ? 'light' : 'dark'];
  const vals = MAP.featCount.filter(n => n > 0).sort((a, b) => a - b);
  if (!vals.length) return { color: () => '', steps: [] };
  // Seuils uniques par quantiles (log pour lisser les très grands écarts).
  const qs = [];
  for (let k = 1; k < ramp.length; k++) qs.push(d3.quantileSorted(vals, k / ramp.length));
  const th = [...new Set(qs.map(Math.round))].filter(v => v > vals[0] && v <= vals[vals.length - 1]);
  // Peu de seuils : paliers répartis sur toute la rampe (du plus clair au plus foncé) pour garder le contraste.
  const k = th.length + 1, colors = k === 1 ? [ramp[3]] : Array.from({ length: k }, (_, i) => ramp[Math.round(i * (ramp.length - 1) / (k - 1))]);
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
/** The map only has the alerts of the global period: a longer map period (button, link, last visit) extends it. */
function mapSyncRange() {
  const g = +$('#rg').value, w = +$('#mapRange').value; if (!g || w <= g) return;
  $('#rg').value = String(Math.min(...[...$('#rg').options].map(o => +o.value).filter(v => v >= w)));
  $('#rg').dispatchEvent(new Event('change'));
}
async function renderMap() {
  if (tab !== 'map') return;
  mapSyncRange();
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
      MAP.svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('preserveAspectRatio', 'xMidYMid meet').attr('role', 'img').attr('aria-label', mapAria());
      MAP.proj = d3.geoNaturalEarth1().fitSize([W, H], { type: 'FeatureCollection', features: world });
      MAP.gC = MAP.svg.append('g');
      MAP.gC.selectAll('path').data(world).join('path').attr('class', 'country').attr('data-i', (d, i) => i).attr('d', d3.geoPath(MAP.proj)).attr('vector-effect', 'non-scaling-stroke');
      MAP.gV = MAP.svg.append('g').attr('class', 'vols');
      MAP.gA = MAP.svg.append('g').attr('class', 'arcs'); MAP.gP = MAP.svg.append('g').attr('class', 'pulses'); MAP.gS = MAP.svg.append('g').attr('class', 'srv');
    }
    const A = mapAlerts();
    // Choropleth: alerts per country. Polygons are matched by country, not by point: a coastal point often falls in the sea or in a neighbour at this scale.
    if (!MAP.ccFeat.size) world.forEach((f, i) => { const c = atlasCc(f); if (c) MAP.ccFeat.set(c, i); });
    MAP.counts = new Map(); MAP.featCount = new Array(world.length).fill(0); MAP.featCc = new Array(world.length).fill(null);
    for (const a of A) {
      const c = ccOf(a.cn); if (!c) continue;
      MAP.counts.set(c, (MAP.counts.get(c) || 0) + 1);
    }
    for (const [c, n] of MAP.counts) { const i = MAP.ccFeat.get(c); if (i != null && i >= 0) { MAP.featCount[i] += n; MAP.featCc[i] = c; } }
    mapColorize();
    // Arcs : un arc par alerte, affiché au moment de l'alerte sur la barre de temps (voir TL plus bas).
    MAP.gS.selectAll('*').remove(); el.querySelector('.map-hint')?.remove();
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
    } else el.insertAdjacentHTML('beforeend', `<div class="map-hint">${t('Position du serveur indisponible (accès Internet requis).')}</div>`);
    $('#mapCatLeg').innerHTML = Object.entries(COL).map(([k, c]) => `<span><i style="background:${c}"></i>${esc(k)}</span>`).join('');
    $('#lg').innerHTML = `<span><b class="srv"></b>${t('Serveur')}</span>`
      + `<span class="scale">${t('Volume d\'attaques')} (${t('alertes')}) : <span id="lgSteps" class="steps"></span></span><span class="ml-auto">${t('Un arc apparaît à l\'heure de chaque alerte (barre de temps).')} · ${t('Cliquer sur un arc pour l\'épingler.')}</span>`;
    mapColorize(); tlDraw(fresh && TL.live);
    if (MAP.pinned) pinArc(MAP.srcIdx.get(MAP.pinned) ?? -1);
  } catch (e) { if (seq === mapSeq) el.innerHTML = `<div class="alert-warn map-err">${t('Carte indisponible')} : ${esc(e.message)}</div>`; }
}
const arcHtml = s => `<small>${flagImg(s.cn)} ${esc(cname(s.cn))} · ${esc(s.as || '-')}</small><b class="ip">${esc(s.ip)}</b><small>${esc(s.top)} · ${esc(s.cat)}</small><small>${fmt(s.n)} ${tPlural(s.n, 'alerte', 'alertes')} · ${fmt(s.dec)} ${t('Déc.')} · ${fd(s.at)}</small>`;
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
  if (c) { const i = +c.dataset.i, n = (MAP.featNow || MAP.featCount)?.[i] || 0, f = MAP.world[i]; showTip(`<small>${esc(MAP.featCc[i] ? cname(MAP.featCc[i]) : f.properties?.name || '')}</small><b>${fmt(n)}</b> ${tPlural(n, 'alerte', 'alertes')}`, e.clientX, e.clientY); return; }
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
  const rows = pageSlice('map', R).map(x => `<tr><td class="ip"><button class="row-link ip" data-ipd="${esc(x.ip)}">${esc(x.ip)}</button></td><td>${cc(x.cn)}</td><td title="${esc(x.as || '')}">${esc(x.as || '-')}</td><td title="${esc(x.top)}">${esc(x.top)}</td><td><span class="cc"><span style="width:8px;height:8px;border-radius:50%;background:${COL[x.cat]}"></span>${esc(x.cat)}</span></td><td class="n">${fmt(x.n)}</td><td>${fd(x.at)}</td>
    <td class="n"><span class="row-actions"><button class="xs" data-ipd="${esc(x.ip)}">${t('Inspecter')}</button>${x.banned ? `<button class="xs w" data-unip="${esc(x.banVal || x.ip)}">${t('Débannir')}</button>` : `<button class="xs red w" data-qban="${esc(x.ip)}">ban</button>`}</span></td></tr>`).join('');
  $('#mapT').innerHTML = `<tr><th>IP</th><th>${t('Pays')}</th><th>AS</th><th>${t('Scénario')}</th><th>${t('Catégorie')}</th><th class="n">${t('Alertes')}</th><th>${t('Dernière vue')}</th><th></th></tr>` + (rows || `<tr class="empty-row"><td colspan="8">${D.alertsOk === false ? t('Alertes indisponibles') : t('Aucune alerte')}</td></tr>`);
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
MAP.mode = ls.get('mapMode', 'arcs');

/* ---------------------------------------------------------------------
   BARRE DE TEMPS DE LA CARTE
   Chaque alerte géolocalisée devient un arc qui apparaît à son heure, puis s'estompe
   pendant la « traînée ». Mode Direct : le curseur suit l'heure actuelle et les
   nouvelles alertes apparaissent à leur arrivée. Mode relecture : lecture/pause,
   vitesse, déplacement libre sur l'histogramme ; la choroplèthe se cumule jusqu'au curseur.
   --------------------------------------------------------------------- */
const MAP_W = 960, MAP_H = 500, TL_BINS = 160, TL_MAX_ARCS = 220, SVGNS = 'http://www.w3.org/2000/svg';
const TL_TRAILS = { s: .03, m: .08, l: .2 };
const TL = { ev: [], ts: [], t0: 0, t1: 0, cur: 0, live: true, playing: false, raf: 0, last: 0, els: new Map(), sp: null, built: false, bin: -1, colorAt: 0, panelAt: 0, liveT: 0, pulses: 0, spd: 1 };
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
/* Traînée : en Direct, durée réelle (un arc apparaît à l'arrivée de l'attaque puis s'efface après quelques minutes) ;
   en relecture, fraction de la période (les arcs restent assez longtemps pour être vus à vitesse accélérée). */
const TL_LIVE = { s: 5 * 6e4, m: 30 * 6e4, l: 2 * 36e5 };
const tlTrail = () => TL.live ? TL_LIVE[TL.trail] || TL_LIVE.m : Math.max((TL.t1 - TL.t0) * (TL_TRAILS[TL.trail] || TL_TRAILS.m), 60000);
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
  tlHist(); tlUi(); syncMapChips();
  const fresh = TL.built; TL.built = true;
  return fresh;
}
function tlClear() { for (const g of TL.els.values()) { g.arc.remove(); g.hit.remove(); } TL.els.clear(); }
/** Courbe d'activité lissée de la barre de temps + graduations. La partie « jouée » est découpée par un clipPath. */
function tlHist() {
  const svg = $('#tlHist'); if (!svg) return;
  const span = TL.t1 - TL.t0 || 1, N = TL_BINS, bins = new Array(N).fill(0);
  for (const tm of TL.ts) { if (tm < TL.t0) continue; bins[Math.min(N - 1, Math.floor((tm - TL.t0) / span * N))]++; }
  TL.bins = bins;
  const max = Math.max(1, ...bins), y = n => 39 - 33 * Math.sqrt(n / max);
  const pts = bins.map((n, i) => [(i + .5) / N * 1000, y(n)]);
  pts.unshift([0, pts[0][1]]); pts.push([1000, pts[pts.length - 1][1]]);
  const area = d3.area().x(p => p[0]).y0(40).y1(p => p[1]).curve(d3.curveMonotoneX)(pts), line = d3.line().x(p => p[0]).y(p => p[1]).curve(d3.curveMonotoneX)(pts);
  svg.innerHTML = `<defs><linearGradient id="tlGm" class="tl-gm" x1="0" y1="0" x2="0" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient><linearGradient id="tlGa" class="tl-ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient><clipPath id="tlClip"><rect id="tlClipR" x="0" y="0" width="0" height="40"/></clipPath></defs>
    <path class="tl-area" fill="url(#tlGm)" d="${area}"/><path class="tl-line" d="${line}"/>
    <g clip-path="url(#tlClip)" class="tl-played"><path class="tl-area" fill="url(#tlGa)" d="${area}"/><path class="tl-line" d="${line}"/></g>`;
  tlTicks();
  TL.bin = -1;
}
/** Graduations : 5 repères (3 si la barre est étroite) ; heure seule si la période tient dans une journée. */
function tlTicks() {
  const span = TL.t1 - TL.t0 || 1, short = span <= 26 * 36e5, w = $('#tlTicks').clientWidth || 900;
  $('#tlTicks').innerHTML = (w >= (short ? 260 : 560) ? [0, .25, .5, .75, 1] : [0, .5, 1]).map(f => { const d = new Date(TL.t0 + f * span); return `<span style="left:${f * 100}%">${esc(short ? d.toLocaleTimeString(DTL(), { hour: '2-digit', minute: '2-digit' }) : dtEdge(d))}</span>`; }).join('');
}
let viewRz; addEventListener('resize', () => { clearTimeout(viewRz); viewRz = setTimeout(() => { if (tab === 'map' && TL.built) tlTicks(); else if (tab === 'hs') hsDraw(); }, 150); });
function tlPulse(x, y, color, cls, delay) {
  if (RM || !MAP.gP || TL.pulses > 40 || document.hidden || MAP.mode === 'volume') return;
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
  if (pos && !TL.drag) pos.value = String(Math.round((TL.cur - TL.t0) / span * 1000));
  const fr = Math.min(1, Math.max(0, (TL.cur - TL.t0) / span));
  if (Math.abs(fr - TL.bin) > .0005) { TL.bin = fr; $('#mapTl').style.setProperty('--p', fr.toFixed(4)); $('#tlClipR')?.setAttribute('width', (fr * 1000).toFixed(1)); }
  const lbl = $('#tlTime');
  if (lbl) { lbl.innerHTML = (TL.live ? `<b class="tl-now"><i></i>${t('En direct')}</b>` : '') + `<span>${esc(dtPill(TL.cur))}</span>` + (TL.live && !shown ? `<span class="tl-wait">${t('En attente d\'attaques…')}</span>` : ''); lbl.title = fmt(shown) + ' ' + t('arcs'); }
  if (!TL.playing || nowMs - TL.panelAt > 250 || atEnd) { TL.panelAt = nowMs; tlPanels(hi); }
}
const dtPill = ms => { const d = new Date(ms); return d.toLocaleDateString(DTL(), { day: '2-digit', month: 'short', year: 'numeric' }) + ' · ' + d.toLocaleTimeString(DTL(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
const dtEdge = ms => new Date(ms).toLocaleString(DTL(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Panneaux et compteurs de la carte, cumulés jusqu'au curseur de temps (comme la Console). */
function tlPanels(hi) {
  const sc = new Map(), ips = new Map(), cn = new Map(); let n = 0;
  for (let i = 0; i < hi; i++) {
    const e = TL.ev[i]; if (e.t < TL.t0) continue; n++;
    const a = e.a; sc.set(a.scenario, (sc.get(a.scenario) || 0) + 1);
    if (a.ip) { const x = ips.get(a.ip) || { n: 0, cn: a.cn }; x.n++; ips.set(a.ip, x); }
    const c = ccOf(a.cn); if (c) cn.set(c, (cn.get(c) || 0) + 1);
  }
  $('#msA').textContent = fmt(n); $('#msI').textContent = fmt(ips.size); $('#msS').textContent = fmt(sc.size); $('#msC').textContent = fmt(cn.size); $('#msC').nextElementSibling.textContent = T('Pays', 'Countries');
  const top = (m, k = 5) => [...m.entries()].sort((a, b) => (b[1].n ?? b[1]) - (a[1].n ?? a[1])).slice(0, k);
  const empty = s => `<div class="cmap-empty">${t(s)}</div>`;
  $('#mpSc').innerHTML = top(sc).map(([s, v]) => `<button class="cmap-row" data-mapq="${esc(s)}" title="${esc(s)}"><span class="act-dot" style="background:${COL[cat(s)]}"></span><span class="cmap-rl">${esc(String(s).split('/').pop())}</span><b>${fmt(v)}</b></button>`).join('') || empty('Aucun scénario détecté pour l\'instant');
  $('#mpIp').innerHTML = top(ips).map(([ip, x]) => `<button class="cmap-row" data-ipd="${esc(ip)}">${flagImg(x.cn)}<span class="cmap-rl ip">${esc(ip)}</span><b>${fmt(x.n)}</b></button>`).join('') || empty('Aucune IP malveillante pour l\'instant');
  const mx = Math.max(1, ...cn.values());
  $('#mpCn').innerHTML = top(cn).map(([c, v]) => `<button class="cmap-row" data-mapcc="${esc(c)}">${flagImg(c)}<span class="cmap-rl">${esc(cname(c))}</span><b>${fmt(v)}</b><i style="width:${(v / mx * 100).toFixed(0)}%"></i></button>`).join('') || empty('Aucune origine pour l\'instant');
  if (MAP.mode === 'volume') drawVolume();
}
/** Mode Volume : bulles proportionnelles au nombre d'alertes par pays (cumulé jusqu'au curseur). */
function drawVolume() {
  if (!MAP.gV || !MAP.world) return;
  const cnt = MAP.featNow || MAP.featCount || [], path = d3.geoPath(MAP.proj);
  MAP.cent = MAP.cent || MAP.world.map(f => path.centroid(f));
  const mx = Math.max(1, ...cnt), data = cnt.map((n, i) => ({ n, i })).filter(d => d.n > 0 && MAP.cent[d.i]?.every(Number.isFinite)).sort((a, b) => b.n - a.n);
  const r = n => 4 + 26 * Math.sqrt(n / mx);
  const g = MAP.gV.selectAll('g.vol').data(data, d => d.i).join(en => { const x = en.append('g').attr('class', 'vol'); x.append('circle'); x.append('text').attr('text-anchor', 'middle').attr('dy', '.35em'); return x; });
  g.attr('transform', d => `translate(${MAP.cent[d.i][0].toFixed(1)},${MAP.cent[d.i][1].toFixed(1)})`);
  g.select('circle').attr('r', d => r(d.n).toFixed(1));
  g.select('text').text(d => (r(d.n) >= 11 ? kfmt(d.n) : ''));
}
function setMapMode(m) {
  MAP.mode = m === 'volume' ? 'volume' : 'arcs'; ls.set('mapMode', MAP.mode);
  $('#mapStage').classList.toggle('vol', MAP.mode === 'volume');
  $$('[data-mmode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mmode === MAP.mode)));
  if (MAP.mode === 'volume') drawVolume(); else MAP.gV?.selectAll('*').remove();
}
function syncMapChips() {
  const all = $('[data-mrg="0"]'), g = $('#rg').value;
  all.textContent = t('Tout') + (g !== '0' ? ' · ' + $('#rg').selectedOptions[0].textContent : ''); all.title = t('Toute la période choisie en haut de la page');
  $$('[data-mrg]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mrg === $('#mapRange').value)));
  $$('[data-spd]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.spd === TL.spd)));
}
document.addEventListener('click', e => {
  const m = e.target.closest('[data-mmode]'); if (m) { setMapMode(m.dataset.mmode); return; }
  const r = e.target.closest('[data-mrg]'); if (r) { $('#mapRange').value = r.dataset.mrg; ls.set('mapRange', r.dataset.mrg); syncMapChips(); renderMap(); syncHashSoon(); return; }
  const s = e.target.closest('[data-spd]'); if (s) { TL.spd = +s.dataset.spd; ls.set('tlSpd', s.dataset.spd); syncMapChips(); return; }
  const q = e.target.closest('[data-mapq]'); if (q) { if (document.fullscreenElement) document.exitFullscreen(); $('#mq').value = q.dataset.mapq; pg('map').page = 0; renderMapTable(); $('#mapT').scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'start' }); return; }
  const c = e.target.closest('[data-mapcc]'); if (c) { MAP.cf = MAP.cf === c.dataset.mapcc ? '' : c.dataset.mapcc; pg('map').page = 0; renderMapTable(); }
});
$('#mapFull').onclick = () => { if (document.fullscreenElement) document.exitFullscreen?.(); else $('#mapCard').requestFullscreen?.().catch(() => {}); };
$('#mapShare').onclick = () => {
  syncHash();
  // La période effective (y compris « Tout » sur la période globale) est toujours encodée dans le hash.
  let u = location.href;
  if (!/[?&]p=/.test(location.hash)) u += (location.hash.includes('?') ? '&' : '?') + 'p=' + encodeURIComponent(mapPeriodCode());
  copyText(u);
};
// Only descendants of the fullscreen element are painted: dialogs, toasts and tooltips follow the map.
document.addEventListener('fullscreenchange', () => { const host = document.fullscreenElement === $('#mapCard') ? $('#mapCard') : document.body; host.append($('#md'), $('#toasts'), tip); });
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
  const TLAB = TL.live ? { s: '5 min', m: '30 min', l: '2 h' } : { s: t('Courte'), m: t('Moyenne'), l: t('Longue') };
  $$('[data-trail]').forEach(b => { b.textContent = TLAB[b.dataset.trail]; b.title = TL.live ? t('Durée d\'affichage d\'un arc après l\'attaque') : t('Durée d\'affichage relative à la période rejouée'); });
  $('#mapTl')?.classList.toggle('replay', !TL.live);
}
function tlTick(now) {
  if (!TL.playing) return;
  if (tab !== 'map') { tlPause(); return; }              // page left: the replay waits where it was
  const dt = TL.last ? Math.min(now - TL.last, 100) : 16; TL.last = now;
  TL.cur += (TL.t1 - TL.t0) * dt / (30000 / (TL.spd || 1));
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
// While the thumb is dragged the slider keeps its own value; no blur, so the arrow keys can be pressed several times.
$('#tlPos').addEventListener('pointerdown', () => { TL.drag = true; });
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { TL.drag = false; });
TL.spd = [0.5, 1, 2, 4].includes(+ls.get('tlSpd', '1')) ? +ls.get('tlSpd', '1') : 1;
setMapMode(MAP.mode); syncMapChips();
TL.trail = TL_TRAILS[ls.get('tlTrail', 'm')] ? ls.get('tlTrail', 'm') : 'm';
const paintTrail = () => $$('[data-trail]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.trail === TL.trail)));
paintTrail();
document.addEventListener('click', e => { const b = e.target.closest('[data-trail]'); if (!b) return; TL.trail = b.dataset.trail; ls.set('tlTrail', TL.trail); paintTrail(); tlDraw(false); });
// Survol de la barre : date et nombre d'alertes à cet endroit.
$('#tlTrack').addEventListener('pointermove', e => {
  const r = e.currentTarget.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), h = $('#tlTrack .tl-hover');
  if (!TL.bins) return;
  const i = Math.min(TL_BINS - 1, Math.floor(f * TL_BINS)), tm = TL.t0 + f * (TL.t1 - TL.t0);
  h.classList.remove('hide'); h.style.left = (f * 100) + '%'; h.classList.toggle('flip', f > .82); h.classList.toggle('flipl', f < .12);
  h.querySelector('.tl-hb').innerHTML = `${esc(dtEdge(tm))} · <b>${fmt(TL.bins[i])}</b> ${tPlural(TL.bins[i], 'alerte', 'alertes')}`;
});
$('#tlTrack').addEventListener('pointerleave', () => $('#tlTrack .tl-hover').classList.add('hide'));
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
LOADERS.al = { ttl: 30000, errorTarget: '#alc', fetch: signal => api('GET', '/api/allowlists', undefined, { signal }), skeleton() { $('#alc').innerHTML = `<div class="c empty">${t('Chargement…')}</div>`; }, render() {
  const AL = this.data, sv = $('#als').value;
  $('#als').innerHTML = AL.lists.map(l => `<option>${esc(l.name)}</option>`).join('') || '<option>home-ddns</option>';
  if (AL.lists.some(l => l.name === sv)) $('#als').value = sv;
  $('#alc').innerHTML = (AL.docker ? '' : `<div class="alert-warn">${t('Socket Docker introuvable : lecture seule (voir docker-compose.yml).')}</div>`) + AL.lists.map(l => `<div class="c"><h3 class="al-h">${esc(l.name)} <span class="tx-muted" style="font-weight:400">${esc(l.description)}</span> <span class="badge ok">${l.items.length}</span><button class="red xs w ml-auto" data-aldel="${esc(l.name)}" data-n="${l.items.length}">${ICO.trash} ${t('Supprimer la liste')}</button></h3>
    <div class="tw"><table><tr><th>${t('Valeur')}</th><th>${t('Description')}</th><th>${t('Expire')}</th><th>${t('Ajouté')}</th><th></th></tr>${l.items.map(i => `<tr><td><code>${esc(i.value)}</code></td><td>${esc(i.description || '-')}</td><td>${i.expiration && !String(i.expiration).startsWith('0001') ? fd(i.expiration) : t('Jamais')}</td><td>${fd(i.created_at)}</td><td class="n"><button class="red xs w" data-alrm="${esc(l.name)}|${esc(i.value)}">${t('Retirer')}</button></td></tr>`).join('') || `<tr class="empty-row"><td colspan="5">${t('Aucune donnée')}</td></tr>`}</table></div></div>`).join('');
  $('#ddt').innerHTML = `<tr><th>${t('Domaine')}</th><th>${t('Liste')}</th><th>${t('IPs actuelles')}</th><th>${t('Dernière vérif.')}</th><th>${t('État')}</th><th></th></tr>` + (AL.ddns.map(e => `<tr><td>${esc(e.domain)}</td><td>${esc(e.list)}</td><td class="ip">${esc((e.ips || []).join(', '))}</td><td>${fd(e.checked)}</td><td>${okBadge(tr(e.error))}</td><td class="n"><button class="red xs w" data-ddel="${esc(e.list)}|${esc(e.domain)}">${t('Supprimer')}</button></td></tr>`).join('') || `<tr class="empty-row"><td colspan="6">${t('Aucune donnée')}</td></tr>`);
} };
const alAct = async (fn, btn) => { if (btn) btn.disabled = true; try { await fn(); toast(t('Action effectuée')); ensure('al', true); load(); } catch (e) { fail(e); } finally { if (btn) btn.disabled = false; } };
$('#alb').onclick = e => alAct(async () => { await api('POST', '/api/allowlists/add', { list: $('#als').value, value: $('#alv').value.trim(), description: $('#ald').value, expiration: $('#ale').value.trim() }); $('#alv').value = ''; }, e.currentTarget);
$('#alcf').onclick = async e => {
  const btn = e.currentTarget;
  if (!await confirmDlg({
    title: t('Autoriser les IP de Cloudflare ?'),
    body: esc(t('Les plages officielles IPv4 et IPv6 sont ajoutées à la liste « cloudflare » et les bans qui les touchent sont levés.')) +
      '<br><br><b>' + esc(t('À vérifier avant :')) + '</b> ' + esc(t('ton bouncer et tes logs doivent voir la vraie IP du visiteur (CF-Connecting-IP ou X-Forwarded-For), pas celle de Cloudflare. Sinon, CrowdSec ne bloquera plus personne sur ces sites.')),
    ok: t('Autoriser'),
  })) return;
  btn.disabled = true;
  try {
    const r = await api('POST', '/api/allowlists/cloudflare', undefined, { timeout: 300000 });
    toast(`${r.list} : ${r.added ? `${r.added} ${t('plages ajoutées')}` : t('déjà à jour')} (${r.total})${r.source === 'bundled' ? ' · ' + t('liste intégrée, Cloudflare injoignable') : ''}`);
    if (r.unbanErrors) toast(t('Certains bans n\'ont pas pu être levés (voir les logs du conteneur)'), 'err');
  } catch (x) { fail(x); }
  finally { btn.disabled = false; ensure('al', true); load(); }
};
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
  const ad = e.target.closest('[data-aldel]');
  if (ad) {
    const name = ad.dataset.aldel, dd2 = (LOADERS.al.data?.ddns || []).filter(x => x.list === name);
    if (await confirmDlg({ title: t('Supprimer cette allowlist ?'), body: esc(t('La liste et toutes ses entrées sont supprimées de CrowdSec : ces IP pourront de nouveau être bannies.')) + (dd2.length ? '<br>' + esc(t('Le suivi DDNS de cette liste est aussi arrêté :')) + ' <b>' + dd2.map(x => esc(x.domain)).join(', ') + '</b>' : ''), target: [[t('Liste'), name], [t('Entrées'), ad.dataset.n]], ok: t('Supprimer la liste'), danger: true }))
      alAct(() => api('POST', '/api/allowlists/delete', { name }));
    return;
  }
  const dd = e.target.closest('[data-ddel]');
  if (dd) { const [l, d] = dd.dataset.ddel.split('|'); if (await confirmDlg({ title: t('Arrêter le suivi DDNS ?'), target: [[t('Domaine'), d], [t('Liste'), l]], ok: t('Supprimer'), danger: true })) alAct(() => api('DELETE', '/api/ddns?list=' + encodeURIComponent(l) + '&domain=' + encodeURIComponent(d))); }
});

/* =====================================================================
   MÉTRIQUES (cache client + squelette immédiat)
   ===================================================================== */
LOADERS.mt = { ttl: 15000, errorTarget: '#mtc',
  // Period changed while the request was running: ask again, the answer would be for the previous one.
  async fetch(signal) { let h, d; do { h = $('#rg').value; d = await api('GET', '/api/metrics?hours=' + h, undefined, { signal }); } while (h !== $('#rg').value); return d; },
  skeleton() { $('#mtc').innerHTML = `<div class="grid k">${'<div class="c stat sk"><div class="sk-line"></div><div class="sk-line lg"></div></div>'.repeat(6)}</div><div class="c"><div class="sk-line" style="width:40%"></div><div class="sk-line lg" style="width:100%;height:120px"></div></div>`; },
  render() {
    const MT = this.data, sv = $('#mts').value;
    $('#mts').innerHTML = `<option value="">${t('Combiné')}</option>` + MT.sources.map(s => `<option>${esc(s.name)}</option>`).join('');
    $('#mts').value = MT.sources.some(s => s.name === sv) ? sv : '';
    renderMT();
  } };
$('#mts').onchange = () => renderMT();
const MTX = new Set();                   // tableaux de métriques dépliés
document.addEventListener('click', e => { const b = e.target.closest('[data-mtx]'); if (!b) return; const k = b.dataset.mtx; if (MTX.has(k)) MTX.delete(k); else MTX.add(k); renderMT(); });
function renderMT() {
  const MT = LOADERS.mt.data; if (!MT?.sources) return;
  if (!MT.sources.length) { $('#mtc').innerHTML = `<div class="c empty">${t('Aucune source. Définis METRICS_URLS dans docker-compose.yml.')}</div>`; return; }
  const sel = $('#mts').value, rows = MT.sources.filter(s => !s.error && (!sel || s.name === sel)).flatMap(s => s.samples.map(x => ({ ...x, src: s.name })));
  const byN = {}; for (const r of rows) (byN[r.n] ??= []).push(r);
  const by = (n, ks) => { const m = {}; (byN[n] || []).forEach(r => { const k = ks.map(q => (q === 'src' ? r.src : (r.l[q] || ''))).join('\u0001'); m[k] = (m[k] || 0) + r.v; }); return Object.entries(m).map(([k, v]) => [...k.split('\u0001'), v]); };
  const sum = n => (byN[n] || []).reduce((a, r) => a + r.v, 0), ix = (n, ks) => Object.fromEntries(by(n, ks).map(a => [a.slice(0, -1).join('|'), a[a.length - 1]]));
  const num = c => (Number.isFinite(c) && !Number.isInteger(c) ? c.toLocaleString(LOC(), { maximumFractionDigits: 1 }) : fmt(c));
  const cell = c => `<td${typeof c === 'number' ? ' class="n"' : ''}>${typeof c === 'number' ? num(c) : esc(c)}</td>`;
  /* Tableau : en vue combinée, les lignes sont regroupées par serveur (chacun garde ses lignes, au lieu d'un
     top 20 global où le serveur le plus bavard masquait les autres). 10 lignes par serveur, « Tout afficher » pour le reste. */
  const tb = (title, hd, r) => {
    const empty = `<tr class="empty-row"><td colspan="${hd.length}">${t('Aucune donnée')}</td></tr>`;
    const numCol = i => r.length > 0 && r.every(x => typeof x[i] === 'number');      // colonne de chiffres -> en-tête aligné à droite comme les valeurs
    const head = `<tr>${hd.map((h, i) => `<th${numCol(i) ? ' class="n"' : ''}>${t(h).replace(/\((µs|ms)\)/, '<span style="text-transform:none">($1)</span>')}</th>`).join('')}</tr>`;
    if (sel || hd[0] !== 'Source') {
      const key = title + '|' + (sel || '*'), all = MTX.has(key), more = r.length - 20;
      return `<div class="c"><h3>${t(title)}</h3><div class="tw"><table>${head}${(all ? r : r.slice(0, 20)).map(x => `<tr>${x.map(cell).join('')}</tr>`).join('') || empty}</table></div>${more > 0 ? `<button class="xs mt-more" data-mtx="${esc(key)}">${all ? t('Réduire') : t('Tout afficher') + ` (+${fmt(more)})`}</button>` : ''}</div>`;
    }
    const G = new Map(); for (const x of r) { const g = G.get(x[0]) || []; g.push(x); G.set(x[0], g); }
    const tot = g => g.reduce((s, x) => s + (typeof x[x.length - 1] === 'number' ? x[x.length - 1] : 0), 0);
    const groups = [...G.entries()].sort((a, b) => tot(b[1]) - tot(a[1]));
    const body = groups.map(([src, g]) => {
      const key = title + '|' + src, all = MTX.has(key), more = g.length - 10;
      return `<tr class="mt-grp"><td colspan="${hd.length}"><span class="badge ok">${esc(src)}</span> <span class="tx-muted">${fmt(g.length)} ${t('lignes')}</span>${more > 0 ? ` <button class="xs mt-more" data-mtx="${esc(key)}">${all ? t('Réduire') : t('Tout afficher') + ` (+${fmt(more)})`}</button>` : ''}</td></tr>`
        + (all ? g : g.slice(0, 10)).map(x => `<tr>${x.map(cell).join('')}</tr>`).join('');
    }).join('');
    return `<div class="c"><h3>${t(title)}${groups.length > 1 ? ` <span class="tx-muted mt-nsrc">· ${fmt(groups.length)} ${t('serveurs')}</span>` : ''}</h3><div class="tw"><table>${head}${body || empty}</table></div></div>`;
  };
  const ok = sum('cs_parser_hits_ok_total'), ko = sum('cs_parser_hits_ko_total'), read = sum('cs_parser_hits_total');
  const ptS = sum('cs_parsing_time_seconds_sum'), ptC = sum('cs_parsing_time_seconds_count');
  const mreq = by('cs_lapi_machine_requests_total', ['machine', 'method', 'route']), breq = by('cs_lapi_bouncer_requests_total', ['bouncer', 'method', 'route']);
  const posts = mreq.filter(r => r[1] === 'POST' && /\/v1\/alerts$/.test(r[2])).reduce((a, r) => a + r[3], 0), hbs = mreq.filter(r => /heartbeat/.test(r[2])).reduce((a, r) => a + r[3], 0);
  const kp = [
    ['Appels API des bouncers', sum('cs_lapi_bouncer_requests_total'), t('groupés par bouncer'), 'shield', 'blue'],
    ['Alertes envoyées par les machines', posts, `${fmt(mreq.reduce((a, r) => a + r[3], 0))} ${t('appels API')} · ${fmt(hbs)} heartbeats`, 'server', 'purple'],
    ['Requêtes AppSec', sum('cs_appsec_reqs_total'), `${fmt(sum('cs_appsec_block_total'))} ${t('bloquées')}`, 'gavel', 'red'],
    ['Hits whitelist', sum('cs_node_wl_hits_total'), `${fmt(sum('cs_node_wl_hits_ok_total'))} ${t('mis en liste blanche')}`, 'check', 'green'],
    ['Lignes de logs lues', read, `${fmt(ko)} ${t('non parsées')}`, 'activity', 'amber'],
    ['Parsées avec succès', ok + ko ? (ok / (ok + ko) * 100).toFixed(1) + ' %' : '-', ptC ? `${t('moyenne')} ${(ptS / ptC * 1000).toFixed(2)} ms` : '', 'check', 'green'],
    ['Décisions actives', sum('cs_active_decisions'), '', 'gavel', 'red'],
    ['Alertes', sum('cs_alerts'), '', 'alerts', 'amber'],
  ];
  const ver = MT.sources.map(s => s.error ? `<span class="badge err">${esc(s.name)}</span> <span class="tx-danger">${esc(s.error)}</span>` : `<span class="badge ok">${esc(s.name)}</span> <span class="tx-muted mono">${esc((s.samples.find(x => x.n === 'cs_info') || { l: {} }).l.version || 'OK')}</span>`).join(' &nbsp; ');
  const starts = MT.sources.filter(s => !s.error && (!sel || s.name === sel)).map(s => s.samples.find(x => x.n === 'process_start_time_seconds')?.v).filter(Boolean);
  const started = starts.length ? new Date(Math.min(...starts) * 1000) : null;
  const srt = a => a.sort((x, y) => y[y.length - 1] - x[x.length - 1]);
  // Composants de remédiation : appels par bouncer, mode (live / stream), réponses vides ou non.
  const bko = ix('cs_lapi_decisions_ko_total', ['bouncer']), bok = ix('cs_lapi_decisions_ok_total', ['bouncer']);
  const BN = new Map(); for (const [b, m, rt, v] of breq) { const x = BN.get(b) || { n: 0, routes: [] }; x.n += v; x.routes.push([m, rt, v]); BN.set(b, x); }
  const bCards = [...BN.entries()].sort((a, b) => b[1].n - a[1].n).map(([b, x]) => {
    const live = x.routes.some(r => /\/v1\/decisions$/.test(r[1])), stream = x.routes.some(r => /\/v1\/decisions\/stream/.test(r[1]));
    const mode = live && stream ? ['Mode mixte', 'warn'] : stream ? ['Mode stream', 'ok'] : live ? ['Mode live', 'ok'] : ['', ''];
    const e = bko[b] || 0, ne = bok[b] || 0, tot = e + ne;
    return `<div class="mt-card"><div class="mt-ch"><b>${esc(b)}</b>${mode[0] ? `<span class="badge ${mode[1]}">${t(mode[0])}</span>` : ''}<span class="mt-big">${fmt(x.n)}<small>${t('requêtes')}</small></span></div>
      ${tot ? `<div class="mt-bar"><i class="ok" style="width:${(e / tot * 100).toFixed(1)}%"></i><i class="warn" style="width:${(ne / tot * 100).toFixed(1)}%"></i></div><div class="mt-split"><div><b class="tx-ok">${fmt(e)}</b><small>${t('réponses vides')}</small></div><div><b class="tx-warn">${fmt(ne)}</b><small>${t('avec décisions')}</small></div></div>` : ''}
      <div class="mt-routes">${x.routes.sort((a, b) => b[2] - a[2]).map(([m, rt, v]) => `<div><code>${esc(m)}</code> <span class="mono">${esc(rt)}</span><b>${fmt(v)}</b></div>`).join('')}</div></div>`;
  }).join('') || `<div class="empty">${t('Aucune donnée')}</div>`;
  // Machines (log processors) : alertes envoyées, heartbeats, autres appels.
  const MN = new Map(); for (const [mc, m, rt, v] of mreq) { const x = MN.get(mc) || { posts: 0, hb: 0, other: 0, routes: [] }; if (m === 'POST' && /\/v1\/alerts$/.test(rt)) x.posts += v; else if (/heartbeat/.test(rt)) x.hb += v; else x.other += v; x.routes.push([m, rt, v]); MN.set(mc, x); }
  const mCards = [...MN.entries()].sort((a, b) => b[1].posts - a[1].posts || b[1].hb - a[1].hb).map(([mc, x]) => `<div class="mt-card"><div class="mt-ch"><b>${esc(mc)}</b><span class="mt-big">${fmt(x.posts)}<small>${t('alertes envoyées')}</small></span></div>
      <div class="mt-split three"><div><b class="tx-accent">${fmt(x.posts)}</b><small>${tPlural(x.posts, 'alerte', 'alertes')}</small></div><div><b class="tx-accent">${fmt(x.hb)}</b><small>heartbeats</small></div><div><b>${fmt(x.other)}</b><small>${t('autres appels')}</small></div></div>
      <div class="mt-routes">${x.routes.sort((a, b) => b[2] - a[2]).map(([m, rt, v]) => `<div><code>${esc(m)}</code> <span class="mono">${esc(rt)}</span><b>${fmt(v)}</b></div>`).join('')}</div></div>`).join('') || `<div class="empty">${t('Aucune donnée')}</div>`;
  // Lignes de logs : lues, parsées, non parsées, par serveur puis par fichier.
  const ok_ = ix('cs_parser_hits_ok_total', ['src', 'source', 'type']), ko_ = ix('cs_parser_hits_ko_total', ['src', 'source', 'type']);
  const pi = by('cs_parser_hits_total', ['src', 'source', 'type']).map(a => { const k = a.slice(0, 3).join('|'); return { src: a[0], file: a[1], ok: ok_[k] || 0, ko: ko_[k] || 0, read: a[3] }; });
  const PS = new Map(); for (const r of pi) { const g = PS.get(r.src) || []; g.push(r); PS.set(r.src, g); }
  const pbar = (o, k) => { const tt = o + k || 1; return `<div class="mt-bar sm" title="${fmt(o)} / ${fmt(o + k)}"><i class="ok" style="width:${(o / tt * 100).toFixed(1)}%"></i><i class="mu" style="width:${(k / tt * 100).toFixed(1)}%"></i></div>`; };
  const logs = [...PS.entries()].sort((a, b) => b[1].reduce((s, r) => s + r.read, 0) - a[1].reduce((s, r) => s + r.read, 0)).map(([src, g]) => {
    const R = g.reduce((s, r) => s + r.read, 0), O = g.reduce((s, r) => s + r.ok, 0), K = g.reduce((s, r) => s + r.ko, 0), key = 'logs|' + src, all = MTX.has(key), more = g.length - 8;
    return `<div class="mt-lg"><div class="mt-lgh"><span class="badge ok">${esc(src)}</span><span class="tx-muted">${fmt(g.length)} ${t('fichiers')}</span><span class="ml-auto mt-lgt"><b>${fmt(R)}</b> ${t('lues')} · <b class="tx-ok">${fmt(O)}</b> ${t('parsées')} · <b>${fmt(K)}</b> ${t('non parsées')}</span></div>${pbar(O, K)}
      <div class="tw"><table class="mt-lt"><tr><th>${t('Fichier')}</th><th class="n">${t('Lues')}</th><th class="n">${t('Parsées')}</th><th class="n">${t('Non parsées')}</th><th class="mt-pc">${t('% parsé')}</th></tr>${g.sort((a, b) => b.read - a.read).slice(0, all ? g.length : 8).map(r => `<tr><td><span class="mono trunc mt-file" title="${esc(r.file)}">${esc(r.file)}</span> <small class="tx-muted">${esc(r.type || '')}</small></td><td class="n">${fmt(r.read)}</td><td class="n tx-ok">${fmt(r.ok)}</td><td class="n">${fmt(r.ko)}</td><td class="mt-pc"><div class="mt-pcw">${pbar(r.ok, r.ko)}<span>${r.ok + r.ko ? (r.ok / (r.ok + r.ko) * 100).toFixed(1) : '0.0'} %</span></div></td></tr>`).join('')}</table></div>${more > 0 ? `<button class="xs mt-more" data-mtx="${esc(key)}">${all ? t('Réduire') : t('Tout afficher') + ` (+${fmt(more)})`}</button>` : ''}</div>`;
  }).join('') || `<div class="empty">${t('Aucune donnée')}</div>`;
  const cur = ix('cs_buckets', ['src', 'name']), ov = ix('cs_bucket_overflowed_total', ['src', 'name']), po = ix('cs_bucket_poured_total', ['src', 'name']), ex = ix('cs_bucket_underflowed_total', ['src', 'name']);
  const sc = by('cs_bucket_instantiation_total', ['src', 'name']).map(a => { const k = a[0] + '|' + a[1]; return [a[0], a[1], cur[k] || 0, a[2], ov[k] || 0, po[k] || 0, ex[k] || 0]; }).sort((x, y) => y[3] - x[3]);
  const lat = n => ix(n, ['src', 'method', 'endpoint']), lsum = lat('cs_lapi_request_duration_seconds_sum'), lc = lat('cs_lapi_request_duration_seconds_count');
  const la = Object.keys(lc).map(k => { const p = k.split('|'); return [p[0], p[1], p[2], lc[k], (lsum[k] || 0) / lc[k] * 1000]; }).sort((x, y) => y[3] - x[3]);
  const tsum = ix('cs_parsing_time_seconds_sum', ['src', 'source', 'type']), tc = ix('cs_parsing_time_seconds_count', ['src', 'source', 'type']);
  const pt = Object.keys(tc).map(k => { const p = k.split('|'); return [p[0], p[1], tc[k], (tsum[k] || 0) / tc[k] * 1e6]; }).sort((x, y) => y[2] - x[2]);
  const W = MT.win || {}, rgl = [...$('#rg').options].find(o => +o.value === W.hours)?.textContent || '';
  const mins = Math.max(1, Math.round((Date.now() - W.since) / 6e4)), cov = mins < 90 ? mins + ' min' : mins < 2880 ? Math.round(mins / 60) + ' h' : Math.round(mins / 1440) + ' ' + tPlural(Math.round(mins / 1440), 'jour', 'jours');
  const young = W.partial ? `<div class="alert-warn"><b>${t('Historique des compteurs')} : ${cov} / ${esc(rgl)}.</b> ${t('Les compteurs ci-dessous partent de zéro au premier relevé de l\'interface et se remplissent avec le temps. Pour le cumul depuis le démarrage de CrowdSec, choisis la période « Tout ».')}</div>` : '';
  const winTxt = !W.hours ? t('Les compteurs Prometheus sont cumulés depuis le démarrage de CrowdSec ; les jauges montrent l\'état actuel.')
    : W.none ? `${t('Période choisie')} : ${esc(rgl)}. ${t('L\'historique des compteurs commence : un premier instantané est pris quelques secondes après le démarrage de l\'interface, puis toutes les 5 minutes. En attendant, les valeurs sont cumulées depuis le démarrage de CrowdSec.')}`
    : `${t('Compteurs sur la période choisie')} (<b>${esc(rgl)}</b>) : ${t('depuis le')} ${esc(new Date(W.since).toLocaleString(DTL(), { dateStyle: 'short', timeStyle: 'short' }))}. ${t('Les jauges (décisions actives, scénarios en cours) montrent l\'état actuel.')}`;
  $('#mtc').innerHTML = `<div class="c mt-info"><span class="kpi-icon blue">${ICO.metrics}</span><div class="mt-it"><p>${winTxt}</p><div class="mt-vers">${ver}</div></div>${started ? `<div class="mt-pill"><small>${t('Démarré')}</small><b class="mono">${esc(started.toLocaleString(DTL(), { dateStyle: 'short', timeStyle: 'short' }))}</b></div>` : ''}</div>${young}
    <div class="grid mt-kpis">${kp.map(([l, v, sub, ic, cl]) => `<div class="c kpi"><div class="kpi-icon ${cl}">${ICO[ic] || ''}</div><div><div class="kpi-label">${t(l)}</div><div class="kpi-value">${typeof v === 'number' ? fmt(v) : v}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ''}</div></div>`).join('')}</div>
    <div class="mt-two">
      <div class="c"><h3>${ICO.shield} ${t('Composants de remédiation')}</h3><p class="help">${t('Appels des bouncers au LAPI, regroupés par nom, avec le mode de l\'API des décisions et les routes appelées.')}</p><div class="mt-cards">${bCards}</div><p class="alert-info mt-note">${t('Ce sont des compteurs de l\'API LAPI. Le trafic réellement bloqué par chaque bouncer est dans Security Engines → Efficacité des bouncers.')}</p></div>
      <div class="c"><h3>${ICO.server} ${t('Log processors (machines)')}</h3><p class="help">${t('Activité des machines : les alertes envoyées sont le signal principal, les heartbeats sont montrés à part.')}</p><div class="mt-cards">${mCards}</div></div>
    </div>
    <div class="c"><h3>${ICO.activity} ${t('Lignes de logs lues et parsées')}</h3><p class="help">${t('Lues : lignes reçues par les parsers. Parsées : reconnues par un parser. Non parsées : aucune règle ne correspond ; c\'est normal pour les lignes sans intérêt (requêtes ordinaires, messages d\'information).')}</p>${logs}</div>`
    + tb('Scénarios', ['Source', 'Scénario', 'Actuel', 'Instanciés', 'Overflow', 'Versés', 'Expirés'], sc)
    + tb('Latence LAPI', ['Source', 'Méthode', 'Endpoint', 'Requêtes', 'Moy. (ms)'], la.map(r => [r[0], r[1], r[2], r[3], +r[4].toFixed(1)]))
    + tb('Temps de parsing', ['Source', 'Fichier', 'Événements', 'Moy. (µs)'], pt.map(r => [r[0], r[1], r[2], +r[3].toFixed(1)]));
}

/* =====================================================================
   STATISTIQUES HISTORIQUES
   ===================================================================== */
LOADERS.hs = { ttl: 60000, errorTarget: '#hc', fetch: signal => api('GET', '/api/history', undefined, { signal }), skeleton() { $('#hc').innerHTML = `<div class="c empty">${t('Chargement…')}</div>`; }, render: () => renderHS() };
$('#hr').onchange = () => { renderHS(); syncHashSoon(); };
let STACK_N = 0;                          // identifiants de dégradés uniques (un SVG masqué casse les url(#id) partagés)
/* Graphique en barres empilées par catégorie (style Console), réutilisable : cols = [{ v: {catégorie: n}, tip, xl }]. */
function stackChart(el, cols, { H = 240, aria = '', unit = 'alertes' } = {}) {
  if (!el) return;
  const cats = Object.keys(COL), N = cols.length;
  const stacks = cols.map(c => cats.map(k => c.v[k] || 0)), sums = stacks.map(s => s.reduce((a, b) => a + b, 0));
  if (!sums.some(Boolean)) { el.innerHTML = `<div class="empty act-empty">${t('Aucune donnée')}</div>`; return; }
  const raw = Math.max(1, ...sums), p10 = 10 ** Math.floor(Math.log10(raw)), top = Math.ceil(Math.ceil(raw / (p10 / 2)) * (p10 / 2) / 2) * 2;   // even: the middle mark is a whole number
  const W = Math.max(320, Math.round(el.clientWidth || 900)), L = 52, R = 12, T = 14, Bm = 28, cw = (W - L - R) / N, bw = Math.max(2, Math.min(cw * (N > 60 ? .8 : .72), 90));
  const y = v => T + (H - T - Bm) * (1 - v / top), every = Math.max(1, Math.ceil(N / Math.floor((W - L) / 72)));
  const gid = 'scg' + (++STACK_N) + '_';
  let svg = `<svg class="act-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc(aria)}"><defs>${cats.map((c, k) => `<linearGradient id="${gid}${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${COL[c]}" stop-opacity=".85"/><stop offset="1" stop-color="${COL[c]}" stop-opacity=".85"/></linearGradient>`).join('')}</defs>`;
  for (const v of [0, top / 2, top]) svg += `<line class="act-grid${v ? '' : ' base'}" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="act-yl" x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${kfmtAxis(v)}</text>`;
  stacks.forEach((s, i) => {
    const x = L + i * cw + (cw - bw) / 2; let acc = 0; const last = s.findLastIndex(z => z);
    svg += `<g class="act-col" data-i="${i}">`;
    s.forEach((v, k) => { if (!v) return; const y1 = y(acc + v), y0 = y(acc); acc += v; svg += `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, y0 - y1).toFixed(1)}" fill="url(#${gid}${k})"${k === last ? ' rx="2"' : ''}/>`; });
    svg += `<rect class="act-hit" x="${(L + i * cw).toFixed(1)}" y="${T}" width="${cw.toFixed(1)}" height="${H - T - Bm}"/></g>`;
    if (i % every === 0 && cols[i].xl) svg += `<text class="act-xl" x="${(L + i * cw + cw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(cols[i].xl)}</text>`;
  });
  el.innerHTML = svg + '</svg>';
  el.onpointermove = e => {
    const c = e.target.closest('.act-col'); el.querySelectorAll('.act-col.hl').forEach(x => x !== c && x.classList.remove('hl'));
    if (!c) { hideTip(); return; }
    c.classList.add('hl'); const i = +c.dataset.i, s = stacks[i];
    showTip(`<small>${esc(cols[i].tip)}</small><b>${fmt(sums[i])}</b> ${esc(unit === 'alertes' ? tPlural(sums[i], 'alerte', 'alertes') : t(unit))}` + cats.map((k, j) => s[j] ? `<small class="tip-row"><span class="act-dot" style="background:${COL[k]}"></span>${esc(k)} <b>${fmt(s[j])}</b></small>` : '').join(''), e.clientX, e.clientY);
  };
  el.onpointerleave = () => { el.querySelectorAll('.act-col.hl').forEach(x => x.classList.remove('hl')); hideTip(); };
}
const legendRows = (totals, xf) => { const all = Object.values(totals).reduce((a, b) => a + b, 0) || 1; return Object.entries(totals).filter(e => e[1]).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<${xf ? `button data-xf="${esc(xf(c))}"` : 'div'} class="act-leg"><span class="act-dot" style="background:${COL[c] || '#94a3b8'}"></span><span class="act-ln">${esc(c)}</span><b>${kfmt(n)}</b><span class="act-pc">${(n / all * 100).toFixed(1)}%</span></${xf ? 'button' : 'div'}>`).join(''); };

/* Statistiques longue durée : agrégats journaliers persistés (12 mois par défaut). */
const dayKey = ms => new Date(ms).toISOString().slice(0, 10);
function aggDays(DH, ks) {
  const o = { n: 0, dec: 0, ips: {}, sc: {}, cn: {}, as: {}, m: {}, tg: {}, uri: {}, d: {}, h: new Array(24).fill(0), days: 0 };
  for (const k of ks) {
    const d = DH[k]; if (!d) continue; o.days++;
    o.n += d.n; o.dec += d.dec;
    for (const f of ['sc', 'cn', 'as', 'm', 'tg', 'uri']) for (const x in d[f] || {}) o[f][x] = (o[f][x] || 0) + d[f][x];
    for (const x in d.ips) { o.ips[x] = (o.ips[x] || 0) + d.ips[x]; (o.d[x] = o.d[x] || new Set()).add(k); }
    if (Array.isArray(d.h)) d.h.forEach((v, i) => { o.h[i] += v || 0; });
  }
  return o;
}
let HS_COLS = null;
const hsDraw = () => { if (HS_COLS) stackChart($('#hsChart'), HS_COLS, { aria: t('Activité') }); };
function renderHS() {
  const DH = LOADERS.hs.data?.days || {};
  const N = +$('#hr').value, now = Date.now(), keys = (n, off = 0) => [...Array(n)].map((_, i) => dayKey(now - (off + n - 1 - i) * 864e5));
  const cur = keys(N), prev = keys(N, N);
  const C = aggDays(DH, cur), P = aggDays(DH, prev), Ln = o => Object.keys(o).length;
  const first = Object.keys(DH).sort()[0];
  // A comparison only means something if the whole previous period was collected.
  const covered = ks => !!first && first <= ks[0], short = `<span>${t('Historique trop court pour comparer')}</span>`;
  const pc = (a, b) => (a === b ? '<span class="delta">=</span>' : !b ? `<span class="delta up">▲ ${t('nouveau')}</span>`
    : `<span class="delta ${a > b ? 'up' : 'down'}">${a > b ? '▲' : '▼'} ${a >= b * 10 ? '× ' + fmt(a / b) : Math.abs((a - b) / b * 100).toFixed(0) + ' %'}</span>`);
  const kp = [['Alertes', C.n, P.n], ['IPs uniques', Ln(C.ips), Ln(P.ips)], [T('Pays', 'Countries'), Ln(C.cn), Ln(P.cn)], ['Scénarios', Ln(C.sc), Ln(P.sc)]];
  const top10 = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const rec = Object.entries(C.d).filter(([, s]) => s.size >= 3).map(([ip, s]) => [ip, s.size]).sort((a, b) => b[1] - a[1]).slice(0, 10), quiet = Object.keys(P.m).filter(m => !C.m[m]).map(m => [m, P.m[m]]);
  const newIps = Object.entries(C.ips).filter(([ip]) => !P.ips[ip]).sort((a, b) => b[1] - a[1]).slice(0, 10);
  // Comparaisons fixes : 7 j, 30 j, mois en cours (même nombre de jours que le mois précédent).
  // Days are stored in UTC; the previous month can be shorter (31 March -> 28 or 29 days).
  const today = new Date(now), Y = today.getUTCFullYear(), Mo = today.getUTCMonth(), dom = today.getUTCDate();
  const mStart = Date.UTC(Y, Mo, 1), pmStart = Date.UTC(Y, Mo - 1, 1), pmDays = Math.min(dom, new Date(Date.UTC(Y, Mo, 0)).getUTCDate());
  const span = (a, n) => [...Array(n)].map((_, i) => dayKey(a + i * 864e5));
  const cmp = [['7 derniers jours', keys(7), keys(7, 7), '7 j précédents'], ['30 derniers jours', keys(30), keys(30, 30), '30 j précédents'], ['Ce mois-ci', span(mStart, dom), span(pmStart, pmDays), 'même période le mois dernier']]
    .map(([l, a, b, lb]) => { const A = aggDays(DH, a), B = aggDays(DH, b), ok = covered(b); return `<div class="c stat hs-cmp"><div class="kpi-label">${t(l)}</div><div class="kpi-value">${fmt(A.n)} <small>${tPlural(A.n, 'alerte', 'alertes')}</small></div><div class="stat-foot">${ok ? `${pc(A.n, B.n)} <span>${t('vs')} ${t(lb)} (${fmt(B.n)})</span>` : short}</div><div class="stat-foot"><span>${fmt(Ln(A.ips))} ${t('IPs uniques')}</span> ${ok ? pc(Ln(A.ips), Ln(B.ips)) : ''}</div></div>`; }).join('');
  // Graphique : par jour jusqu'à 90 j, par semaine (lundi) au-delà.
  const weekly = N > 90, cols = [], catTot = {};
  const addSc = (v, d) => { for (const sc in d?.sc || {}) { const c = cat(sc); v[c] = (v[c] || 0) + d.sc[sc]; catTot[c] = (catTot[c] || 0) + d.sc[sc]; } };
  if (!weekly) cur.forEach(k => { const v = {}; addSc(v, DH[k]); cols.push({ v, tip: new Date(k + 'T12:00:00Z').toLocaleDateString(DTL(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), xl: new Date(k + 'T12:00:00Z').toLocaleDateString(DTL(), { day: '2-digit', month: 'short' }) }); });
  else {
    const W = new Map();
    cur.forEach(k => { const d = new Date(k + 'T12:00:00Z'), wd = (d.getUTCDay() + 6) % 7, mon = dayKey(d.getTime() - wd * 864e5); const v = W.get(mon) || {}; addSc(v, DH[k]); W.set(mon, v); });
    for (const [mon, v] of W) { const d = new Date(mon + 'T12:00:00Z'); cols.push({ v, tip: t('Semaine du') + ' ' + d.toLocaleDateString(DTL(), { day: 'numeric', month: 'long', year: 'numeric' }), xl: d.toLocaleDateString(DTL(), { day: '2-digit', month: 'short' }) }); }
  }
  // Heures (UTC stockées -> heure locale du navigateur).
  const off = -new Date().getTimezoneOffset() / 60, hl = new Array(24).fill(0); C.h.forEach((v, i) => { hl[((i + Math.round(off)) % 24 + 24) % 24] += v; });
  // Résumé mensuel (12 derniers mois disponibles).
  const months = new Map();
  for (const k of Object.keys(DH).sort()) { const m = k.slice(0, 7), x = months.get(m) || []; x.push(k); months.set(m, x); }
  const mrows = [...months.entries()].slice(-12).reverse().map(([m, ks]) => { const A = aggDays(DH, ks), tsc = top10(A.sc)[0], tcn = top10(A.cn)[0], ttg = top10(A.tg)[0]; return `<tr><td>${esc(new Date(m + '-15T12:00:00Z').toLocaleDateString(DTL(), { month: 'long', year: 'numeric' }))}</td><td class="n">${fmt(A.n)}</td><td class="n">${fmt(Ln(A.ips))}</td><td class="n">${fmt(Ln(A.cn))}</td><td>${tsc ? esc(tsc[0]) : '-'}</td><td>${tcn ? cc(tcn[0]) : '-'}</td><td>${ttg ? esc(ttg[0]) : '-'}</td></tr>`; }).join('');
  $('#hc').innerHTML = `<div class="grid k">${kp.map(([l, a, b]) => `<div class="c stat"><div class="kpi-label">${t(l)}</div><div class="kpi-value">${fmt(a)}</div><div class="stat-foot">${covered(prev) ? `${pc(a, b)} <span>${t('vs période préc.')}</span>` : short}</div></div>`).join('')}
    <div class="c stat"><div class="kpi-label">${t('Couverture')}</div><div class="kpi-value">${C.n ? Math.round(C.dec / C.n * 100) : 0} %</div><div class="stat-foot">${fmt(C.n - C.dec)} ${t('alertes sans décision')}</div></div></div>
    <div class="grid g3 hs-cmps">${cmp}</div>
    <div class="c flush act-card"><div class="card-head hs-head"><h3>${t(weekly ? 'Activité par semaine' : 'Activité par jour')}</h3><span class="tx-muted ml-auto">${first ? t('Données depuis le') + ' ' + esc(new Date(first + 'T12:00:00Z').toLocaleDateString(DTL(), { dateStyle: 'long' })) : ''}</span></div><div id="hsChart" class="act-body"></div><div class="act-legend">${legendRows(catTot, c => 'alr|category=' + qv(c))}</div></div>
    <div class="c"><h3>${t('Heures d\'activité')} <span class="tx-muted hs-sub">(${t('heure locale')})</span></h3><div class="hs-hours">${hl.map((v, i) => { const mx = Math.max(1, ...hl); return `<div class="hs-h" title="${String(i).padStart(2, '0')}:00 · ${fmt(v)} ${tPlural(v, 'alerte', 'alertes')}"><i style="height:${Math.max(v ? 6 : 2, v / mx * 100).toFixed(0)}%;opacity:${(.35 + .65 * v / mx).toFixed(2)}"></i><small>${i % 3 ? '' : String(i).padStart(2, '0')}</small></div>`; }).join('')}</div>${C.h.some(Boolean) || !C.n ? '' : `<p class="help">${t('Les heures sont collectées depuis la version 3.5.')}</p>`}</div>
    <div class="grid g2">${list('Top IPs', top10(C.ips), { ban: true, fmt: k => `<span class="ip">${esc(k)}</span>` })}${list('Récidivistes (≥ 3 jours)', rec, { ban: true, fmt: k => `<span class="ip">${esc(k)}</span>` })}${covered(prev) ? list('Nouvelles IPs (absentes de la période préc.)', newIps, { ban: true, fmt: k => `<span class="ip">${esc(k)}</span>` }) : ''}${list('Top cibles', top10(C.tg), { xf: k => 'sites|' + k })}${list('Chemins les plus visés', top10(C.uri), { fmt: k => `<code>${esc(k)}</code>` })}${list('Top scénarios', top10(C.sc))}${list('Top pays', top10(C.cn), { fmt: cc })}${list('Top AS', top10(C.as))}${list('Top machines', top10(C.m))}${list('Machines silencieuses (actives période préc.)', quiet)}</div>
    <div class="c"><h3>${t('Résumé mensuel')}</h3><div class="tw"><table><tr><th>${t('Mois')}</th><th class="n">${t('Alertes')}</th><th class="n">${t('IPs uniques')}</th><th class="n">${t('Pays')}</th><th>${t('Top scénario')}</th><th>${t('Top pays')}</th><th>${t('Top cible')}</th></tr>${mrows || `<tr class="empty-row"><td colspan="7">${t('Aucune donnée')}</td></tr>`}</table></div></div>`;
  syncHashSoon();
  HS_COLS = cols; hsDraw();
}

/* =====================================================================
   NOTIFICATIONS
   ===================================================================== */
const RULE_LBL = { 'alert-threshold': 'Seuil d\'alertes', 'alert-spike': 'Pic d\'alertes', 'new-alert': 'Nouvelle alerte', 'ip-ban': 'Nouveau ban', 'new-cve': 'Nouveau CVE', 'lapi-availability': 'Disponibilité LAPI' };
LOADERS.nf = { ttl: 20000, fetch: signal => api('GET', '/api/notif', undefined, { signal }), render: () => renderNF() };
const nfo = async (b, okMsg) => { try { await api('POST', '/api/notif', b); LOADERS.nf.data = await api('GET', '/api/notif'); LOADERS.nf.at = Date.now(); renderNF(); if (okMsg) toast(okMsg); return true; } catch (e) { fail(e); return false; } };
function renderNF() {
  const N = LOADERS.nf.data; if (!N) return;
  const ch = $('#nrc').value;
  $('#nrc').innerHTML = N.channels.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  if (N.channels.some(c => c.id === ch)) $('#nrc').value = ch;
  $('#nct').innerHTML = `<tr><th>${t('Nom')}</th><th>${t('Type')}</th><th>URL</th><th>${t('Token')}</th><th>${t('En-têtes')}</th><th></th></tr>` + (N.channels.map(c => `<tr><td>${esc(c.name)}</td><td><span class="badge ok">${esc(c.type)}</span></td><td class="ip">${esc(c.url)}</td><td>${c.k ? '••••' : '-'}</td><td class="ip">${esc(Object.keys(c.headers || {}).join(', ') || '-')}</td><td class="n"><span class="row-actions"><button class="xs w" data-nt="${esc(c.id)}">${t('Tester')}</button><button class="red xs w" data-ndc="${esc(c.id)}|${esc(c.name)}" aria-label="${t('Supprimer')}">✕</button></span></td></tr>`).join('') || `<tr class="empty-row"><td colspan="6">${t('Aucune donnée')}</td></tr>`);
  $('#nrt').innerHTML = `<tr><th>${t('Nom')}</th><th>${t('Type')}</th><th>${t('Canal')}</th><th>${t('Fenêtre / seuil')}</th><th>${t('Filtre')}</th><th></th></tr>` + (N.rules.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(t(RULE_LBL[r.type] || r.type))}</td><td>${esc((N.channels.find(c => c.id === r.channel) || {}).name)}</td><td>${esc(r.window)} min / ${esc(r.threshold)}</td><td>${esc(r.scenario || '-')}</td><td class="n"><span class="row-actions"><button class="xs w${r.enabled ? ' on' : ''}" data-ntg="${esc(r.id)}" aria-pressed="${r.enabled}">${t(r.enabled ? 'Actif' : 'Inactif')}</button><button class="red xs w" data-ndr="${esc(r.id)}|${esc(r.name)}" aria-label="${t('Supprimer')}">✕</button></span></td></tr>`).join('') || `<tr class="empty-row"><td colspan="6">${t('Aucune donnée')}</td></tr>`);
  renderNLog();
}
function renderNLog() {
  const N = LOADERS.nf.data; if (!N) return;
  const q = $('#nlq').value.trim().toLowerCase(), st = $('#nls').value;
  const L = N.log.filter(l => (!st || l.st === st) && (!q || [l.rule, l.title, l.er].join(' ').toLowerCase().includes(q)));
  $('#nlg').innerHTML = `<tr><th>${t('Date')}</th><th>${t('Règle')}</th><th>${t('Titre')}</th><th>${t('État')}</th></tr>` + (L.slice(0, 100).map(l => `<tr><td>${fd(l.t)}</td><td>${esc(l.rule)}</td><td>${esc(l.title)}</td><td>${l.st === 'ok' ? '<span class="badge ok">ok</span>' : `<span class="badge err">${esc(t(l.st))}</span> <span class="tx-muted">${esc(tr(l.er))}</span>`}</td></tr>`).join('') || `<tr class="empty-row"><td colspan="4">${t('Aucune donnée')}</td></tr>`);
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
LOADERS.bl = { ttl: 5000, errorTarget: '#blc', fetch: signal => api('GET', '/api/blocklists', undefined, { signal }), render() { renderBL(); clearTimeout(blT); if ((this.data.running || this.data.estRunning) && tab === 'bl') blT = setTimeout(() => ensure('bl', true), 2500); } };
const blo = async (b, okMsg) => { try { await api('POST', '/api/blocklists', b); if (b.op === 'cfg') BL_SAVED = BL_CFG; else if (b.op === 'aipdb') BL_SAVED = BL_AIP; if (okMsg) toast(okMsg); ensure('bl', true); if (!['cfg', 'aipdb', 'estimate'].includes(b.op)) load(); return true; } catch (e) { fail(e); return false; } };
/*
 * The form is rebuilt at every refresh (every 2.5 s during an import or an estimate): fields the user has changed
 * keep their value and focus. BL_SAVED: fields just saved, which take the server's value again with the next data.
 */
const BL_CFG = ['ble', 'bld', 'bli', 'blm', 'bln'], BL_AIP = ['aipk', 'aipc', 'aipl', 'aipe'];
let BL_SEEN = null, BL_SAVED = [];
const blChanged = el => (el.type === 'checkbox' ? el.checked !== el.defaultChecked : el.tagName === 'SELECT' ? !el.selectedOptions[0]?.defaultSelected && el.selectedIndex > 0 || [...el.options].some(o => o.defaultSelected && !o.selected) : el.value !== el.defaultValue);
function blDraft() {
  if (BL_SEEN !== LOADERS.bl.data) { BL_SEEN = LOADERS.bl.data; for (const id of BL_SAVED) $('#' + id)?.setAttribute('data-saved', ''); BL_SAVED = []; }
  const els = [...BL_CFG, ...BL_AIP].map(id => $('#' + id)).filter(Boolean), vals = els.filter(el => !el.hasAttribute('data-saved') && blChanged(el)).map(el => [el.id, el.type === 'checkbox' ? el.checked : el.value]);
  const f = document.activeElement, fid = els.includes(f) ? f.id : '';
  let sel = null; if (fid) try { sel = [f.selectionStart, f.selectionEnd]; } catch {}
  return () => {
    for (const [id, v] of vals) { const el = $('#' + id); if (!el || el.disabled) continue; if (el.type === 'checkbox') el.checked = v; else if (el.tagName !== 'SELECT' || [...el.options].some(o => o.value === v)) el.value = v; }
    if (fid) { const el = $('#' + fid); el?.focus({ preventScroll: true }); if (sel?.[0] != null) try { el.setSelectionRange(...sel); } catch {} }
  };
}
function renderBL() {
  const BL = LOADERS.bl.data; if (!BL) return;
  const restore = blDraft();
  const c = BL.cfg, l = BL.last, p = BL.progress;
  const errs = l?.exErr ? ` · <span class="tx-danger">${esc(tr(l.exErr))}</span>` : '';
  $('#blc').innerHTML = `<div class="card-head"><h3>${t('Import de blocklists')}</h3><span class="tx-muted" style="font-size:12.5px">${BL.feeds.length} ${t('flux')} · ${t('dédoublonnage, allowlists respectées')}</span></div>
    <fieldset class="w" style="border:0;padding:0;margin:0"><div class="toolbar">
      <label class="check"><input type="checkbox" id="ble" ${c.enabled ? 'checked' : ''}> ${t('Import automatique')}</label>
      <select id="blp" class="sr-only" tabindex="-1" aria-hidden="true">${['low', 'standard', 'high', 'maximum', 'embedded', 'server', 'max'].map(x => `<option ${x === c.preset ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <div class="field"><label for="bld">${t('Durée')}</label><input id="bld" value="${esc(c.duration)}" class="w-sm" list="durList"></div>
      <div class="field"><label for="bli">${t('Intervalle (min)')}</label><input id="bli" value="${c.interval}" class="w-sm" inputmode="numeric" type="number" min="5" max="1440"></div>
      <div class="field"><label for="blm">${t('Max IPs')}</label><input id="blm" value="${c.max}" class="w-sm" inputmode="numeric" type="number" min="0" title="${t('0 = illimité (embedded : 15000)')}"></div>
      <div class="field"><label for="bln">${t('Notif')}</label><select id="bln"><option value="">${t('aucune')}</option>${BL.channels.map(x => `<option value="${esc(x.id)}" ${x.id === c.channel ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
    </div>
    ${blLevels(BL)}
    <div class="toolbar"><button id="bls">${t('Enregistrer')}</button><button id="blr" class="on" ${BL.running ? 'disabled' : ''}>${t('Importer maintenant')}</button><button id="bly" ${BL.running ? 'disabled' : ''}>${t('Simulation')}</button><button id="blx" class="red ml-auto">${t('Purger les IPs importées')}</button></div></fieldset>
    ${p ? `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.done}"><span style="width:${p.total ? p.done / p.total * 100 : 0}%"></span></div><div class="note">${t('Import en cours…')} ${p.done}/${p.total} · ${fmt(p.pushed)} ${t('envoyées')}${p.current.length ? ' · ' + esc(p.current.join(', ')) : ''}</div>`
      : `<div class="note">${l ? `${t('Dernier')} : ${fd(l.at)}${l.dry ? ' (simulation)' : ''} - ${l.uniq != null ? `${fmt(l.uniq)} ${t('IPs uniques')}, ` : ''}${fmt(l.pushed)} ${t('envoyées')}, ${fmt(l.skipped)} ${t('ignorées')}, ${fmt(l.errors)} ${t('erreurs')}, ${Math.round(l.dur / 1000)} s` : t('Aucun import')} · ${fmt(BL.total)} ${t('IPs suivies')} · ${t('prochain')} : ${c.enabled && BL.next > 1 ? fd(BL.next) : '-'}${BL.bouncerKey ? '' : ` · <span class="tx-danger">${t('dédoublonnage LAPI inactif (LAPI_BOUNCER_KEY)')}</span>`}${errs}</div>`}
    ${blAipdb(BL)}`;
  renderBLFeeds();
  blAipdbBind(BL); restore();
  $('#bls').onclick = () => blo({ op: 'cfg', enabled: $('#ble').checked, preset: $('#blp').value, duration: $('#bld').value.trim(), interval: $('#bli').value, max: $('#blm').value, channel: $('#bln').value }, t('Enregistré'));
  $('#blr').onclick = async () => { if (await confirmDlg({ title: t('Lancer l\'import maintenant ?'), target: [[t('Niveau'), t(BL_LV[c.preset]?.[0] || c.preset)], [t('Durée'), c.duration], [t('Flux'), BL.feeds.filter(f => f.on).length + ' / ' + BL.feeds.length]], ok: t('Lancer') })) blo({ op: 'run' }, t('Import lancé')); };
  $('#bly').onclick = () => blo({ op: 'run', dry: true }, t('Import lancé'));
  $('#blx').onclick = async () => { if (await confirmDlg({ title: t('Supprimer toutes les décisions importées (origine blocklist-import) ?'), target: [[t('IPs suivies'), fmt(BL.total)]], ok: t('Purger'), danger: true })) blo({ op: 'purge' }, t('Action effectuée')); };
}
/* AbuseIPDB en API directe : clé du compte, confiance minimale, limite, fréquence de téléchargement. */
function blAipdb(BL) {
  const a = BL.aipdb; if (!a) return '';
  const st = a.configured ? `${a.at ? `${fmt(a.n)} IPs · ${t('téléchargée')} ${fd(a.at)}` : t('pas encore téléchargée')} · ${t('appels aujourd\'hui')} : ${a.calls}${a.err ? ` · <span class="tx-danger">${esc(tr(a.err))}</span>` : ''}` : t('Aucune clé configurée.');
  return `<details class="bl-aip w"><summary><b>AbuseIPDB · ${t('API directe')}</b> ${a.configured ? `<span class="badge ok">${t('active')}</span>` : `<span class="badge">${t('optionnel')}</span>`}</summary>
    <p class="help">${t('Liste noire officielle d\'AbuseIPDB, plus fraîche et filtrée par score de confiance (le flux « AbuseIPDB » public est un miroir). Clé gratuite sur abuseipdb.com → Account → API. Le plan gratuit permet 5 téléchargements par jour et 10 000 IPs : la liste est gardée en cache entre deux imports. Une fois la clé ajoutée, le flux « AbuseIPDB (API directe) » est actif à tous les niveaux.')}</p>
    <div class="toolbar">
      <div class="field"><label for="aipk">${t('Clé API')}</label><input id="aipk" type="password" autocomplete="off" class="aip-key" ${a.fromEnv ? `disabled placeholder="${esc(t('Définie par ABUSEIPDB_API_KEY'))}"` : `placeholder="${a.configured ? '********' : t('clé AbuseIPDB')}"`}></div>
      <div class="field"><label for="aipc">${t('Confiance min. (%)')}</label><input id="aipc" type="number" min="25" max="100" class="w-sm" value="${a.conf}"></div>
      <div class="field"><label for="aipl">${t('Limite d\'IPs')}</label><input id="aipl" type="number" min="100" max="500000" class="w-sm" value="${a.limit}" title="${esc(t('Plan gratuit : 10 000 max'))}"></div>
      <div class="field"><label for="aipe">${t('Télécharger toutes les (h)')}</label><input id="aipe" type="number" min="1" max="168" class="w-sm" value="${a.every}" title="${esc(t('6 h = 4 appels par jour (plan gratuit : 5)'))}"></div>
      <button id="aips">${t('Enregistrer')}</button>${a.configured && !a.fromEnv ? `<button id="aipx" class="red">${t('Retirer la clé')}</button>` : ''}
    </div>
    <div class="note">${st}</div></details>`;
}
function blAipdbBind(BL) {
  const s = $('#aips'); if (!s) return;
  if (blAipOpen || BL.aipdb?.err) $('.bl-aip').open = true;
  $('.bl-aip').ontoggle = e => { blAipOpen = e.target.open; };
  s.onclick = () => blo({ op: 'aipdb', key: $('#aipk').value, conf: $('#aipc').value, limit: $('#aipl').value, every: $('#aipe').value }, t('Enregistré'));
  const x = $('#aipx'); if (x) x.onclick = async () => { if (await confirmDlg({ title: t('Retirer la clé AbuseIPDB ?'), body: esc(t('Le flux « AbuseIPDB (API directe) » disparaît ; les IPs déjà importées restent bannies jusqu\'à leur expiration.')), ok: t('Retirer'), danger: true })) blo({ op: 'aipdb', clear: true }, t('Action effectuée')); };
  const e = $('#blest'); if (e) e.onclick = () => blo({ op: 'estimate' }, t('Estimation lancée'));
}
let blAipOpen = false;
/* Niveaux de protection : [nom, description, risque de faux positifs (0-3)]. */
const BL_LV = {
  low: ['Minimal', 'Réseaux criminels connus, botnets et serveurs C2. Presque aucun faux positif : idéal pour commencer ou pour un petit serveur.', 0],
  standard: ['Standard', 'Ajoute les attaquants actifs signalés par plusieurs sources (SSH, web, mail, force brute). Recommandé pour un serveur exposé.', 1],
  high: ['Renforcé', 'Ajoute AbuseIPDB, les scanners (Shodan, Censys…), le spam et HaGeZi Threat Intelligence. Plus de blocages, quelques faux positifs possibles.', 2],
  maximum: ['Maximum', 'Toutes les listes, y compris les très grosses agrégations, Firehol level3 et les sorties Tor. Risque réel de bloquer des visiteurs légitimes.', 3],
  embedded: ['Léger (ancien)', 'Ancien préréglage pour petites machines : 4 sources, 15 000 IPs max.', 0],
  server: ['Serveur (ancien)', 'Ancien préréglage : presque tout sauf Firehol level3, VXVault et Tor.', 2],
  max: ['Max (ancien)', 'Ancien préréglage : tout sauf les grosses agrégations.', 2],
};
const RISK = [['très faible', 'ok'], ['faible', 'ok'], ['moyen', 'warn'], ['élevé', 'err']];
function blLevels(BL) {
  const c = BL.cfg, L = new Map((BL.levels || []).map(x => [x.id, x]));
  const card = id => {
    const [name, desc, r] = BL_LV[id], x = L.get(id), on = c.preset === id;
    return `<button type="button" class="bl-lv${on ? ' on' : ''}" data-bllv="${id}" aria-pressed="${on}"><span class="bl-lvh"><b>${t(name)}</b>${id === 'standard' ? `<span class="badge ok">${t('recommandé')}</span>` : ''}<span class="bl-dots" aria-hidden="true">${[0, 1, 2, 3].map(i => `<i class="${i <= r ? 'f' : ''}"></i>`).join('')}</span></span>
      <span class="bl-lvd">${t(desc)}</span>
      <span class="bl-lvf">${x ? `<span>${fmt(x.feeds)} ${t('flux')}</span>` : ''}${x?.est ? `<span title="${esc(t('IPs uniques une fois les doublons entre listes retirés'))}">≈ ${fmt(x.est)} ${t('IPs uniques')}${x.known < x.estFeeds ? '*' : ''}</span>` : BL.estRunning ? `<span class="tx-muted">${t('calcul…')}</span>` : ''}${x?.fresh != null ? `<span class="tx-muted" title="${esc(t('Pas déjà bannies par CrowdSec : ce que l\'import enverrait vraiment'))}">${fmt(x.fresh)} ${t('nouvelles')}</span>` : ''}<span class="badge ${RISK[r][1]}">${t('faux positifs')} · ${t(RISK[r][0])}</span></span></button>`;
  };
  const legacy = ['embedded', 'server', 'max'].includes(c.preset);
  return `<div class="bl-lvs-h"><b>${t('Niveau de protection')}</b>${BL.overrides ? `<span class="tx-muted">${fmt(BL.overrides)} ${t('flux modifiés à la main')}</span>` : ''}<span class="tx-muted ml-auto">${BL.estAt && (BL.levels || []).some(x => x.est) ? `${t('Estimation')} : ${fd(BL.estAt)}` : ''}</span><button type="button" class="xs" id="blest" ${BL.estRunning || BL.running ? 'disabled' : ''}>${BL.estRunning ? t('calcul…') : t('Recalculer')}</button></div>
    <div class="bl-lvs w">${['low', 'standard', 'high', 'maximum'].map(card).join('')}${legacy ? card(c.preset) : ''}</div>
    <p class="help bl-note">${t('Choisir un niveau active ses flux ; tu peux ensuite cocher ou décocher des flux un par un. Les IPs sont comptées une seule fois même si plusieurs listes les contiennent ; « nouvelles » = pas déjà bannies par CrowdSec (clé bouncer requise). * certains flux n\'ont pas pu être téléchargés.')}</p>`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-bllv]'); if (!b || b.getAttribute('aria-pressed') === 'true') return;
  const BL = LOADERS.bl.data, id = b.dataset.bllv;
  if (id === 'maximum' && !await confirmDlg({ title: t('Passer au niveau Maximum ?'), body: esc(t('Ce niveau ajoute des listes très larges (centaines de milliers d\'IPs) et les sorties Tor : des visiteurs légitimes peuvent être bloqués, et les appels au LAPI ralentissent.')), ok: t('Confirmer'), danger: true })) return;
  if (BL?.overrides && !await confirmDlg({ title: t('Changer de niveau ?'), body: esc(t('Tes choix manuels de flux seront remplacés par ceux du niveau.')), target: [[t('Niveau'), t(BL_LV[id][0])], [t('Flux modifiés à la main'), fmt(BL.overrides)]], ok: t('Confirmer') })) return;
  $('#blp').value = id;
  blo({ op: 'cfg', enabled: $('#ble').checked, preset: id, duration: $('#bld').value.trim(), interval: $('#bli').value, max: $('#blm').value, channel: $('#bln').value }, t('Niveau appliqué') + ' : ' + t(BL_LV[id][0]));
});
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
document.addEventListener('change', e => { if (e.target.dataset?.blt) blo({ op: 'toggle', id: e.target.dataset.blt, on: e.target.checked }).then(ok => { if (!ok) renderBLFeeds(); }); });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-bld]'); if (!b) return;
  const [id, n] = b.dataset.bld.split('|');
  if (await confirmDlg({ title: t('Supprimer ce flux personnalisé ?'), target: [[t('Flux'), n]], ok: t('Supprimer'), danger: true })) blo({ op: 'delCustom', id }, t('Action effectuée'));
});
$('#cba').onclick = async () => { if (await blo({ op: 'addCustom', name: $('#cbn').value, url: $('#cbu').value.trim(), c: $('#cbc').value, f: $('#cbf').value }, t('Action effectuée'))) { $('#cbn').value = ''; $('#cbu').value = ''; } };

/* =====================================================================
   PARAMÈTRES
   ===================================================================== */
const LANG_HOOKS = [], CONNECTION_HOOKS = [];
function loadSettings(force, keepEdits = false) { paintCtiSettings(force, keepEdits); paintConn(keepEdits); paintSrv(force); }
async function paintSrv(force) {
  const el = $('#srvInfo'); el.textContent = t('Chargement…');
  try { const s = serverPos(await loadMapCfg(force)); el.textContent = s ? `${s.name} · ${s.lat.toFixed(3)}, ${s.lon.toFixed(3)}${s.ip ? ' · ' + s.ip : ''}` : t('Position indisponible (accès Internet requis).'); }
  catch { el.textContent = t('Position indisponible'); }
}
$('#srvRefresh').onclick = () => paintSrv(true);     // not loadSettings: it would reset the connection form being filled in
/* ---------- Connexion à CrowdSec (LAPI, machine, clé bouncer, métriques) ---------- */
let CONN = null, lastConnOrigin = '';
const SRC = { ui: 'enregistré ici', env: 'variable d\'environnement', none: 'non défini' };
const isMasked = v => /\*{3,}/.test(String(v ?? ''));
function cnRow(m = { name: '', url: '' }) { return `<div class="cn-row"><input class="cn-n" placeholder="${t('Nom')}" value="${esc(m.name)}" aria-label="${t('Nom')}"><input class="cn-u" type="url" placeholder="http://192.168.0.10:6060/metrics" value="${esc(m.url)}" aria-label="URL" spellcheck="false"><button class="xs icon-btn" data-cn-del aria-label="${t('Retirer')}">✕</button></div>`; }
const connOrigin = u => { try { return new URL(String(u ?? '').trim()).origin; } catch { return ''; } };
function connOriginChanged() {
  if (!CONN) return false;
  const a = connOrigin($('#cnUrl').value), b = connOrigin(CONN.lapiUrl);
  return !!(a && b && a !== b);
}
function connPasswordHint() {
  const changed = connOriginChanged();
  $('#cnPw').placeholder = changed ? t('Mot de passe à ressaisir') : (CONN?.hasPassword ? '********' : '');
  $('#cnKey').placeholder = changed ? t('Clé bouncer à ressaisir') : (CONN?.hasBouncerKey ? '********' : 'cscli bouncers add blocklist-import');
}
function onConnUrlChange() {
  if (!CONN) return;
  const now = connOrigin($('#cnUrl').value), base = connOrigin(CONN.lapiUrl);
  // Nouvelle origine LAPI : les secrets enregistrés ne doivent pas être réutilisés sans ressaisie explicite.
  if (now && base && now !== base && now !== lastConnOrigin) { $('#cnPw').value = ''; $('#cnKey').value = ''; }
  lastConnOrigin = now;
  connPasswordHint();
}
function readConnDraft() {
  const val = id => $('#' + id)?.value ?? '';
  return {
    cnUrl: val('cnUrl'), cnId: val('cnId'), cnPw: val('cnPw'), cnKey: val('cnKey'), cnCt: val('cnCt'), cnDd: val('cnDd'), cnSd: val('cnSd'),
    cnDbOn: !!$('#cnDbOn')?.checked, cnDb: val('cnDb'), cnDbIv: val('cnDbIv'),
    metrics: $$('#cnMetrics .cn-row').map(r => ({ name: r.querySelector('.cn-n')?.value || '', url: r.querySelector('.cn-u')?.value || '' })),
    test: $('#cnTest')?.innerHTML || '',
  };
}
async function paintConn(keepEdits = false) {
  let c;
  try { c = await api('GET', '/api/connection'); } catch { return; }
  const draft = keepEdits ? readConnDraft() : null;
  CONN = c;
  $('#cnUrl').value = CONN.lapiUrl ?? ''; $('#cnId').value = CONN.machineId ?? ''; $('#cnCt').value = CONN.container ?? ''; $('#cnDd').value = CONN.ddnsInterval ?? ''; $('#cnSd').value = CONN.statsDays ?? '';
  $('#cnPw').value = ''; $('#cnKey').value = '';
  lastConnOrigin = connOrigin(CONN.lapiUrl); connPasswordHint();
  $('#cnMetrics').innerHTML = ((CONN.metrics || []).length ? CONN.metrics : [{ name: '', url: '' }]).map(cnRow).join('');
  $$('.cn-src').forEach(x => { const s = CONN.sources[x.dataset.src]; x.textContent = t(SRC[s] || s); x.className = 'cn-src ' + s; });
  $('#cnTest').innerHTML = '';
  // Expired decisions purge (external PostgreSQL only)
  const f = CONN.dbFlush || {};
  $('#cnDbOn').checked = !!CONN.dbContainer; $('#cnDb').value = CONN.dbContainer || ''; $('#cnDb').disabled = !CONN.dbContainer;
  const iv = $('#cnDbIv'), ivs = String(CONN.dbFlushInterval || 3600);
  if (![...iv.options].some(o => o.value === ivs)) iv.add(new Option(Math.round(ivs / 60) + ' min', ivs));
  iv.value = ivs; iv.disabled = !CONN.dbContainer;
  $('#cnDbStatus').textContent = !CONN.dbContainer ? t('Désactivé') : !f.at ? t('Activé, premier passage dans moins d\'une minute') : f.ok ? `${t('Dernier passage')} : ${fd(f.at)} · ${fmt(f.deleted)} ${t('décisions supprimées')}` : `${t('Échec du dernier passage')} : ${tr(f.err)}`;
  if (draft) {
    // Changement de langue : ne pas écraser les saisies en cours (formulaire de connexion non enregistré).
    for (const id of ['cnUrl', 'cnId', 'cnPw', 'cnKey', 'cnCt', 'cnDd', 'cnSd', 'cnDb']) if (id in draft) $('#' + id).value = draft[id];
    $('#cnDbOn').checked = draft.cnDbOn; $('#cnDb').disabled = $('#cnDbIv').disabled = !draft.cnDbOn;
    if ([...$('#cnDbIv').options].some(o => o.value === draft.cnDbIv)) $('#cnDbIv').value = draft.cnDbIv;
    else if (draft.cnDbIv) { $('#cnDbIv').add(new Option(Math.round(+draft.cnDbIv / 60) + ' min', draft.cnDbIv)); $('#cnDbIv').value = draft.cnDbIv; }
    $('#cnMetrics').innerHTML = (draft.metrics.length ? draft.metrics : [{ name: '', url: '' }]).map(cnRow).join('');
    $('#cnTest').innerHTML = draft.test;
    lastConnOrigin = connOrigin(draft.cnUrl); connPasswordHint();
  }
}
$('#cnDbOn').onchange = () => { $('#cnDb').disabled = $('#cnDbIv').disabled = !$('#cnDbOn').checked; if ($('#cnDbOn').checked && !$('#cnDb').value) $('#cnDb').value = 'crowdsec-db'; };
for (const ev of ['input', 'change']) $('#cnUrl').addEventListener(ev, onConnUrlChange);
const cnBody = () => {
  const b = { lapiUrl: $('#cnUrl').value.trim(), machineId: $('#cnId').value.trim(), metrics: $$('#cnMetrics .cn-row').map(r => ({ name: r.querySelector('.cn-n').value.trim(), url: r.querySelector('.cn-u').value.trim() })).filter(m => m.url) };
  // Ne jamais renvoyer un masque (*** / ********) comme nouvelle valeur.
  if (isMasked(b.lapiUrl)) { if (CONN && b.lapiUrl === CONN.lapiUrl) delete b.lapiUrl; else throw new Error(t('Valeur masquée : ressaisis-la complètement')); }
  if (isMasked(b.machineId)) { if (CONN && b.machineId === CONN.machineId) delete b.machineId; else throw new Error(t('Valeur masquée : ressaisis-la complètement')); }
  if ($('#cnPw').value && !isMasked($('#cnPw').value)) b.machinePassword = $('#cnPw').value;
  if ($('#cnKey').value && !isMasked($('#cnKey').value)) b.bouncerKey = $('#cnKey').value.trim();
  // Unchanged sources are not sent, otherwise saving another field would freeze METRICS_URLS here.
  const mk = l => JSON.stringify(l.map(m => [m.name, m.url])); if (CONN && mk(b.metrics) === mk(CONN.metrics || [])) delete b.metrics;
  if (b.lapiUrl === CONN?.lapiUrl) delete b.lapiUrl; if (b.machineId === CONN?.machineId) delete b.machineId;
  // Changement d'origine LAPI : ne pas envoyer l'ancien mot de passe (déjà effacé côté champs) ; le serveur exige une ressaisie.
  const ct = $('#cnCt').value.trim(), dd = +$('#cnDd').value, sd = +$('#cnSd').value;
  if (ct && ct !== CONN?.container) b.container = ct; if (dd && dd !== CONN?.ddnsInterval) b.ddnsInterval = dd; if (sd && sd !== CONN?.statsDays) b.statsDays = sd;
  const db = $('#cnDbOn').checked ? $('#cnDb').value.trim() : '';
  if (db !== (CONN?.dbContainer || '')) b.dbContainer = db;
  const iv = +$('#cnDbIv').value; if (db && iv && iv !== CONN?.dbFlushInterval) b.dbFlushInterval = iv;
  return b;
};
function invalidateLoader(k) {
  const L = LOADERS[k]; if (!L) return;
  L.at = 0;
  try { L.ctl?.abort(); } catch {}
  L.gen = (L.gen || 0) + 1; L.p = null; L.ctl = null;
}
/** Invalide les caches client après changement de connexion ; les modules (engine.js) s'abonnent via CSUI.onConnectionChanged. */
function invalidateCaches() {
  ['mt', 'bl', 'al'].forEach(invalidateLoader);
  clearSnapshots();
  for (const f of CONNECTION_HOOKS) { try { f(); } catch (e) { console.error(e); } }
  if (LOADERS.mt && tab === 'mt') ensure('mt', true);
  if (LOADERS.bl && tab === 'bl') ensure('bl', true);
  if (LOADERS.al && tab === 'al') ensure('al', true);
}
const testHtml = r => `<div class="cn-res ${r.lapi.ok ? 'ok' : 'bad'}">LAPI : ${r.lapi.ok ? t('connexion réussie') + ` (${r.lapi.ms} ms)` : esc(tr(r.lapi.error))}</div>` + (r.container ? `<div class="cn-res ${r.container.ok ? 'ok' : 'bad'}">${t('Conteneur')} ${esc(r.container.name)} : ${r.container.ok ? t('en marche') + (r.container.image ? ` (${esc(r.container.image)})` : '') : esc(({ missing: t('introuvable'), stopped: t('arrêté'), socket: t('Socket Docker introuvable') })[r.container.code] || tr(r.container.error))}</div>` : '') + (r.dbContainer ? `<div class="cn-res ${r.dbContainer.ok ? 'ok' : 'bad'}">${t('Conteneur')} ${esc(r.dbContainer.name)} : ${r.dbContainer.ok ? t('en marche') : esc(({ missing: t('introuvable'), stopped: t('arrêté'), socket: t('Socket Docker introuvable') })[r.dbContainer.code] || tr(r.dbContainer.error))}</div>` : '') + r.metrics.map(m => `<div class="cn-res ${m.ok ? 'ok' : 'bad'}">${esc(m.name)} : ${m.ok ? t('métriques reçues') : esc(tr(m.error))}</div>`).join('');
$('#cnAddM').onclick = () => $('#cnMetrics').insertAdjacentHTML('beforeend', cnRow());
document.addEventListener('click', e => { const d = e.target.closest('[data-cn-del]'); if (d) { d.closest('.cn-row').remove(); if (!$('#cnMetrics .cn-row')) $('#cnMetrics').innerHTML = cnRow(); } });
$('#cnTestBtn').onclick = async () => { const b = $('#cnTestBtn'); b.disabled = true; $('#cnTest').textContent = t('Test en cours…'); try { $('#cnTest').innerHTML = testHtml(await api('POST', '/api/connection', { op: 'test', ...cnBody() })); } catch (e) { $('#cnTest').textContent = e.message; } b.disabled = false; };
$('#cnSave').onclick = async () => {
  let body;
  try { body = cnBody(); } catch (e) { return fail(e); }
  if (body.statsDays && CONN && body.statsDays < CONN.statsDays && !await confirmDlg({ title: t('Réduire la rétention ?'), body: esc(t('Les jours d\'historique plus anciens que la nouvelle limite seront effacés à la prochaine collecte.')), target: [[t('Avant'), CONN.statsDays + ' j'], [t('Après'), body.statsDays + ' j']], ok: t('Confirmer'), danger: true })) return;
  const b = $('#cnSave'); b.disabled = true;
  try { await api('POST', '/api/connection', { op: 'save', ...body }); toast(t('Connexion enregistrée')); await paintConn(); invalidateCaches(); load(); loadHealth(); }
  catch (e) { fail(e); } b.disabled = false;
};
$('#cnReset').onclick = async () => {
  if (!await confirmDlg({ title: t('Revenir aux variables d\'environnement ?'), body: esc(t('Les valeurs enregistrées ici sont effacées ; celles du docker-compose reprennent effet.')), ok: t('Confirmer') })) return;
  try { await api('POST', '/api/connection', { op: 'save', lapiUrl: null, machineId: null, machinePassword: null, bouncerKey: null, metrics: null, container: null, ddnsInterval: null, statsDays: null, dbContainer: null, dbFlushInterval: null, force: true }); toast(t('Action effectuée')); await paintConn(); invalidateCaches(); load(); loadHealth(); } catch (e) { fail(e); }
};
async function paintCtiSettings(force, keepEdits = false) {
  const s = await ctiStatus(force), el = $('#ctiInfo'); if (!el) return;
  const key = keepEdits ? $('#ctiKey').value : '';
  const lim = keepEdits ? $('#ctiLim').value : '';
  if (!s) { el.textContent = t('Indisponible'); return; }
  $('#ctiKey').placeholder = s.configured ? '********' : t('clé x-api-key');
  $('#ctiKey').disabled = s.fromEnv; if (s.fromEnv) $('#ctiKey').title = t('Définie par la variable CTI_API_KEY');
  $('#ctiLim').value = s.limit;
  if (keepEdits) { $('#ctiKey').value = key; if (lim !== '') $('#ctiLim').value = lim; }
  const p = Math.min(100, s.used / Math.max(1, s.limit) * 100);
  el.innerHTML = `<div class="cti-sc"><span>${t('Utilisé ce mois-ci')}</span><span class="cti-bar"><i style="width:${p.toFixed(0)}%"></i></span><b>${fmt(s.used)} / ${fmt(s.limit)}</b></div><p class="help">${s.configured ? (s.fromEnv ? t('Clé fournie par CTI_API_KEY.') : t('Clé enregistrée.')) : t('Aucune clé configurée.')} · ${fmt(s.cached)} ${t('IP en cache')}</p>`;
}
$('#ctiSave').onclick = async () => {
  const b = {}; if ($('#ctiKey').value) b.key = $('#ctiKey').value.trim(); if ($('#ctiLim').value) b.limit = +$('#ctiLim').value;
  try { CTI_ST = await api('POST', '/api/cti/config', b); ctiStAt = Date.now(); $('#ctiKey').value = ''; paintCtiSettings(); toast(t('Enregistré')); } catch (e) { fail(e); }
};
$('#ctiClear').onclick = async () => { if (!await confirmDlg({ title: t('Vider le cache CTI ?'), body: esc(t('Les prochaines consultations consommeront de nouveau des jetons.')), ok: t('Vider'), danger: true })) return; try { CTI_ST = await api('POST', '/api/cti/config', { clearCache: true }); paintCtiSettings(); toast(t('Action effectuée')); } catch (e) { fail(e); } };
$('#lang').value = I18N.lang;
$('#lang').onchange = e => {
  I18N.setLang(e.target.value);
  updateHeader(); navCounts(); Object.keys(SVIEW).forEach(svRenderBtn);
  DATA_VIEWS.forEach(v => dirty.add(v));
  if (DATA_VIEWS.includes(tab)) { if (tab === 'map') renderMap(); else renderActive(); }
  // Re-rendu des vues en cache sans perdre les formulaires : rp (insights.js) garde sa config via langRender/onLangChange.
  for (const k in LOADERS) {
    const L = LOADERS[k]; if (!L || L.data === undefined) continue;
    if (typeof L.langRender === 'function') { try { L.langRender(); } catch (x) { console.error(x); } continue; }
    if (L.preserveOnLang || k === 'rp') {
      if (k === 'rp' && L.render.length > 0) { try { L.render(true); } catch (x) { console.error(x); } }
      continue;
    }
    try { L.render(); } catch (x) { console.error(x); }
    if (L.err && tab === k) renderLoaderError(k, L, L.err);
  }
  // Modules (insights.js : renderSites/renderRP, engine.js) : hooks explicites (CSUI.onLangChange et window.__csuiLangHooks).
  const modHooks = Array.isArray(window.__csuiLangHooks) ? window.__csuiLangHooks : [];
  for (const f of [...LANG_HOOKS, ...modHooks]) { try { f(I18N.lang); } catch (x) { console.error(x); } }
  // Repli si aucun module n'a enregistré de hook : les vues sans loader re-rendent via onShow (sans toucher leurs filtres).
  if (!LANG_HOOKS.length && !modHooks.length && !LOADERS[tab] && VIEW_HOOKS[tab]?.onShow) { try { VIEW_HOOKS[tab].onShow(); } catch (x) { console.error(x); } }
  loadSettings(false, true); loadHealth(); loadMe(); ['aq', 'df'].forEach(renderActiveChips);
  paintColPop(); MAP.svg?.attr('aria-label', mapAria());
  if (D) $('#extCount').textContent = fmt(D.hidden?.n || 0) + ' ' + t('masquées');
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
const hookSub = (list, f) => { if (typeof f === 'function') list.push(f); return () => { const i = list.indexOf(f); if (i >= 0) list.splice(i, 1); }; };
window.CSUI = Object.freeze({
  registerView, go, ensure, load, api, t, T, tr, esc, fmt, fd, ago, toast, fail, showErr,
  confirmDlg, promptDlg, openModal, closeModal, banDlg, ipDlg, showAlert, copyText,
  cc, cname, flagImg, ccOf, cat, COL, ICO, list, topN, barChart, pagerHtml, pageSlice, pg, PG_RENDER,
  onData: f => DATA_LISTENERS.push(f), get data() { return D; }, get tab() { return tab; }, ls,
  // v3 (ajouts) : groupes de navigation, langage de requête, en-tête de page
  groups: NAV_GROUPS, parseQ, serQ, filt, closePops, updateHeader,
  // v3.5 : graphiques empilés, filtrage croisé vers une vue extension, réputation CTI
  stackChart, legendRows, kfmt, rangeH, onCrossFilter: (target, fn) => { XF_HOOKS[target] = fn; }, ctiStatus, repBadge, crossFilter, dtag, qv,
  // v3.12 : pluriels, couverture IP/CIDR, langues, invalidation des caches après changement de connexion
  plural, tPlural, bannedBy, bannedValue, isBanned: target => !!bannedValue(target), isPrivateIp,
  onLangChange: f => hookSub(LANG_HOOKS, f),
  // Convention modules : un loader peut définir langRender() (ou preserveOnLang=true) pour gérer
  // le changement de langue sans être re-rendu par app.js ; sinon appeler CSUI.onLangChange(fn).
  onConnectionChanged: f => hookSub(CONNECTION_HOOKS, f), invalidateCaches,
});

/* =====================================================================
   SMALL SCREENS: TABLES AS STACKED ROWS
   Every `.tw > table` gets column labels copied onto its cells (data-l) and the class `stk` when the
   screen is too narrow for it; the layout itself is CSS (end of app.css). Also names empty header
   cells and makes scroll areas without any control reachable with the keyboard.
   ===================================================================== */
const STK_SM = matchMedia('(max-width:640px)'), STK_MD = matchMedia('(max-width:1180px)');
const STK_WIDE = ['at', 'dt', 'mapT', 'blt'];          // too many columns for a tablet as well
function stackTables() {
  for (const T of $$('.tw > table:not(.eg-stack)')) {
    const head = [...T.rows].find(r => r.querySelector('th')); if (!head) continue;
    const ths = [...head.cells], on = STK_SM.matches || (STK_MD.matches && STK_WIDE.includes(T.id));
    ths.forEach((h, i) => { if (!h.textContent.trim() && !h.querySelector('input')) h.innerHTML = `<span class="sr-only" data-nolabel>${t(i ? 'Actions' : 'État')}</span>`; });
    T.classList.toggle('stk', on); if (!on) continue;
    T.setAttribute('role', 'table');                   // display:block drops the native table semantics
    const lb = ths.map(h => (h.querySelector('[data-nolabel]') ? '' : (h.querySelector('span') || h).textContent.trim()));
    // Row title: the scenario when the row starts with an id or a date, otherwise the first labelled column.
    const first = lb.findIndex(Boolean), sc = lb.indexOf(t('Scénario'));
    const main = sc > first && ['#', 'ID', t('Date')].includes(lb[first]) ? sc : lb.findIndex(x => x && x !== '#' && x !== 'ID');
    for (const r of T.querySelectorAll('tr:not([data-stk])')) {
      r.dataset.stk = r === head ? 'h' : ''; r.setAttribute('role', 'row');
      [...r.cells].forEach((c, i) => {
        if (r === head) { c.setAttribute('role', 'columnheader'); return; }
        c.setAttribute('role', 'cell'); if (c.colSpan > 1) return;
        if (i === main) c.classList.add('stk-m');
        else if (lb[i] && lb[i] !== t('Actions')) { c.dataset.l = lb[i]; if (/^-?$/.test(c.textContent.trim()) && !c.querySelector('button,svg,img')) c.classList.add('stk-0'); }
        else c.classList.add(c.querySelector('input[type=checkbox]') ? 'stk-s' : 'stk-a');
      });
    }
  }
  for (const w of $$('.tw')) {
    if (!w.querySelector('a[href],button,input,select,th[tabindex],tr[tabindex]')) w.tabIndex = 0; else w.removeAttribute('tabindex');
  }
}
const hasTable = n => n instanceof HTMLElement && (n.matches('table,tbody,tr,.tw') || !!n.querySelector('.tw'));
new MutationObserver(ms => { if (ms.some(m => m.target instanceof HTMLElement && [...m.addedNodes].some(hasTable))) stackTables(); }).observe(document.body, { childList: true, subtree: true });
[STK_SM, STK_MD].forEach(q => q.addEventListener('change', stackTables));

/* =====================================================================
   DÉMARRAGE (après le chargement des modules)
   ===================================================================== */
function start() {
I18N.capture(); I18N.apply();
$('#thSel').value = ls.get('th', 'dark'); applyTheme();
$('#ext').checked = ls.get('ext', '0') === '1';
// Une requête en cours est annulée/abandonnée par load() (génération + AbortController) : on ne l'attend pas.
const reload = () => load();
$('#ext').onchange = e => { ls.set('ext', e.target.checked ? '1' : '0'); paintSnapshot(); reload(); };
$('#rg').onchange = () => {
  const g = +$('#rg').value; if (g && +$('#mapRange').value > g) { $('#mapRange').value = '0'; ls.set('mapRange', '0'); }
  syncRangeChips(); syncMapChips(); paintSnapshot(); reload(); syncHashSoon(); if (LOADERS.mt) { LOADERS.mt.at = 0; if (tab === 'mt') ensure('mt', true); } };
$('#rf').onclick = () => { load(true).then(ok => { if (ok) toast(t('Données à jour')); }); loadHealth(); if (LOADERS[tab]) ensure(tab, true); if (tab === 'st') loadSettings(true); };
Object.keys(SVIEW).forEach(svRenderBtn);
started = true;
// Lien partagé (#vue?q=…) prioritaire, sinon dernière vue ouverte.
if (!applyHash(true)) go(TABS.includes(ls.get('tab')) ? ls.get('tab') : 'dash');
snapPrune();
paintSnapshot(); load(); loadHealth(); loadMe();
setInterval(() => { if (!document.hidden && !mdOpen() && !(tab === 'map' && TL.live)) load(); }, 60000);
// Carte en direct : données relues toutes les 15 s pour que les nouvelles attaques apparaissent vite.
setInterval(() => { if (!document.hidden && !mdOpen() && tab === 'map' && TL.live) load(); }, 15000);
setInterval(() => { if (!document.hidden) loadHealth(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); loadHealth(); } });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
