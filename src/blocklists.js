'use strict';
// Import de blocklists publiques : concurrence limitée, taille de flux plafonnée, état détaillé par flux.
const net = require('net');
const C = require('./config');
const store = require('./store');
const { lapi, lapiDelete, clearCache } = require('./lapi');
const allowlists = require('./allowlists');
const notify = require('./notify');
const { bad, validDuration, durMs, httpUrl, cleanText, intIn, pool, readLimited, redact, isMetadataUrl, parseCidr, isPrivateIp, safeFetch, singleFlight, maskUrl } = require('./util');

const BLF = 'blocklists.json', BLS = 'blocklist-state.json';
const GH = 'https://raw.githubusercontent.com/', BD = 'https://lists.blocklist.de/lists/', FH = GH + 'firehol/blocklist-ipsets/master/';
// ThreatFox (abuse.ch) exige depuis octobre 2026 un Auth-Key (gratuit, https://auth.abuse.ch/) dans l'URL d'export.
// Sans THREATFOX_API_KEY, le flux n'est pas activé et n'est pas téléchargé (pas d'erreur bruyante dans les presets).
const TF_KEY = () => String(process.env.THREATFOX_API_KEY || '').trim();
const TF_EXPORT = 'https://threatfox-api.abuse.ch/v2/files/exports/';
const tfUrl = key => `${TF_EXPORT}${encodeURIComponent(key)}/ip_port_recent.csv`;
const FEEDS = [['IPsum', GH + 'stamparm/ipsum/master/levels/3.txt', 'ipsum'], ['Spamhaus DROP', 'https://www.spamhaus.org/drop/drop.txt', 'spamhaus', { c: ';' }],
  ['Blocklist.de all', BD + 'all.txt', 'blocklist_de'], ['Blocklist.de SSH', BD + 'ssh.txt', 'blocklist_de'], ['Blocklist.de Apache', BD + 'apache.txt', 'blocklist_de'], ['Blocklist.de mail', BD + 'mail.txt', 'blocklist_de'],
  ['Firehol level1', FH + 'firehol_level1.netset', 'firehol_level1'], ['Firehol level2', FH + 'firehol_level2.netset', 'firehol_level2'], ['Feodo Tracker', 'https://feodotracker.abuse.ch/downloads/ipblocklist.txt', 'abuse_ch'],
  ['Emerging Threats', 'https://rules.emergingthreats.net/blockrules/compromised-ips.txt', 'emerging_threats'], ['Binary Defense', 'https://binarydefense.com/banlist.txt', 'binary_defense'],
  ['Bruteforce Blocker', 'https://danger.rulez.sk/projects/bruteforceblocker/blist.php', 'bruteforce_blocker'], ['DShield', 'https://www.dshield.org/block.txt', 'dshield', { d: 1 }],
  ['CI Army', 'https://cinsscore.com/list/ci-badguys.txt', 'ci_army'], ['Botvrij', 'https://www.botvrij.eu/data/ioclist.ip-dst.raw', 'botvrij'], ['GreenSnow', 'https://blocklist.greensnow.co/greensnow.txt', 'greensnow'],
  ['StopForumSpam', 'https://www.stopforumspam.com/downloads/toxic_ip_cidr.txt', 'stopforumspam'], ['Tor exit nodes', 'https://check.torproject.org/torbulkexitlist', 'tor'],
  ['Shodan scanners', 'https://gist.githubusercontent.com/jfqd/4ff7fa70950626a11832a4bc39451c1c/raw', 'scanners'], ['AbuseIPDB', GH + 'borestad/blocklist-abuseipdb/main/abuseipdb-s100-1d.ipv4', 'abuse_ipdb'],
  ['Cybercrime Tracker', FH + 'cybercrime.ipset', 'cybercrime_tracker'], ['DShield Top Attackers', 'https://feeds.dshield.org/top10-2.txt', 'dshield'],
  ['Data-Shield IPv4', GH + 'duggytuxy/Data-Shield_IPv4_Blocklist/main/prod_data-shield_ipv4_blocklist.txt', 'data_shield'],
  // Avastel : confiance en 3e colonne (0.95 pour ~213 entrées/300) ; seuil 0.95 pour ne plus écarter ces entrées.
  ['Avastel proxy bot IPs', GH + 'antoinevastel/avastel-bot-ips-lists/master/avastel-proxy-bot-ips-blocklist-8days.txt', 'avastel', { s: ';', av: 0.95 }],
  ['VXVault', FH + 'vxvault.ipset', 'vxvault'], ['IPsum level4', GH + 'stamparm/ipsum/master/levels/4.txt', 'ipsum'], ['Firehol level3', FH + 'firehol_level3.netset', 'firehol_level3'],
  ['Maltrail scanners', GH + 'stamparm/maltrail/master/data/mass_scanner.txt', 'scanners'], ['Sentinel', 'https://view.sentinel.turris.cz/greylist-data/greylist-latest.csv', 'sentinel', { s: ',' }],
  // v3.4 : flux ajoutés (vérifiés en décembre 2026)
  ['Spamhaus DROP IPv6', 'https://www.spamhaus.org/drop/dropv6.txt', 'spamhaus', { c: ';' }],
  ['Blocklist.de strong IPs', BD + 'strongips.txt', 'blocklist_de'], ['Blocklist.de brute-force logins', BD + 'bruteforcelogin.txt', 'blocklist_de'], ['Blocklist.de bots', BD + 'bots.txt', 'blocklist_de'],
  ['C2 Intel Feeds (Cobalt Strike)', GH + 'drb-ra/C2IntelFeeds/master/feeds/IPC2s-30day.csv', 'c2_intel', { s: ',' }],
  ['HaGeZi Threat Intelligence IPs', GH + 'hagezi/dns-blocklists/main/ips/tif.txt', 'hagezi_tif'],
  ['Romain Marcoux malicious IPs', GH + 'romainmarcoux/malicious-ip/main/full-40k.txt', 'romainmarcoux'],
  // v3.8 : serveurs C2 et botnets signalés à ThreatFox (abuse.ch) ; CSV « ip:port » (Auth-Key requise depuis 2026)
  ['ThreatFox (abuse.ch)', TF_EXPORT + 'AUTH_KEY/ip_port_recent.csv', 'threatfox', { s: ',', f: 2, q: 1 }]];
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

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

/* ---------- Chargement et normalisation de la configuration / de l'état ---------- */
function loadCfg() {
  const raw = store.load(BLF, {});
  const s = isObj(raw) ? raw : {};
  const preset = typeof s.preset === 'string' && PRESETS.includes(s.preset) ? s.preset : 'standard';
  const duration = validDuration(s.duration) ? s.duration : '24h';
  const interval = intIn(s.interval, 60, 5, 1440);
  const max = intIn(s.max, 0, 0, 5000000);
  const rawBatch = Number(s.batch);
  const batch = s.batch === undefined || s.batch === null || s.batch === '' || !Number.isFinite(rawBatch) || rawBatch <= 0
    ? 1000 : Math.min(5000, Math.max(1, Math.round(rawBatch)));
  const over = {};
  if (isObj(s.over)) for (const [k, v] of Object.entries(s.over)) if (typeof k === 'string' && k) over[k] = !!v;
  const custom = [], ids = new Set();
  if (Array.isArray(s.custom)) for (const c of s.custom) {
    if (!isObj(c)) continue;
    if (typeof c.id !== 'string' || !/^[\w-]{1,32}$/.test(c.id) || ids.has(c.id)) continue;
    if (typeof c.name !== 'string' || !cleanText(c.name, 40)) continue;
    if (typeof c.url !== 'string' || !httpUrl(c.url.trim()) || isMetadataUrl(c.url.trim())) continue;
    if (typeof c.c !== 'string' || c.c.length > 3 || /[\u0000-\u001f\u007f]/.test(c.c)) continue;
    if (!Number.isInteger(c.f) || c.f < 0 || c.f > 50) continue;
    ids.add(c.id);
    custom.push({ id: c.id, name: cleanText(c.name, 40), url: c.url.trim(), c: c.c, f: c.f });
  }
  const fs = {};
  if (isObj(s.fs)) for (const [k, v] of Object.entries(s.fs)) if (typeof k === 'string' && isObj(v)) fs[k] = v;
  const channel = typeof s.channel === 'string' ? s.channel : '';
  const next = typeof s.next === 'number' && Number.isFinite(s.next) ? Math.max(0, Math.floor(s.next)) : 0;
  const last = isObj(s.last) ? s.last : null;
  return { enabled: s.enabled === true, preset, duration, interval, max, batch, channel, over, custom, last, next, fs };
}
let bl = loadCfg();

function loadImp() {
  const raw = store.load(BLS, {});
  const out = {};
  if (isObj(raw)) for (const [k, v] of Object.entries(raw)) if (typeof k === 'string' && typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v;
  return out;
}
let imp = loadImp();
let running = false;
let progress = null;
const saveCfg = () => store.save(BLF, bl);

/*
 * AbuseIPDB en API directe (v3.8) : GET /api/v2/blacklist avec la clé du compte. Le plan gratuit permet
 * 5 téléchargements par jour (10 000 IPs max) : la liste est gardée en cache (DATA_DIR) et n'est
 * retéléchargée qu'après « every » heures. En cas d'erreur (quota, réseau), l'ancienne liste est réutilisée.
 */
const AIPF = 'abuseipdb-api.json', AIP_ID = 'abuseipdb-api', MASK = '********';
function loadAip() {
  const raw = store.load(AIPF, {});
  const s = isObj(raw) ? raw : {};
  const calls = isObj(s.calls) && typeof s.calls.d === 'string' && Number.isFinite(Number(s.calls.n))
    ? { d: s.calls.d, n: Math.max(0, Math.trunc(Number(s.calls.n))) } : { d: '', n: 0 };
  return {
    key: typeof s.key === 'string' ? s.key : '',
    conf: intIn(s.conf, 90, 25, 100),
    limit: intIn(s.limit, 10000, 100, 500000),
    every: intIn(s.every, 6, 1, 168),
    at: typeof s.at === 'number' && Number.isFinite(s.at) && s.at > 0 ? s.at : 0,
    vals: Array.isArray(s.vals) ? s.vals.filter(x => typeof x === 'string' && x) : [],
    err: typeof s.err === 'string' ? s.err.slice(0, 300) : '',
    calls,
  };
}
let aip = loadAip();
const aipKey = () => C.ABUSEIPDB_API_KEY || aip.key || '';
const today = () => new Date().toISOString().slice(0, 10);
const saveAip = () => store.save.safe(AIPF, aip);

async function aipFetchNow() {
  const k = aipKey();
  if (!k) throw new Error('Aucune clé AbuseIPDB');
  if (aip.vals.length && aip.at && Date.now() - aip.at < aip.every * 36e5) return aip.vals;
  const day = today();
  if (!isObj(aip.calls) || aip.calls.d !== day) aip.calls = { d: day, n: 0 };
  if (aip.calls.n >= 5) {
    if (aip.vals.length) return aip.vals;
    throw new Error('Quota quotidien AbuseIPDB atteint (5 appels/jour)');
  }
  aip.calls.n++;
  try {
    const r = await safeFetch(`${C.ABUSEIPDB_URL}?confidenceMinimum=${aip.conf}&limit=${aip.limit}`, { headers: { Key: k, Accept: 'text/plain', 'User-Agent': 'crowdsec-ui' }, redirect: 'error', signal: AbortSignal.timeout(60000) });
    const txt = await readLimited(r, C.FEED_MAX_BYTES);
    if (!r.ok) { let m = 'HTTP ' + r.status; try { const d = JSON.parse(txt).errors?.[0]?.detail; if (d) m += ' : ' + String(d).slice(0, 200); } catch {} throw new Error(m); }
    const vals = [...new Set(parseFeed(txt, { o: {} }))];
    if (!vals.length) throw new Error('Réponse AbuseIPDB vide ou invalide');
    Object.assign(aip, { at: Date.now(), vals, err: '' });
    await saveAip();
    return aip.vals;
  } catch (e) {
    aip.err = redact(e.cause?.code || e.message).slice(0, 300);
    await saveAip();
    if (aip.vals.length) return aip.vals;
    throw new Error(aip.err);
  }
}
const aipFetch = singleFlight(aipFetchNow);

/** Valeurs bannies dans le LAPI (clé bouncer), en ignorant éventuellement nos propres imports. null si indisponible. */
// Plafond volontairement large (200 Mo) : au-delà, le dédoublonnage est signalé en erreur (exErr) plutôt que d'échouer l'import.
const LAPI_BANNED_MAX = 200 * 1024 * 1024;
async function lapiBanned(skipImport) {
  if (!C.LAPI_BOUNCER_KEY) return null;
  const r = await safeFetch(C.LAPI_URL + '/v1/decisions', { headers: { 'X-Api-Key': C.LAPI_BOUNCER_KEY, 'User-Agent': C.UA }, redirect: 'error', signal: AbortSignal.timeout(120000) });
  if (!r.ok) {
    let extra = '';
    try { const j = JSON.parse(await readLimited(r, 65536)); if (j?.message) extra = ' : ' + String(j.message).slice(0, 120); } catch {}
    throw new Error(redact('HTTP ' + r.status + extra));
  }
  let txt;
  try { txt = await readLimited(r, LAPI_BANNED_MAX); }
  catch (e) { throw new Error('Liste des décisions LAPI illisible ou trop volumineuse (max 200 Mo) : ' + redact(e.message).slice(0, 200)); }
  let arr;
  try { arr = JSON.parse(txt); } catch { throw new Error('Réponse JSON invalide du LAPI (/v1/decisions)'); }
  txt = null;                                          // libère le tampon texte avant de parcourir le tableau
  if (!Array.isArray(arr)) throw new Error('Réponse inattendue du LAPI (/v1/decisions)');
  const out = new Set();
  for (const d of arr) if (d && (!skipImport || d.origin !== 'blocklist-import')) out.add(d.value);
  arr = null;
  return out;
}
async function feedValues(f) {
  if (f.api) return aipFetch();
  const headers = { 'User-Agent': 'crowdsec-ui' };
  let url = f.url;
  if (f.key === 'threatfox') {
    const k = TF_KEY();
    if (!k) throw new Error('Clé ThreatFox requise (THREATFOX_API_KEY)');
    url = tfUrl(k);
    headers['Auth-Key'] = k;
  }
  const r = await safeFetch(url, { redirect: 'error', signal: AbortSignal.timeout(60000), headers });
  if (!r.ok) {
    try { r.body?.cancel?.().catch?.(() => {}); } catch {}
    if (f.key === 'threatfox' && (r.status === 401 || r.status === 403)) throw new Error(`ThreatFox : clé refusée (HTTP ${r.status})`);
    throw new Error('HTTP ' + r.status);
  }
  const txt = await readLimited(r, C.FEED_MAX_BYTES);
  return [...new Set(parseFeed(txt, f))];
}

/*
 * Estimation par niveau (v3.8) : télécharge toutes les listes (sans rien envoyer au LAPI) et compte les IPs
 * UNIQUES de chaque niveau ; les listes se recoupent beaucoup, la somme brute surestimait d'un facteur 3 à 6.
 * « fresh » = IPs pas déjà bannies par CrowdSec (hors imports précédents), ce que l'import enverrait vraiment.
 * Recalculée au plus toutes les 12 h, à la demande depuis la page.
 */
const ESTF = 'blocklist-estimate.json', EST_TTL = 12 * 36e5;
function loadEst() {
  const raw = store.load(ESTF, {});
  const s = isObj(raw) ? raw : {};
  const lv = {};
  if (isObj(s.lv)) for (const [k, v] of Object.entries(s.lv)) if (typeof k === 'string' && isObj(v)) {
    const o = {};
    for (const f of ['u', 'known', 'feeds']) if (typeof v[f] === 'number' && Number.isFinite(v[f])) o[f] = v[f];
    if (typeof v.fresh === 'number' && Number.isFinite(v.fresh)) o.fresh = v.fresh; else if (v.fresh === null) o.fresh = null;
    lv[k] = o;
  }
  return { at: typeof s.at === 'number' && Number.isFinite(s.at) ? s.at : 0, lv };
}
let est = loadEst(), estRunning = false;
const inLevel = (lv, f) => f.custom || f.api || LEVEL_IDS[lv].has(f.id);
async function estimate() {
  if (estRunning || running) return;
  estRunning = true;
  try {
    const feeds = allFeeds().filter(f => f.key !== 'threatfox' || TF_KEY()), sets = new Map();
    await pool(feeds, C.FEED_CONCURRENCY, async f => {
      try { sets.set(f.id, f.api ? (aip.vals.length ? aip.vals : await aipFetch()) : await feedValues(f)); } catch {}
    });
    if (!sets.size) {                                  // aucun flux joignable : garder les chiffres précédents, réessayer dans 10 min
      est = { ...est, at: Date.now() - EST_TTL + 6e5 };
      await store.save.safe(ESTF, est);
      return;
    }
    let banned = null;
    try { banned = await lapiBanned(true); } catch (e) { console.error('blocklists estimate lapiBanned:', redact(e.message).slice(0, 200)); }
    const lv = {};
    for (const id of Object.keys(LEVELS)) {
      const u = new Set(); let known = 0, n = 0;
      for (const f of feeds) if (inLevel(id, f)) { n++; const v = sets.get(f.id); if (v) { known++; for (const x of v) u.add(x); } }
      let fresh = null;
      if (banned) { fresh = 0; for (const x of u) if (!banned.has(x)) fresh++; }
      lv[id] = { u: u.size, fresh, known, feeds: n };
    }
    est = { at: Date.now(), lv };
    await store.save.safe(ESTF, est);
  } finally { estRunning = false; }
}

const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const allFeeds = () => [
  ...FEEDS.map(([name, url, key, o]) => ({ id: slug(name), name, url, key, o: o || {} })),
  ...bl.custom.map(c => ({ id: 'c-' + c.id, name: c.name, url: c.url, key: 'custom', custom: 1, o: { c: c.c || '#', f: c.f } })),
  ...(aipKey() ? [{ id: AIP_ID, name: 'AbuseIPDB (API directe)', url: 'https://www.abuseipdb.com/', key: 'abuseipdb_api', api: 1, o: {} }] : []),
];
// Flux personnalisés et API AbuseIPDB : ajoutés volontairement, donc actifs quel que soit le niveau.
const feedOn = f => {
  if (f.key === 'threatfox' && !TF_KEY()) return false;   // clé Auth-Key obligatoire
  if (f.id in bl.over) return !!bl.over[f.id];
  if (f.key === 'custom' || f.api) return true;
  return LEVEL_IDS[bl.preset] ? LEVEL_IDS[bl.preset].has(f.id) : defOn(f.key, bl.preset);
};

/* ---------- Validation et normalisation strictes des valeurs de flux ---------- */
/** Private networks that a wide range (e.g. 192.0.0.0/8) would swallow although its own address is public. */
const LAN = ['172.16.0.0', '192.168.0.0', '169.254.0.0', '100.64.0.0'];

function ipv6ToBig(s) {
  s = s.toLowerCase();
  const lastColon = s.lastIndexOf(':');
  const tail = s.slice(lastColon + 1);
  if (tail.includes('.')) {
    const p = tail.split('.').map(Number);
    if (p.length !== 4 || p.some(x => !Number.isInteger(x) || x < 0 || x > 255)) return null;
    s = s.slice(0, lastColon + 1) + ((p[0] << 8) | p[1]).toString(16) + ':' + ((p[2] << 8) | p[3]).toString(16);
  }
  let groups;
  if (s.includes('::')) {
    const parts = s.split('::');
    if (parts.length !== 2) return null;
    const a = parts[0] ? parts[0].split(':') : [];
    const b = parts[1] ? parts[1].split(':') : [];
    const miss = 8 - a.length - b.length;
    if (miss < 1) return null;
    groups = [...a, ...Array(miss).fill('0'), ...b];
  } else groups = s.split(':');
  if (groups.length !== 8) return null;
  let n = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    n = (n << 16n) | BigInt(parseInt(g, 16));
  }
  return n;
}
function bigToIpv6(n) {
  const g = [];
  for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn));
  const full = g.map(x => x.toString(16)).join(':');
  try { return new URL('http://[' + full + ']/').hostname.slice(1, -1); } catch { return full; }
}
const intToIpv4 = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');

/** Valide et normalise une IP/CIDR vers la forme canonique (adresse réseau, IPv6 compressée, /32 et /128 retirés), ou null. */
function normCidr(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!s || s.length > 128 || s.includes('%')) return null;
  const p = parseCidr(s);
  if (!p) return null;
  const { a, m, t } = p;
  if (m !== null && m < (t === 4 ? 8 : 32)) return null;   // plage trop large
  if (isPrivateIp(a)) return null;
  let norm;
  if (t === 4) {
    if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(a)) return null;
    const o = a.split('.').map(Number);
    if (o.some(x => x > 255)) return null;
    const n = ((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0;
    let netA = a;
    if (m !== null && m < 32) { const mask = m === 0 ? 0 : (0xffffffff << (32 - m)) >>> 0; netA = intToIpv4((n & mask) >>> 0); }
    if (isPrivateIp(netA)) return null;
    if (m !== null && m < 16) {
      try {
        const blk = new net.BlockList(); blk.addSubnet(netA, m, 'ipv4');
        if (LAN.some(x => blk.check(x, 'ipv4'))) return null;
      } catch { return null; }
    }
    norm = (m === null || m === 32) ? netA : `${netA}/${m}`;
  } else {
    const n = ipv6ToBig(a);
    if (n === null) return null;
    if ((n >> 32n) === 0xffffn) return null;              // IPv4-mapped (::ffff:0:0/96)
    if ((n >> 32n) === 0n) return null;                   // ::, ::1, ::/96
    let netN = n;
    if (m !== null && m < 128) { const shift = BigInt(128 - m); netN = (n >> shift) << shift; }
    const netA = bigToIpv6(netN);
    if (isPrivateIp(netA)) return null;
    norm = (m === null || m === 128) ? netA : `${netA}/${m}`;
  }
  if (!norm || isPrivateIp(norm.split('/')[0])) return null;
  return norm;
}
function valid(v) { return normCidr(v) !== null; }

function parseFeed(text, f) {
  const o = f && isObj(f.o) ? f.o : {}, c = o.c === undefined ? '#' : o.c, out = [], seen = new Set();
  const avThreshold = o.av === undefined || o.av === null ? null : (Number.isFinite(Number(o.av)) ? Number(o.av) : 0.95);
  let fieldIdx = o.f || 0;
  for (let l of String(text ?? '').split(/\r?\n/)) {
    l = l.trim();
    if (!l) continue;
    if (o.q && /ioc_value/i.test(l)) {                     // en-tête CSV (commenté ou non) : retrouver la colonne ioc_value
      const hp = l.replace(/^#+\s*/, '').split(o.s || /\s+/).map(x => x.replace(/"/g, '').trim());
      const hi = hp.indexOf('ioc_value');
      if (hi >= 0) { fieldIdx = hi; continue; }
    }
    if (c && l.startsWith(c)) continue;
    if (c) l = l.split(c)[0].trim();
    if (!l) continue;
    const p = l.split(o.s || /\s+/);
    if (avThreshold !== null && !(parseFloat(p[2]) >= avThreshold)) continue;
    let v = (p[fieldIdx] || '').trim();
    if (o.q) {
      v = v.replace(/"/g, '').trim();
      let m;
      if ((m = /^\[([^\]]+)\]:(\d+)$/.exec(v))) { if (net.isIPv6(m[1]) === false) continue; v = m[1]; }
      else if ((m = /^\[([^\]]+)\]$/.exec(v))) { if (net.isIPv6(m[1]) === false) continue; v = m[1]; }
      else if ((m = /^(\d{1,3}(?:\.\d{1,3}){3}):(\d+)$/.exec(v))) {
        const port = Number(m[2]);
        if (net.isIPv4(m[1]) === false || port < 1 || port > 65535) continue;
        v = m[1];
      }
      // IPv6 non crochetée : « 2001:4860:4860::8888:443 » est une IPv6 valide, on ne retire pas le dernier groupe.
    }
    if (o.d) {
      if (p.length < 3 || net.isIP(p[0]) === 0 || !/^(0|[1-9]\d{0,2})$/.test(p[2])) continue;
      v = p[0] + '/' + p[2];
    }
    const nv = normCidr(v);
    if (nv && !seen.has(nv)) { seen.add(nv); out.push(nv); }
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
  if (estRunning) throw bad('Estimation déjà en cours', 409);
  running = true;
  const t0 = Date.now(), res = { at: t0, dry: !!dry, feeds: {}, pushed: 0, errors: 0, feedErrors: 0, skipped: 0 };
  try {
    let AL, ALraw;
    try { ALraw = []; for (const l of (await allowlists.getAL(true)).lists) for (const i of (l.items || [])) ALraw.push(i.value); AL = compileAllow(ALraw); }
    catch (e) {
      res.exErr = 'Allowlists indisponibles : ' + redact(e.message).slice(0, 300);
      res.errors++; res.feedErrors++;
      res.dur = Date.now() - t0;
      bl.last = res;
      bl.next = Date.now() + bl.interval * 60e3;           // éviter de retenter toutes les 30 s
      await store.save.safe(BLF, bl);
      return res;
    }
    let ex = new Set();
    try { ex = (await lapiBanned(false)) || ex; }
    catch (e) {
      res.exErr = 'Dédoublonnage LAPI : ' + redact(e.message).slice(0, 300);
      res.feedErrors++; res.errors++;
      console.error('blocklists lapiBanned:', redact(e.message).slice(0, 200));
    }
    // Renewal margin: two intervals, but never more than half the ban duration, or every run would push everything again.
    const iv = Math.min(bl.interval * 12e4, durMs(bl.duration) / 2), seen = new Set(), max = bl.max || (bl.preset === 'embedded' ? 15000 : 0);
    const rawBatch = Number(bl.batch);
    const batchSize = !Number.isFinite(rawBatch) || rawBatch <= 0 ? 1000 : Math.min(5000, Math.max(1, Math.round(rawBatch)));
    // Max applies to all active imports, not to each run: start from those already in place and not due for renewal.
    let total = max ? Object.values(imp).filter(t => t > Date.now() + iv).length : 0;
    const feeds = allFeeds().filter(feedOn);
    progress = { done: 0, total: feeds.length, current: [], pushed: 0 };
    let lastImpSave = 0;
    const saveImp = async force => {
      if (dry) return;
      const now = Date.now();
      if (!force && now - lastImpSave < 5000) return;
      lastImpSave = now;
      await store.save.safe(BLS, imp);
    };
    await pool(feeds, C.FEED_CONCURRENCY, async f => {
      const ft = Date.now();
      const st = res.feeds[f.id] = { n: 0, new: 0, skipped: 0, pushed: 0 };
      progress.current.push(f.name);
      try {
        const vals = await feedValues(f);
        st.n = vals.length;
        const fresh = [];
        for (const v of vals) {
          if (seen.has(v)) { st.skipped++; res.skipped++; continue; }
          seen.add(v);
          const lim = Date.now() + iv, due = imp[v] && imp[v] <= lim;       // our own import about to expire: renew it although the LAPI still has it
          if ((ex.has(v) && !due) || imp[v] > lim || allowed(v, AL, ALraw)) { st.skipped++; res.skipped++; continue; }
          if (max && total >= max) break;
          fresh.push(v); total++;
        }
        st.new = fresh.length;
        if (!dry) for (let i = 0; i < fresh.length; i += batchSize) {
          const b = fresh.slice(i, i + batchSize);
          try {
            await pushBatch(b, f);
            const until = Date.now() + durMs(bl.duration);
            b.forEach(v => { imp[v] = until; });
            res.pushed += b.length; st.pushed += b.length; progress.pushed = res.pushed;
            await saveImp(false);
          } catch (e) { res.errors += b.length; st.err = redact(e.message).slice(0, 500); }
        }
        if (st.pushed > 0) await saveImp(true);
      } catch (e) {
        st.err = redact(e.cause?.code || e.message).slice(0, 500);
        res.feedErrors++; res.errors++;
      }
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
    if (!dry) { bl.next = Date.now() + bl.interval * 6e4; await store.save.safe(BLS, imp); }
    await store.save.safe(BLF, bl);
    clearCache();
    if (bl.channel && !dry) {
      try { await notify.notify({ channel: bl.channel, name: 'Blocklists' }, 'Import blocklists', `${res.pushed} IPs envoyées, ${res.skipped} ignorées, ${res.errors} erreurs (${Math.round(res.dur / 1000)} s)`); }
      catch (e) { console.error('blocklists notify:', redact(e.message).slice(0, 200)); }
    }
    return res;
  } finally { running = false; progress = null; }
}

function view(ro = false) {
  // Ne pas lancer de téléchargement de flux depuis une requête lecture seule / non-admin.
  if (!ro && !C.RO && Date.now() - est.at > EST_TTL && !estRunning && !running) {
    est.at = Date.now() - EST_TTL + 6e5;
    estimate().catch(e => console.error('blocklists estimate:', e.message));   // nouvel essai au plus tôt dans 10 min
  }
  const feeds = allFeeds(), usable = feeds.filter(f => f.key !== 'threatfox' || TF_KEY());
  return {
    cfg: { enabled: bl.enabled, preset: bl.preset, duration: bl.duration, interval: bl.interval, max: bl.max, channel: bl.channel },
    channels: notify.channelNames(),
    feeds: feeds.map(f => ({
      id: f.id, name: f.name, url: maskUrl(f.url), custom: !!f.custom, on: feedOn(f),
      last: bl.fs[f.id] || bl.last?.feeds?.[f.id] || null,
      ...(f.key === 'threatfox' && !TF_KEY() ? { requiresKey: 'THREATFOX_API_KEY' } : {}),
    })),
    last: bl.last && { at: bl.last.at, dry: bl.last.dry, pushed: bl.last.pushed, errors: bl.last.errors, feedErrors: bl.last.feedErrors || 0, skipped: bl.last.skipped, dur: bl.last.dur, exErr: bl.last.exErr, uniq: bl.last.uniq },
    running, progress, total: Object.keys(imp).length, next: bl.next, bouncerKey: !!C.LAPI_BOUNCER_KEY,
    // Par niveau : nombre de flux et IPs uniques (dernière estimation ; voir estimate()).
    levels: Object.keys(LEVELS).map(id => ({ id, feeds: usable.filter(f => inLevel(id, f)).length, ...(est.lv[id] ? { est: est.lv[id].u, fresh: est.lv[id].fresh, known: est.lv[id].known, estFeeds: est.lv[id].feeds } : {}) })),
    estAt: est.at, estRunning,
    aipdb: { configured: !!aipKey(), fromEnv: !!C.ABUSEIPDB_API_KEY, conf: aip.conf, limit: aip.limit, every: aip.every, at: aip.at, n: aip.vals.length, err: aip.err, calls: aip.calls?.d === today() ? aip.calls.n : 0 },
    overrides: Object.keys(bl.over).length,
  };
}

async function op(b) {
  if (!isObj(b)) throw bad('Requête invalide');
  if (b.op === 'cfg') {
    if (typeof b.preset !== 'string' || !PRESETS.includes(b.preset)) throw bad('Preset invalide');
    const duration = String(b.duration || '').trim();
    if (!validDuration(duration)) throw bad('Durée invalide (ex : 24h, 7d)');
    const channel = b.channel === undefined || b.channel === null ? '' : b.channel;
    if (typeof channel !== 'string') throw bad('Canal de notification invalide');
    if (channel && !notify.hasChannel(channel)) throw bad('Canal de notification inconnu');
    const interval = intIn(b.interval, 60, 5, 1440), max = intIn(b.max, 0, 0, 5000000);
    if (durMs(duration) <= interval * 60e3) throw bad("Durée du ban doit être supérieure à l'intervalle");
    const oldInterval = bl.interval;
    if (b.preset !== bl.preset) bl.over = {};
    Object.assign(bl, { enabled: !!b.enabled, preset: b.preset, duration, interval, max, channel });
    if (bl.interval < oldInterval) bl.next = Math.min(bl.next, Date.now() + bl.interval * 6e4);  // shorter interval: applies now, not after the old one
    if (bl.enabled && !bl.next) bl.next = 1;
  } else if (b.op === 'toggle') {
    if (typeof b.id !== 'string' || !allFeeds().some(f => f.id === b.id)) throw bad('Flux inconnu', 404);
    bl.over[b.id] = !!b.on;
  } else if (b.op === 'addCustom') {
    const url = typeof b.url === 'string' ? b.url.trim() : '';
    if (!httpUrl(url) || isMetadataUrl(url)) throw bad('URL invalide (http(s)://…)');
    if (b.name !== undefined && typeof b.name !== 'string') throw bad('Nom invalide');
    if (b.c !== undefined && typeof b.c !== 'string') throw bad('Commentaire invalide');
    if (typeof b.c === 'string' && /[\u0000-\u001f\u007f]/.test(b.c)) throw bad('Caractère de commentaire invalide');
    if (bl.custom.length >= 50) throw bad('50 flux personnalisés maximum');
    const c = b.c === undefined || b.c === '' ? '#' : b.c.slice(0, 3);
    let id = '';
    for (let n = 0; n < 100; n++) {
      id = Math.random().toString(36).slice(2, 7);
      if (id && !bl.custom.some(x => x.id === id)) break;
      id = '';
    }
    if (!id) {                                             // repli déterministe si le tirage aléatoire collisionne sans cesse
      let n = bl.custom.length + 1;
      do { id = 'f' + n.toString(36); n++; } while (bl.custom.some(x => x.id === id));
    }
    bl.custom.push({ id, name: cleanText(b.name, 40) || 'Flux perso', url, c, f: intIn(b.f, 0, 0, 50) });
  } else if (b.op === 'delCustom') {
    if (typeof b.id !== 'string') throw bad('Flux inconnu', 404);
    const id = b.id, key = id.startsWith('c-') ? id : 'c-' + id;
    bl.custom = bl.custom.filter(c => 'c-' + c.id !== id && c.id !== id);
    delete bl.over[id]; delete bl.over[key];
    delete bl.fs[id]; delete bl.fs[key];
  } else if (b.op === 'run') {
    if (running) throw bad('Import déjà en cours', 409);
    if (estRunning) throw bad('Estimation déjà en cours', 409);
    runNow(!!b.dry).catch(e => console.error('blocklists:', e.message));
    await new Promise(r => setTimeout(r, 200));
    return { ok: 1 };
  } else if (b.op === 'estimate') {
    if (estRunning) throw bad('Estimation déjà en cours', 409);
    if (running) throw bad('Import déjà en cours', 409);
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
    imp = {}; await store.save(BLS, imp); clearCache();
  } else throw bad('Opération inconnue');
  await saveCfg();
  return { ok: 1 };
}

function start() {
  setInterval(() => {
    if (!C.RO && bl.enabled && !running && !estRunning && Date.now() >= bl.next) runNow().catch(e => console.error('blocklists:', e.message));
  }, 3e4).unref?.();
}

module.exports = {
  view, op, start, isRunning: () => running, last: () => bl.last,
  // exportés pour les tests
  _: { valid, normCidr, parseFeed, allFeeds, feedValues, aipFetch, lapiBanned, runNow, estimate, FEEDS, LEVELS, TF_KEY },
};
