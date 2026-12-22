'use strict';
// Import de blocklists publiques : concurrence limitée, taille de flux plafonnée, état détaillé par flux.
const net = require('net');
const C = require('./config');
const store = require('./store');
const { lapi, lapiDelete, clearCache } = require('./lapi');
const allowlists = require('./allowlists');
const notify = require('./notify');
const { bad, validDuration, durMs, httpUrl, cleanText, intIn, pool, readLimited, redact, isMetadataUrl } = require('./util');

const BLF = 'blocklists.json', BLS = 'blocklist-state.json';
const GH = 'https://raw.githubusercontent.com/', BD = 'https://lists.blocklist.de/lists/', FH = GH + 'firehol/blocklist-ipsets/master/';
const FEEDS = [['IPsum', GH + 'stamparm/ipsum/master/levels/3.txt', 'ipsum'], ['Spamhaus DROP', 'https://www.spamhaus.org/drop/drop.txt', 'spamhaus', { c: ';' }],
  ['Blocklist.de all', BD + 'all.txt', 'blocklist_de'], ['Blocklist.de SSH', BD + 'ssh.txt', 'blocklist_de'], ['Blocklist.de Apache', BD + 'apache.txt', 'blocklist_de'], ['Blocklist.de mail', BD + 'mail.txt', 'blocklist_de'],
  ['Firehol level1', FH + 'firehol_level1.netset', 'firehol_level1'], ['Firehol level2', FH + 'firehol_level2.netset', 'firehol_level2'], ['Feodo Tracker', 'https://feodotracker.abuse.ch/downloads/ipblocklist.txt', 'abuse_ch'],
  ['Emerging Threats', 'https://rules.emergingthreats.net/blockrules/compromised-ips.txt', 'emerging_threats'], ['Binary Defense', 'https://www.binarydefense.com/banlist.txt', 'binary_defense'],
  ['Bruteforce Blocker', 'https://danger.rulez.sk/projects/bruteforceblocker/blist.php', 'bruteforce_blocker'], ['DShield', 'https://www.dshield.org/block.txt', 'dshield', { d: 1 }],
  ['CI Army', 'https://cinsscore.com/list/ci-badguys.txt', 'ci_army'], ['Botvrij', 'https://www.botvrij.eu/data/ioclist.ip-dst.raw', 'botvrij'], ['GreenSnow', 'https://blocklist.greensnow.co/greensnow.txt', 'greensnow'],
  ['StopForumSpam', 'https://www.stopforumspam.com/downloads/toxic_ip_cidr.txt', 'stopforumspam'], ['Tor exit nodes', 'https://check.torproject.org/torbulkexitlist', 'tor'],
  ['Shodan scanners', 'https://gist.githubusercontent.com/jfqd/4ff7fa70950626a11832a4bc39451c1c/raw', 'scanners'], ['AbuseIPDB', GH + 'borestad/blocklist-abuseipdb/main/abuseipdb-s100-1d.ipv4', 'abuse_ipdb'],
  ['Cybercrime Tracker', FH + 'cybercrime.ipset', 'cybercrime_tracker'], ['DShield Top Attackers', 'https://feeds.dshield.org/top10-2.txt', 'dshield'],
  ['Data-Shield IPv4', GH + 'duggytuxy/Data-Shield_IPv4_Blocklist/main/prod_data-shield_ipv4_blocklist.txt', 'data_shield'],
  ['Avastel proxy bot IPs', GH + 'antoinevastel/avastel-bot-ips-lists/master/avastel-proxy-bot-ips-blocklist-8days.txt', 'avastel', { s: ';', av: 1 }],
  ['VXVault', FH + 'vxvault.ipset', 'vxvault'], ['IPsum level4', GH + 'stamparm/ipsum/master/levels/4.txt', 'ipsum'], ['Firehol level3', FH + 'firehol_level3.netset', 'firehol_level3'],
  ['Maltrail scanners', GH + 'stamparm/maltrail/master/data/mass_scanner.txt', 'scanners'], ['Sentinel', 'https://view.sentinel.turris.cz/greylist-data/greylist-latest.csv', 'sentinel', { s: ',' }],
  // v3.4 : flux ajoutés (vérifiés en décembre 2026)
  ['Spamhaus DROP IPv6', 'https://www.spamhaus.org/drop/dropv6.txt', 'spamhaus', { c: ';' }],
  ['Blocklist.de strong IPs', BD + 'strongips.txt', 'blocklist_de'], ['Blocklist.de brute-force logins', BD + 'bruteforcelogin.txt', 'blocklist_de'], ['Blocklist.de bots', BD + 'bots.txt', 'blocklist_de'],
  ['C2 Intel Feeds (Cobalt Strike)', GH + 'drb-ra/C2IntelFeeds/master/feeds/IPC2s-30day.csv', 'c2_intel', { s: ',' }],
  ['HaGeZi Threat Intelligence IPs', GH + 'hagezi/dns-blocklists/main/ips/tif.txt', 'hagezi_tif'],
  ['Romain Marcoux malicious IPs', GH + 'romainmarcoux/malicious-ip/main/full-40k.txt', 'romainmarcoux'],
  // v3.8 : serveurs C2 et botnets signalés à ThreatFox (abuse.ch) ces dernières 48 h ; CSV « ip:port » entre guillemets
  ['ThreatFox (abuse.ch)', 'https://threatfox.abuse.ch/export/csv/ip-port/recent/', 'threatfox', { s: ',', f: 2, q: 1 }]];
const EMB = ['spamhaus', 'abuse_ch', 'emerging_threats', 'ipsum'], SRVOFF = ['firehol_level3', 'vxvault', 'tor'], OPT = ['data_shield', 'avastel', 'hagezi_tif', 'romainmarcoux'];
/*
 * Niveaux de protection (v3.7) : chaque niveau active un ensemble de flux, du plus sûr (presque aucun faux
 * positif) au plus agressif. Les anciens préréglages (embedded / server / max) restent acceptés.
 */
// Les sous-listes Blocklist.de (SSH, Apache, mail, bots…) et IPsum level4 sont entièrement contenues dans
// « Blocklist.de all » et IPsum level3 : elles restent disponibles mais ne font partie d'aucun niveau.
// La liste Shodan (gist figé depuis 2020) est remplacée par Maltrail mass_scanner, tenue à jour.
const L_LOW = ['Spamhaus DROP', 'Spamhaus DROP IPv6', 'Firehol level1', 'Feodo Tracker', 'C2 Intel Feeds (Cobalt Strike)', 'ThreatFox (abuse.ch)', 'Emerging Threats'];
const L_STD = [...L_LOW, 'IPsum', 'Blocklist.de all', 'Firehol level2', 'CI Army', 'DShield', 'GreenSnow', 'Binary Defense', 'Bruteforce Blocker', 'Botvrij', 'Cybercrime Tracker', 'Sentinel'];
const L_HIGH = [...L_STD, 'AbuseIPDB', 'Maltrail scanners', 'StopForumSpam', 'DShield Top Attackers', 'VXVault', 'HaGeZi Threat Intelligence IPs'];
const LEVELS = { low: L_LOW, standard: L_STD, high: L_HIGH, maximum: FEEDS.map(f => f[0]) };
const LEVEL_IDS = Object.fromEntries(Object.entries(LEVELS).map(([k, names]) => [k, new Set(names.map(n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')))]));
const PRESETS = [...Object.keys(LEVELS), 'embedded', 'server', 'max'];
const defOn = (k, p) => OPT.includes(k) ? false : p === 'embedded' ? EMB.includes(k) : p === 'server' ? !SRVOFF.includes(k) : true;

let bl = { enabled: false, preset: 'standard', duration: '24h', interval: 60, max: 0, batch: 1000, channel: '', over: {}, custom: [], last: null, next: 0, fs: {}, ...store.load(BLF, {}) };
if (!bl.fs || typeof bl.fs !== 'object') bl.fs = {};
let imp = store.load(BLS, {});
let running = false;
let progress = null;
const saveCfg = () => store.save(BLF, bl);

/*
 * AbuseIPDB en API directe (v3.8) : GET /api/v2/blacklist avec la clé du compte. Le plan gratuit permet
 * 5 téléchargements par jour (10 000 IPs max) : la liste est gardée en cache (DATA_DIR) et n'est
 * retéléchargée qu'après « every » heures. En cas d'erreur (quota, réseau), l'ancienne liste est réutilisée.
 */
const AIPF = 'abuseipdb-api.json', AIP_ID = 'abuseipdb-api', MASK = '********';
let aip = { key: '', conf: 90, limit: 10000, every: 6, at: 0, vals: [], err: '', calls: { d: '', n: 0 }, ...store.load(AIPF, {}) };
const aipKey = () => C.ABUSEIPDB_API_KEY || aip.key || '';
const today = () => new Date().toISOString().slice(0, 10);
async function aipFetch() {
  const k = aipKey();
  if (!k) throw new Error('Aucune clé AbuseIPDB');
  if (aip.vals.length && Date.now() - aip.at < aip.every * 36e5) return aip.vals;
  if (aip.calls.d !== today()) aip.calls = { d: today(), n: 0 };
  aip.calls.n++;
  try {
    const r = await fetch(`${C.ABUSEIPDB_URL}?confidenceMinimum=${aip.conf}&limit=${aip.limit}`, { headers: { Key: k, Accept: 'text/plain', 'User-Agent': 'crowdsec-ui' }, redirect: 'error', signal: AbortSignal.timeout(60000) });
    const txt = await readLimited(r, C.FEED_MAX_BYTES);
    if (!r.ok) { let m = 'HTTP ' + r.status; try { const d = JSON.parse(txt).errors?.[0]?.detail; if (d) m += ' : ' + String(d).slice(0, 200); } catch {} throw new Error(m); }
    Object.assign(aip, { at: Date.now(), vals: [...new Set(parseFeed(txt, { o: {} }))], err: '' });
    store.save(AIPF, aip);
    return aip.vals;
  } catch (e) {
    aip.err = redact(e.cause?.code || e.message).slice(0, 300);
    store.save(AIPF, aip);
    if (aip.vals.length) return aip.vals;
    throw new Error(aip.err);
  }
}
/** Valeurs bannies dans le LAPI (clé bouncer), en ignorant éventuellement nos propres imports. null si indisponible. */
async function lapiBanned(skipImport) {
  if (!C.LAPI_BOUNCER_KEY) return null;
  const r = await fetch(C.LAPI_URL + '/v1/decisions', { headers: { 'X-Api-Key': C.LAPI_BOUNCER_KEY, 'User-Agent': C.UA }, redirect: 'error', signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const out = new Set();
  for (const d of JSON.parse(await readLimited(r, 200 * 1048576)) || []) if (!skipImport || d.origin !== 'blocklist-import') out.add(d.value);
  return out;
}
async function feedValues(f) {
  if (f.api) return aipFetch();
  const r = await fetch(f.url, { redirect: 'error', signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'crowdsec-ui' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return [...new Set(parseFeed(await readLimited(r, C.FEED_MAX_BYTES), f))];
}

/*
 * Estimation par niveau (v3.8) : télécharge toutes les listes (sans rien envoyer au LAPI) et compte les IPs
 * UNIQUES de chaque niveau ; les listes se recoupent beaucoup, la somme brute surestimait d'un facteur 3 à 6.
 * « fresh » = IPs pas déjà bannies par CrowdSec (hors imports précédents), ce que l'import enverrait vraiment.
 * Recalculée au plus toutes les 12 h, à la demande depuis la page.
 */
const ESTF = 'blocklist-estimate.json', EST_TTL = 12 * 36e5;
let est = { at: 0, lv: {}, ...store.load(ESTF, {}) }, estRunning = false;
const inLevel = (lv, f) => f.custom || f.api || LEVEL_IDS[lv].has(f.id);
async function estimate() {
  if (estRunning || running) return;
  estRunning = true;
  try {
    const feeds = allFeeds(), sets = new Map();
    await pool(feeds, C.FEED_CONCURRENCY, async f => {
      try { sets.set(f.id, f.api ? (aip.vals.length ? aip.vals : await aipFetch()) : await feedValues(f)); } catch {}
    });
    if (!sets.size) { est.at = Date.now() - EST_TTL + 6e5; return; }         // no feed reachable: keep the previous figures, retry in 10 min
    let banned = null;
    try { banned = await lapiBanned(true); } catch {}
    const lv = {};
    for (const id of Object.keys(LEVELS)) {
      const u = new Set(); let known = 0, n = 0;
      for (const f of feeds) if (inLevel(id, f)) { n++; const v = sets.get(f.id); if (v) { known++; for (const x of v) u.add(x); } }
      let fresh = null;
      if (banned) { fresh = 0; for (const x of u) if (!banned.has(x)) fresh++; }
      lv[id] = { u: u.size, fresh, known, feeds: n };
    }
    est = { at: Date.now(), lv };
    store.save(ESTF, est);
  } finally { estRunning = false; }
}

const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const allFeeds = () => [
  ...FEEDS.map(([name, url, key, o]) => ({ id: slug(name), name, url, key, o: o || {} })),
  ...bl.custom.map(c => ({ id: 'c-' + c.id, name: c.name, url: c.url, key: 'custom', custom: 1, o: { c: c.c || '#', f: c.f } })),
  ...(aipKey() ? [{ id: AIP_ID, name: 'AbuseIPDB (API directe)', url: 'https://www.abuseipdb.com/', key: 'abuseipdb_api', api: 1, o: {} }] : []),
];
// Flux personnalisés et API AbuseIPDB : ajoutés volontairement, donc actifs quel que soit le niveau.
const feedOn = f => f.id in bl.over ? bl.over[f.id] : f.key === 'custom' || f.api ? true : LEVEL_IDS[bl.preset] ? LEVEL_IDS[bl.preset].has(f.id) : defOn(f.key, bl.preset);

/** Private networks that a wide range (e.g. 192.0.0.0/8) would swallow although its own address is public. */
const LAN = ['172.16.0.0', '192.168.0.0', '169.254.0.0', '100.64.0.0'];
function valid(v) {
  const [a, m] = v.split('/'), t = net.isIP(a);
  if (!t) return false;
  // Plages trop larges refusées : IPv4 < /8, IPv6 < /32 (un flux compromis ne doit pas pouvoir bannir Internet).
  if (m !== undefined && (!/^\d{1,3}$/.test(m) || +m > (t === 4 ? 32 : 128) || +m < (t === 4 ? 8 : 32))) return false;
  if (t === 4) {
    const o = a.split('.').map(Number);
    if (o[0] === 0 || o[0] === 10 || o[0] === 127 || o[0] >= 224 || (o[0] === 172 && o[1] >= 16 && o[1] <= 31) || (o[0] === 192 && o[1] === 168) || (o[0] === 169 && o[1] === 254) || (o[0] === 100 && o[1] >= 64 && o[1] <= 127)) return false;
    if (m !== undefined && +m < 16) { const r = new net.BlockList(); r.addSubnet(a, +m); if (LAN.some(x => r.check(x))) return false; }
  } else if (/^(::1?$|::ffff:|fe[89ab]|fc|fd|ff|2001:db8)/i.test(a)) return false;  // loopback, mappé, link-local, ULA, multicast, documentation
  return true;
}
function parseFeed(text, f) {
  const o = f.o, c = o.c === undefined ? '#' : o.c, out = [];
  for (let l of text.split(/\r?\n/)) {
    l = l.trim();
    if (!l || (c && l.startsWith(c))) continue;
    if (c) l = l.split(c)[0].trim();
    const p = l.split(o.s || /\s+/);
    if (o.av && !(parseFloat(p[2]) >= 1)) continue;
    let v = (p[o.f || 0] || '').trim();
    if (o.q) { v = v.replace(/"/g, '').trim(); const m = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(v); if (m) v = m[1]; }
    if (o.d && p.length >= 3 && /^\d+$/.test(p[2])) v = p[0] + '/' + p[2];
    v = v.replace(/^([\d.]+)\/32$|^([\da-f:.]+)\/128$/i, '$1$2');              // one address: same form everywhere, for deduplication
    if (valid(v)) out.push(v);
  }
  return out;
}
/** Allowlists compilées en BlockList (IPv4 + IPv6, adresses et plages). */
function compileAllow(values) {
  const bl = new net.BlockList();
  for (const v of values) {
    const [a, m] = String(v).split('/'), t = net.isIP(a);
    if (!t) continue;
    try { if (m === undefined) bl.addAddress(a, t === 6 ? 'ipv6' : 'ipv4'); else bl.addSubnet(a, +m, t === 6 ? 'ipv6' : 'ipv4'); } catch {}
  }
  return bl;
}
/** Vrai si l'IP / la plage importée chevauche une entrée d'allowlist (on ne bannit jamais une IP autorisée). */
function allowed(v, AL, ALraw) {
  const [a, m] = v.split('/'), t = net.isIP(a), fam = t === 6 ? 'ipv6' : 'ipv4';
  if (AL.check(a, fam)) return true;
  if (m === undefined) return false;
  // Plage importée : refusée si une entrée d'allowlist tombe dedans.
  const sub = new net.BlockList();
  try { sub.addSubnet(a, +m, fam); } catch { return false; }
  return ALraw.some(e => { const b = String(e).split('/')[0]; return net.isIP(b) === t && sub.check(b, fam); });
}
async function pushBatch(ips, f) {
  const now = new Date().toISOString(), sc = 'external/blocklist-import (' + f.name + ')';
  const duration = bl.duration.replace(/^(\d+)d$/, (_, n) => n * 24 + 'h');   // LAPI before 1.7 rejects days (« 7d ») and the whole batch with them
  await lapi('/v1/alerts', 'POST', [{
    capacity: 0, decisions: ips.map(v => ({ duration, origin: 'blocklist-import', scenario: sc, scope: v.includes('/') ? 'Range' : 'Ip', type: 'ban', value: v })),
    events: [], events_count: 1, labels: null, leakspeed: '0', message: 'Import ' + f.name, scenario: sc, scenario_hash: '', scenario_version: '', simulated: false,
    source: { scope: 'Range', value: '0.0.0.0/0' }, start_at: now, stop_at: now,
  }]);
}

async function runNow(dry) {
  if (running) throw bad('Import déjà en cours', 409);
  running = true;
  const t0 = Date.now(), res = { at: t0, dry: !!dry, feeds: {}, pushed: 0, errors: 0, skipped: 0 };
  try {
    let AL, ALraw;
    try { ALraw = []; for (const l of (await allowlists.getAL(true)).lists) for (const i of l.items) ALraw.push(i.value); AL = compileAllow(ALraw); }
    catch (e) { res.exErr = 'Allowlists indisponibles : ' + e.message; res.dur = Date.now() - t0; bl.last = res; saveCfg(); return res; }
    let ex = new Set();
    try { ex = (await lapiBanned(false)) || ex; } catch (e) { res.exErr = 'Dédoublonnage LAPI : ' + redact(e.message); }
    // Renewal margin: two intervals, but never more than half the ban duration, or every run would push everything again.
    const iv = Math.min(bl.interval * 12e4, durMs(bl.duration) / 2), seen = new Set(), max = bl.max || (bl.preset === 'embedded' ? 15000 : 0);
    // Max applies to all active imports, not to each run: start from those already in place and not due for renewal.
    let total = max ? Object.values(imp).filter(t => t > Date.now() + iv).length : 0;
    const feeds = allFeeds().filter(feedOn);
    progress = { done: 0, total: feeds.length, current: [], pushed: 0 };
    await pool(feeds, C.FEED_CONCURRENCY, async f => {
      const ft = Date.now();
      const st = res.feeds[f.id] = { n: 0, new: 0, skipped: 0, pushed: 0 };
      progress.current.push(f.name);
      try {
        const vals = await feedValues(f);
        st.n = vals.length;
        const fresh = [];
        for (const v of vals) {
          if (seen.has(v)) { st.skipped++; continue; }
          seen.add(v);
          const lim = Date.now() + iv, due = imp[v] && imp[v] <= lim;       // our own import about to expire: renew it although the LAPI still has it
          if ((ex.has(v) && !due) || imp[v] > lim || allowed(v, AL, ALraw)) { st.skipped++; res.skipped++; continue; }
          if (max && total >= max) break;
          fresh.push(v); total++;
        }
        st.new = fresh.length;
        if (!dry) for (let i = 0; i < fresh.length; i += bl.batch) {
          const b = fresh.slice(i, i + bl.batch);
          try {
            await pushBatch(b, f);
            const until = Date.now() + durMs(bl.duration);
            b.forEach(v => { imp[v] = until; });
            res.pushed += b.length; st.pushed += b.length; progress.pushed = res.pushed;
          } catch (e) { res.errors += b.length; st.err = redact(e.message).slice(0, 500); }
        }
      } catch (e) { st.err = redact(e.cause?.code || e.message).slice(0, 500); }
      st.dur = Date.now() - ft;
      bl.fs[f.id] = { at: ft, dry: !!dry, ...st };
      progress.done++;
      progress.current = progress.current.filter(n => n !== f.name);
    });
    for (const k in imp) if (imp[k] < Date.now()) delete imp[k];
    for (const id in bl.fs) if (!allFeeds().some(f => f.id === id)) delete bl.fs[id];
    res.dur = Date.now() - t0;
    res.uniq = seen.size;
    bl.last = res;
    if (!dry) { bl.next = Date.now() + bl.interval * 6e4; store.save(BLS, imp); }
    saveCfg();
    clearCache();
    if (bl.channel && !dry) await notify.notify({ channel: bl.channel, name: 'Blocklists' }, 'Import blocklists', `${res.pushed} IPs envoyées, ${res.skipped} ignorées, ${res.errors} erreurs (${Math.round(res.dur / 1000)} s)`);
    return res;
  } finally { running = false; progress = null; }
}

function view() {
  if (Date.now() - est.at > EST_TTL && !estRunning && !running) { est.at = Date.now() - EST_TTL + 6e5; estimate().catch(e => console.error('blocklists estimate:', e.message)); }  // nouvel essai au plus tôt dans 10 min
  return {
    cfg: { enabled: bl.enabled, preset: bl.preset, duration: bl.duration, interval: bl.interval, max: bl.max, channel: bl.channel },
    channels: notify.channelNames(),
    feeds: allFeeds().map(f => ({ id: f.id, name: f.name, url: f.url, custom: !!f.custom, on: feedOn(f), last: bl.fs[f.id] || bl.last?.feeds?.[f.id] || null })),
    last: bl.last && { at: bl.last.at, dry: bl.last.dry, pushed: bl.last.pushed, errors: bl.last.errors, skipped: bl.last.skipped, dur: bl.last.dur, exErr: bl.last.exErr, uniq: bl.last.uniq },
    running, progress, total: Object.keys(imp).length, next: bl.next, bouncerKey: !!C.LAPI_BOUNCER_KEY,
    // Par niveau : nombre de flux et IPs uniques (dernière estimation ; voir estimate()).
    levels: Object.keys(LEVELS).map(id => ({ id, feeds: allFeeds().filter(f => inLevel(id, f)).length, ...(est.lv[id] ? { est: est.lv[id].u, fresh: est.lv[id].fresh, known: est.lv[id].known, estFeeds: est.lv[id].feeds } : {}) })),
    estAt: est.at, estRunning,
    aipdb: { configured: !!aipKey(), fromEnv: !!C.ABUSEIPDB_API_KEY, conf: aip.conf, limit: aip.limit, every: aip.every, at: aip.at, n: aip.vals.length, err: aip.err, calls: aip.calls.d === today() ? aip.calls.n : 0 },
    overrides: Object.keys(bl.over).length,
  };
}

async function op(b) {
  if (b.op === 'cfg') {
    if (!PRESETS.includes(b.preset)) throw bad('Preset invalide');
    const duration = String(b.duration || '').trim();
    if (!validDuration(duration)) throw bad('Durée invalide (ex : 24h, 7d)');
    const channel = String(b.channel || '');
    if (channel && !notify.hasChannel(channel)) throw bad('Canal de notification inconnu');
    if (b.preset !== bl.preset) bl.over = {};
    const interval = bl.interval;
    Object.assign(bl, { enabled: !!b.enabled, preset: b.preset, duration, interval: intIn(b.interval, 60, 5, 1440), max: intIn(b.max, 0, 0, 5000000), channel });
    if (bl.interval < interval) bl.next = Math.min(bl.next, Date.now() + bl.interval * 6e4);  // shorter interval: applies now, not after the old one
    if (bl.enabled && !bl.next) bl.next = 1;
  } else if (b.op === 'toggle') {
    if (!allFeeds().some(f => f.id === b.id)) throw bad('Flux inconnu', 404);
    bl.over[b.id] = !!b.on;
  } else if (b.op === 'addCustom') {
    if (!httpUrl(b.url) || isMetadataUrl(b.url)) throw bad('URL invalide (http(s)://…)');
    if (bl.custom.length >= 50) throw bad('50 flux personnalisés maximum');
    const c = b.c === undefined || b.c === '' ? '#' : String(b.c).slice(0, 3);
    bl.custom.push({ id: Math.random().toString(36).slice(2, 7), name: cleanText(b.name, 40) || 'Flux perso', url: String(b.url).trim(), c, f: intIn(b.f, 0, 0, 50) });
  } else if (b.op === 'delCustom') {
    bl.custom = bl.custom.filter(c => 'c-' + c.id !== b.id);
    delete bl.over[b.id]; delete bl.fs[b.id];
  } else if (b.op === 'run') {
    runNow(!!b.dry).catch(e => console.error('blocklists:', e.message));
    await new Promise(r => setTimeout(r, 200));
  } else if (b.op === 'estimate') {
    estimate().catch(e => console.error('blocklists estimate:', e.message));
    await new Promise(r => setTimeout(r, 200));
    return { ok: 1 };
  } else if (b.op === 'aipdb') {
    if (b.clear) { aip = { ...aip, key: '', at: 0, vals: [], err: '' }; delete bl.over[AIP_ID]; }
    else {
      if (typeof b.key === 'string' && b.key !== MASK && b.key.trim()) {
        const k = b.key.trim();
        if (!/^[\w-]{20,200}$/.test(k)) throw bad('Clé AbuseIPDB invalide');
        if (k !== aip.key) Object.assign(aip, { key: k, at: 0, err: '' });
      }
      const conf = intIn(b.conf, 90, 25, 100), limit = intIn(b.limit, 10000, 100, 500000), every = intIn(b.every, 6, 1, 168);
      if (conf !== aip.conf || limit !== aip.limit) aip.at = 0;  // nouveaux critères : liste à retélécharger
      Object.assign(aip, { conf, limit, every });
    }
    await store.save(AIPF, aip);
    est.at = 0;
  } else if (b.op === 'purge') {
    await lapiDelete('/v1/decisions?origin=blocklist-import', ['decisions', 'delete', '--origin', 'blocklist-import']);
    imp = {}; store.save(BLS, imp); clearCache();
  } else throw bad('Opération inconnue');
  await saveCfg();
  return { ok: 1 };
}

function start() {
  setInterval(() => {
    if (!C.RO && bl.enabled && !running && Date.now() >= bl.next) runNow().catch(e => console.error('blocklists:', e.message));
  }, 3e4);
}

module.exports = { view, op, start, isRunning: () => running, last: () => bl.last };
