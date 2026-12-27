'use strict';
// Notifications : canaux (ntfy, gotify, webhook, apprise) avec en-têtes custom, règles et journal d'envoi.
const C = require('./config');
const store = require('./store');
const { lapi, alertsLatest } = require('./lapi');
const { bad, httpUrl, cleanText, intIn, HEADER_NAME, redact, singleFlight, isMetadataUrl, maskUrl, hasMask, safeFetch } = require('./util');

const FILE = 'notif.json';
let notif = store.load(FILE, { channels: [], rules: [], log: [] });
if (!notif || typeof notif !== 'object' || Array.isArray(notif)) notif = { channels: [], rules: [], log: [] };
for (const k of ['channels', 'rules', 'log']) if (!Array.isArray(notif[k])) notif[k] = [];
notif.channels = notif.channels.filter(c => c && typeof c === 'object' && typeof c.id === 'string');
notif.rules = notif.rules.filter(r => r && typeof r === 'object' && typeof r.id === 'string');
notif.log = notif.log.filter(l => l && typeof l === 'object');
const save = () => store.save(FILE, notif);

const TYPES = ['ntfy', 'gotify', 'webhook', 'apprise'];
const RT = ['alert-threshold', 'alert-spike', 'new-alert', 'ip-ban', 'new-cve', 'lapi-availability'];
const TT = { 'new-alert': 'Nouvelle alerte', 'ip-ban': 'Nouveau ban', 'new-cve': 'Nouveau CVE' };
const MASK = '********';
const uid = () => Math.random().toString(36).slice(2, 8);
const originOf = u => { try { return new URL(String(u)).origin; } catch { return null; } };
const maskedMatches = (url, masked) => maskUrl(url) === masked || maskUrl(url, { fullPath: true }) === masked;

/** En-têtes custom : objet {Nom: valeur}, 10 max, sans CR/LF. Une valeur MASK conserve l'ancienne. */
function parseHeaders(h, prev = {}) {
  if (h == null || h === '') return {};
  if (typeof h !== 'object' || Array.isArray(h)) throw bad('En-têtes invalides');
  const out = {};
  const entries = Object.entries(h);
  if (entries.length > 10) throw bad('10 en-têtes maximum');
  const lowerPrev = new Map(Object.entries(prev || {}).map(([k, v]) => [k.toLowerCase(), v]));
  for (const [k, v] of entries) {
    if (!HEADER_NAME.test(k)) throw bad('Nom d\'en-tête invalide : ' + String(k).slice(0, 40));
    if (/^(host|content-length|content-type|connection|transfer-encoding|proxy-authorization|proxy-connection|upgrade|te|trailer|cookie|set-cookie)$/i.test(k)) throw bad('En-tête réservé : ' + k);
    if (v !== null && typeof v !== 'string' && typeof v !== 'number') throw bad('Valeur d\'en-tête invalide : ' + k);
    let val = String(v ?? '');
    if (val === MASK) {
      const old = lowerPrev.get(k.toLowerCase());
      if (old == null) throw bad('Valeur masquée sans valeur existante : ' + k);
      val = old;
    }
    if (/[\u0000-\u001f\u007f]/.test(val) || val.length > 2048) throw bad('Valeur d\'en-tête invalide : ' + k);
    out[k] = val;
  }
  return out;
}

async function sendN(ch, title, body) {
  if (!httpUrl(ch.url) || isMetadataUrl(ch.url)) throw new Error('URL de canal invalide');
  const H = { 'User-Agent': C.UA, ...(ch.headers || {}), 'Content-Type': 'application/json' };
  let url = ch.url, payload;
  if (ch.type === 'ntfy') { if (ch.k) H.Authorization = 'Bearer ' + ch.k; payload = { topic: ch.topic || ch.name, title, message: body }; }
  else if (ch.type === 'gotify') {
    try { const u = new URL(ch.url); if (!/\/message\/?$/.test(u.pathname)) u.pathname = u.pathname.replace(/\/+$/, '') + '/message'; url = u.toString(); }
    catch { url = ch.url.replace(/\/+$/, '') + '/message'; }
    if (ch.k) H['X-Gotify-Key'] = ch.k;
    payload = { title, message: body, priority: 5 };
  }
  else if (ch.type === 'apprise') { if (ch.k) H.Authorization = 'Bearer ' + ch.k; payload = { title, body }; }
  else { if (ch.k) H.Authorization = 'Bearer ' + ch.k; payload = { title, message: body }; }
  let r;
  try { r = await safeFetch(url, { method: 'POST', headers: H, body: JSON.stringify(payload), redirect: 'error', signal: AbortSignal.timeout(10000) }); }
  catch (e) { throw new Error(redact(e.cause?.code || e.cause?.message || e.message)); }
  if (!r.ok) { try { await r.body?.cancel(); } catch {} throw new Error('HTTP ' + r.status); }
  try { await r.body?.cancel(); } catch {}
}

/** Envoie une notification, journalise et renvoie { ok, error }. */
async function notify(r, title, body) {
  const ch = notif.channels.find(c => c.id === r.channel);
  let st = 'ok', er = '';
  try { if (!ch) throw new Error('canal manquant'); await sendN(ch, title, body); }
  catch (e) { st = 'échec'; er = redact(e.message).slice(0, 300); }
  notif.log.unshift({ t: Date.now(), rule: r.name, title, st, er });
  notif.log.length = Math.min(notif.log.length, 200);
  try { await save(); } catch (e) { console.error('notify save:', e.message); }
  return st === 'ok' ? { ok: true } : { ok: false, error: er || 'échec' };
}

const ruleDown = new Map();
const tick = singleFlight(async () => {
  if (C.RO) return;                                                           // lecture seule : aucun envoi
  const rules = notif.rules.filter(x => x.enabled);
  if (!rules.length) return;                                                 // nothing to check: leave the LAPI and the disk alone
  const before = JSON.stringify(notif.rules);
  let A = null, up = true;
  // alertsLatest, not getData: the latter loads every decision and marks the UI as in use, which disables the idle mode.
  if (rules.some(r => r.type !== 'lapi-availability')) { try { A = (await alertsLatest(48)).filter(a => !a.ext); } catch {} }
  // The cache still answers when the LAPI is down: availability needs a real request.
  if (rules.some(r => r.type === 'lapi-availability')) up = await lapi('/v1/alerts?since=1m&limit=1', 'GET', undefined, 15000).then(() => true, () => false);
  const now = Date.now(), mt = (a, r) => !r.scenario || (a.scenario || '').toLowerCase().includes(r.scenario.toLowerCase());
  for (const r of rules) {
    try {
      if (r.type === 'lapi-availability') {
        if (!up) {
          if (!ruleDown.has(r.id)) ruleDown.set(r.id, now);
          const d = ruleDown.get(r.id);
          if (now - d > r.threshold * 1000 && !r.sent) { r.sent = 1; await notify(r, 'LAPI inaccessible', 'Plus de réponse depuis ' + Math.round((now - d) / 1000) + ' s'); }
        } else {
          ruleDown.delete(r.id);
          if (r.sent && r.recovery) await notify(r, 'LAPI rétabli', 'Le LAPI répond de nouveau');
          r.sent = 0;
        }
        continue;
      }
      if (!A) continue;
      const W = (r.window || 10) * 6e4, cur = A.filter(a => mt(a, r) && now - Date.parse(a.at) < W);
      if (r.type === 'alert-threshold') {
        if (cur.length >= r.threshold && now - (r.fired || 0) > W) { r.fired = now; await notify(r, "Seuil d'alertes atteint", `${cur.length} alertes en ${r.window} min`); }
      } else if (r.type === 'alert-spike') {
        const pv = A.filter(a => mt(a, r) && now - Date.parse(a.at) >= W && now - Date.parse(a.at) < 2 * W);
        if (cur.length >= r.threshold && cur.length > pv.length * (1 + r.percent / 100) && now - (r.fired || 0) > W) { r.fired = now; await notify(r, "Pic d'alertes", `${cur.length} alertes (période précédente : ${pv.length})`); }
      } else {
        // New = created after everything seen so far (the id only settles ties): ids restart at 1 when CrowdSec is reinstalled, and differ between LAPIs.
        const top = (l, f) => l.reduce((m, a) => Math.max(m, Number(f(a)) || 0), 0), id = a => Number(a.id), at = a => Date.parse(a.at), mx = top(A, id);
        if (r.lastAt == null) r.lastAt = top(r.lastId == null ? A : A.filter(a => id(a) <= r.lastId), at) || now;
        if (r.lastId == null) { r.lastId = mx; continue; }
        let n = A.filter(a => at(a) > r.lastAt || (at(a) === r.lastAt && id(a) > r.lastId));
        r.lastId = n.some(a => id(a) <= r.lastId) ? mx : Math.max(r.lastId, mx); r.lastAt = Math.max(r.lastAt, top(A, at));
        n = n.filter(a => mt(a, r));
        if (r.type === 'ip-ban') n = n.filter(a => a.dec > 0 && !a.sim);
        if (r.type === 'new-cve') {
          r.seen = (r.seen || []).map(s => String(s).toUpperCase());
          const seen = new Set(r.seen);
          n = n.filter(a => { const m = (a.scenario || '').match(/CVE-\d{4}-\d+/i); const c = m?.[0].toUpperCase(); if (!c || seen.has(c)) return false; seen.add(c); return true; });
          r.seen = [...seen].slice(-500);
        }
        if (n.length) await notify(r, TT[r.type], n.slice(0, 10).map(a => `${a.ip} (${a.cn || '?'}) - ${a.scenario}`).join('\n') + (n.length > 10 ? `\n… +${n.length - 10}` : ''));
      }
    } catch (e) { console.error('notif:', redact(e.message)); }
  }
  if (JSON.stringify(notif.rules) !== before) { try { await save(); } catch (e) { console.error('notify save:', e.message); } }
});

/** Vue publique : secrets, valeurs d'en-têtes et chemins d'URL masqués. */
function publicView() {
  return {
    channels: notif.channels.map(c => ({
      id: c.id, name: c.name, type: c.type, url: maskUrl(c.url, { fullPath: true }), topic: c.topic ? MASK : '',
      k: c.k ? MASK : '', headers: Object.fromEntries(Object.keys(c.headers || {}).map(k => [k, MASK])),
    })),
    rules: notif.rules.map(({ seen, sent, lastId, lastAt, fired, ...r }) => r),
    log: notif.log,
  };
}
const channelNames = () => notif.channels.map(c => ({ id: c.id, name: c.name }));
const hasChannel = id => notif.channels.some(c => c.id === id);

async function op(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw bad('Requête invalide');
  if (b.op === 'addChannel') {
    if (!TYPES.includes(b.type)) throw bad('Type de canal invalide');
    if (typeof b.url !== 'string' || !httpUrl(b.url) || isMetadataUrl(b.url)) throw bad('URL invalide (http(s)://…)');
    if (notif.channels.length >= 100) throw bad('100 canaux maximum');
    if (b.k !== undefined && typeof b.k !== 'string') throw bad('Token invalide');
    if (b.topic !== undefined && typeof b.topic !== 'string') throw bad('Topic invalide');
    notif.channels.push({
      id: uid(), name: cleanText(typeof b.name === 'string' ? b.name : '', 40) || b.type, type: b.type, url: b.url.trim(), k: cleanText(b.k, 512),
      topic: b.type === 'ntfy' ? (cleanText(b.topic, 64) || 'crowdsec') : undefined, headers: parseHeaders(b.headers),
    });
  } else if (b.op === 'updateChannel') {
    const c = notif.channels.find(x => x.id === b.id);
    if (!c) throw bad('Canal introuvable', 404);
    const next = { ...c, headers: { ...(c.headers || {}) } };  // mise à jour transactionnelle : rien n'est appliqué si une validation échoue
    let originChanged = false;
    if (b.url !== undefined) {
      if (typeof b.url !== 'string') throw bad('URL invalide');
      const raw = b.url.trim();
      if (hasMask(raw)) {
        if (!maskedMatches(c.url, raw)) throw bad('URL masquée : ressaisis l’URL complète du canal', 400);
      } else {
        if (!httpUrl(raw) || isMetadataUrl(raw)) throw bad('URL invalide');
        originChanged = originOf(raw) !== originOf(c.url);
        next.url = raw;
      }
    }
    if (b.name !== undefined) { if (typeof b.name !== 'string') throw bad('Nom invalide'); next.name = cleanText(b.name, 40) || c.name; }
    if (b.k !== undefined) {
      if (typeof b.k !== 'string') throw bad('Token invalide');
      if (b.k !== MASK) next.k = cleanText(b.k, 512);
      else if (originChanged) next.k = '';              // jamais réutiliser l'ancien jeton sur une autre origine
    } else if (originChanged) next.k = '';
    if (b.topic !== undefined) {
      if (typeof b.topic !== 'string') throw bad('Topic invalide');
      if (next.type === 'ntfy') next.topic = b.topic === MASK && originChanged ? undefined : (cleanText(b.topic, 64) || 'crowdsec');
    } else if (originChanged && next.type === 'ntfy') next.topic = undefined;
    if (b.headers !== undefined) next.headers = parseHeaders(b.headers, originChanged ? {} : (c.headers || {}));
    else if (originChanged) next.headers = {};
    Object.assign(c, next);
  } else if (b.op === 'delChannel') {
    notif.channels = notif.channels.filter(c => c.id !== b.id);
    notif.rules = notif.rules.filter(r => r.channel !== b.id);
  } else if (b.op === 'addRule') {
    if (!RT.includes(b.type) || !hasChannel(b.channel)) throw bad('Règle invalide (type ou canal)');
    if (notif.rules.length >= 200) throw bad('200 règles maximum');
    const r = {
      id: uid(), name: cleanText(typeof b.name === 'string' ? b.name : '', 40) || b.type, type: b.type, channel: b.channel, enabled: true,
      window: intIn(b.window, 10, 1, 1440), threshold: intIn(b.threshold, 10, 1, 100000), percent: intIn(b.percent, 100, 1, 10000),
      recovery: true, scenario: cleanText(typeof b.scenario === 'string' ? b.scenario : '', 80),
    };
    if (b.type === 'lapi-availability') r.sent = 0;
    else { r.lastAt = Date.now(); r.lastId = 0; }
    notif.rules.push(r);
  } else if (b.op === 'delRule') notif.rules = notif.rules.filter(r => r.id !== b.id);
  else if (b.op === 'toggle') {
    const r = notif.rules.find(r => r.id === b.id); if (!r) throw bad('Règle introuvable', 404);
    r.enabled = !r.enabled;
    if (r.enabled) {
      delete r.sent; delete r.fired;
      if (r.type === 'lapi-availability') r.sent = 0;
      else { r.lastAt = Date.now(); r.lastId = 0; }   // resume from now, without replaying what happened while off
    }
  }
  else if (b.op === 'test') {
    const c = notif.channels.find(c => c.id === b.id);
    if (!c) throw bad('Canal introuvable', 404);
    try { await sendN(c, 'Test crowdsec-ui', 'Notification de test'); } catch (e) { throw bad('Échec de l\'envoi : ' + redact(e.message).slice(0, 300), 502); }
  } else if (b.op === 'clearLog') notif.log = [];
  else throw bad('Opération inconnue');
  await save();
  return { ok: 1 };
}

let timer = null, firstTimer = null;
function start() {
  if (timer) return;
  timer = setInterval(() => { tick().catch(e => console.error('notify:', redact(e.message))); }, 6e4);
  timer.unref?.();
  firstTimer = setTimeout(() => { tick().catch(e => console.error('notify:', redact(e.message))); }, 15000);
  firstTimer.unref?.();
}
function stop() { if (timer) clearInterval(timer); if (firstTimer) clearTimeout(firstTimer); timer = null; firstTimer = null; }

/** Envoi vers un canal par identifiant (rapports) : journalisé ; renvoie { ok, error }. */
async function sendToChannel(id, label, title, body) {
  return notify({ channel: id, name: label }, title, body);
}

module.exports = { notify, sendToChannel, publicView, channelNames, hasChannel, op, start, stop, RT };
