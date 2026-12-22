'use strict';
// Notifications : canaux (ntfy, gotify, webhook, apprise) avec en-têtes custom, règles et journal d'envoi.
const C = require('./config');
const store = require('./store');
const { lapi, alertsLatest } = require('./lapi');
const { bad, httpUrl, cleanText, intIn, HEADER_NAME, redact, singleFlight, isMetadataUrl } = require('./util');

const FILE = 'notif.json';
let notif = store.load(FILE, { channels: [], rules: [], log: [] });
for (const k of ['channels', 'rules', 'log']) if (!Array.isArray(notif[k])) notif[k] = [];
const save = () => store.save(FILE, notif);

const TYPES = ['ntfy', 'gotify', 'webhook', 'apprise'];
const RT = ['alert-threshold', 'alert-spike', 'new-alert', 'ip-ban', 'new-cve', 'lapi-availability'];
const TT = { 'new-alert': 'Nouvelle alerte', 'ip-ban': 'Nouveau ban', 'new-cve': 'Nouveau CVE' };
const MASK = '********';
const uid = () => Math.random().toString(36).slice(2, 8);

/** En-têtes custom : objet {Nom: valeur}, 10 max, sans CR/LF. Une valeur MASK conserve l'ancienne. */
function parseHeaders(h, prev = {}) {
  if (h == null || h === '') return {};
  if (typeof h !== 'object' || Array.isArray(h)) throw bad('En-têtes invalides');
  const out = {};
  const entries = Object.entries(h);
  if (entries.length > 10) throw bad('10 en-têtes maximum');
  for (const [k, v] of entries) {
    if (!HEADER_NAME.test(k)) throw bad('Nom d\'en-tête invalide : ' + String(k).slice(0, 40));
    if (/^(host|content-length|content-type|connection|transfer-encoding)$/i.test(k)) throw bad('En-tête réservé : ' + k);
    const val = v === MASK && prev[k] != null ? prev[k] : String(v ?? '');
    if (/[\r\n]/.test(val) || val.length > 2048) throw bad('Valeur d\'en-tête invalide : ' + k);
    out[k] = val;
  }
  return out;
}

async function sendN(ch, title, body) {
  const H = { 'User-Agent': C.UA, ...(ch.headers || {}), 'Content-Type': 'application/json' };
  let url = ch.url, payload;
  if (ch.type === 'ntfy') { if (ch.k) H.Authorization = 'Bearer ' + ch.k; payload = { topic: ch.topic || ch.name, title, message: body }; }
  else if (ch.type === 'gotify') { url = ch.url.replace(/\/+$/, '') + '/message'; if (ch.k) H['X-Gotify-Key'] = ch.k; payload = { title, message: body, priority: 5 }; }
  else if (ch.type === 'apprise') { if (ch.k) H.Authorization = 'Bearer ' + ch.k; payload = { title, body }; }
  else { if (ch.k) H.Authorization = 'Bearer ' + ch.k; payload = { title, message: body }; }
  let r;
  try { r = await fetch(url, { method: 'POST', headers: H, body: JSON.stringify(payload), redirect: 'manual', signal: AbortSignal.timeout(10000) }); }
  catch (e) { throw new Error(redact(e.cause?.code || e.cause?.message || e.message)); }
  if (!r.ok) throw new Error('HTTP ' + r.status);
}

async function notify(r, title, body) {
  const ch = notif.channels.find(c => c.id === r.channel);
  let st = 'ok', er = '';
  try { if (!ch) throw new Error('canal manquant'); await sendN(ch, title, body); }
  catch (e) { st = 'échec'; er = redact(e.message).slice(0, 300); }
  notif.log.unshift({ t: Date.now(), rule: r.name, title, st, er });
  notif.log.length = Math.min(notif.log.length, 200);
  save();
}

let down = null;
const tick = singleFlight(async () => {
  const rules = notif.rules.filter(x => x.enabled);
  if (!rules.length) return;                                                 // nothing to check: leave the LAPI and the disk alone
  const before = JSON.stringify(notif.rules);
  let A = null, up = true;
  // alertsLatest, not getData: the latter loads every decision and marks the UI as in use, which disables the idle mode.
  try { A = (await alertsLatest(48)).filter(a => !a.ext); } catch {}
  // The cache still answers when the LAPI is down: availability needs a real request.
  if (rules.some(r => r.type === 'lapi-availability')) up = await lapi('/v1/alerts?since=1m&limit=1', 'GET', undefined, 15000).then(() => true, () => false);
  const now = Date.now(), mt = (a, r) => !r.scenario || (a.scenario || '').toLowerCase().includes(r.scenario.toLowerCase());
  for (const r of rules) {
    try {
      if (r.type === 'lapi-availability') {
        if (!up) { down = down || now; if (now - down > r.threshold * 1000 && !r.sent) { r.sent = 1; await notify(r, 'LAPI inaccessible', 'Plus de réponse depuis ' + Math.round((now - down) / 1000) + ' s'); } }
        else { if (r.sent && r.recovery) await notify(r, 'LAPI rétabli', 'Le LAPI répond de nouveau'); r.sent = 0; down = null; }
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
        const top = (l, f) => l.reduce((m, a) => Math.max(m, f(a) || 0), 0), id = a => Number(a.id), at = a => Date.parse(a.at), mx = top(A, id);
        if (r.lastAt == null) r.lastAt = top(r.lastId == null ? A : A.filter(a => id(a) <= r.lastId), at) || now;
        if (r.lastId == null) { r.lastId = mx; continue; }
        let n = A.filter(a => at(a) > r.lastAt || (at(a) === r.lastAt && id(a) > r.lastId));
        r.lastId = n.some(a => id(a) <= r.lastId) ? mx : Math.max(r.lastId, mx); r.lastAt = Math.max(r.lastAt, top(A, at));
        n = n.filter(a => mt(a, r));
        if (r.type === 'ip-ban') n = n.filter(a => a.dec > 0 && !a.sim);
        if (r.type === 'new-cve') {
          r.seen = r.seen || [];
          n = n.filter(a => { const m = (a.scenario || '').match(/CVE-\d{4}-\d+/i); const c = m?.[0].toUpperCase(); if (!c || r.seen.some(s => s.toUpperCase() === c)) return false; r.seen.push(c); return true; });
          if (r.seen.length > 500) r.seen = r.seen.slice(-500);
        }
        if (n.length) await notify(r, TT[r.type], n.slice(0, 10).map(a => `${a.ip} (${a.cn || '?'}) - ${a.scenario}`).join('\n') + (n.length > 10 ? `\n… +${n.length - 10}` : ''));
      }
    } catch (e) { console.error('notif:', e.message); }
  }
  if (JSON.stringify(notif.rules) !== before) save();
});

/** Vue publique : secrets et valeurs d'en-têtes masqués, URL nettoyées. */
function publicView() {
  return {
    channels: notif.channels.map(c => ({
      id: c.id, name: c.name, type: c.type, url: redact(c.url), topic: c.topic,
      k: c.k ? MASK : '', headers: Object.fromEntries(Object.keys(c.headers || {}).map(k => [k, MASK])),
    })),
    rules: notif.rules.map(({ seen, sent, lastId, lastAt, fired, ...r }) => r),
    log: notif.log,
  };
}
const channelNames = () => notif.channels.map(c => ({ id: c.id, name: c.name }));
const hasChannel = id => notif.channels.some(c => c.id === id);

async function op(b) {
  if (b.op === 'addChannel') {
    if (!TYPES.includes(b.type)) throw bad('Type de canal invalide');
    if (!httpUrl(b.url) || isMetadataUrl(b.url)) throw bad('URL invalide (http(s)://…)');
    notif.channels.push({
      id: uid(), name: cleanText(b.name || b.type, 40), type: b.type, url: String(b.url).trim(), k: cleanText(b.k, 512),
      topic: b.type === 'ntfy' ? (cleanText(b.topic, 64) || 'crowdsec') : undefined, headers: parseHeaders(b.headers),
    });
  } else if (b.op === 'updateChannel') {
    const c = notif.channels.find(x => x.id === b.id);
    if (!c) throw bad('Canal introuvable', 404);
    if (b.url !== undefined) { if (!httpUrl(b.url) || isMetadataUrl(b.url)) throw bad('URL invalide'); c.url = String(b.url).trim(); }
    if (b.name !== undefined) c.name = cleanText(b.name, 40) || c.name;
    if (b.k !== undefined && b.k !== MASK) c.k = cleanText(b.k, 512);
    if (b.topic !== undefined && c.type === 'ntfy') c.topic = cleanText(b.topic, 64) || 'crowdsec';
    if (b.headers !== undefined) c.headers = parseHeaders(b.headers, c.headers || {});
  } else if (b.op === 'delChannel') {
    notif.channels = notif.channels.filter(c => c.id !== b.id);
    notif.rules = notif.rules.filter(r => r.channel !== b.id);
  } else if (b.op === 'addRule') {
    if (!RT.includes(b.type) || !hasChannel(b.channel)) throw bad('Règle invalide (type ou canal)');
    notif.rules.push({
      id: uid(), name: cleanText(b.name || b.type, 40), type: b.type, channel: b.channel, enabled: true,
      window: intIn(b.window, 10, 1, 1440), threshold: intIn(b.threshold, 10, 1, 100000), percent: intIn(b.percent, 100, 1, 10000),
      recovery: true, scenario: cleanText(b.scenario, 80),
    });
  } else if (b.op === 'delRule') notif.rules = notif.rules.filter(r => r.id !== b.id);
  else if (b.op === 'toggle') { const r = notif.rules.find(r => r.id === b.id); if (!r) throw bad('Règle introuvable', 404); r.enabled = !r.enabled; if (r.enabled) { delete r.lastId; delete r.lastAt; delete r.sent; } }  // resume from now, without replaying what happened while off
  else if (b.op === 'test') {
    const c = notif.channels.find(c => c.id === b.id);
    if (!c) throw bad('Canal introuvable', 404);
    try { await sendN(c, 'Test crowdsec-ui', 'Notification de test'); } catch (e) { throw bad('Échec de l\'envoi : ' + e.message, 502); }
  } else if (b.op === 'clearLog') notif.log = [];
  else throw bad('Opération inconnue');
  await save();
  return { ok: 1 };
}

function start() {
  setInterval(tick, 6e4);
  setTimeout(tick, 15000);
}

/** Envoi vers un canal par identifiant (rapports) : journalisé ; renvoie { ok, error }. */
async function sendToChannel(id, label, title, body) {
  await notify({ channel: id, name: label }, title, body);
  const l = notif.log[0];
  return l && l.st === 'ok' ? { ok: true } : { ok: false, error: l?.er || 'échec' };
}

module.exports = { notify, sendToChannel, publicView, channelNames, hasChannel, op, start, RT };
