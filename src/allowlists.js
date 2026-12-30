'use strict';
// Allowlists CrowdSec (lecture LAPI, écriture cscli) et suivi DDNS des noms de domaine.
const net = require('net');
const dns = require('dns').promises;
const C = require('./config');
const store = require('./store');
const docker = require('./docker');
const cloudflare = require('./cloudflare');
const { lapi, lapiDelete, clearCache } = require('./lapi');
const { bad, parseCidr, canonIp, NAME, DOM, validDuration, cliText, withLock, singleFlight, isTooBroad, isIpOrCidr, redact } = require('./util');

const DDNS_FILE = 'ddns.json';
let DDNS = store.load(DDNS_FILE, []);
if (!Array.isArray(DDNS)) DDNS = [];
DDNS = DDNS.filter(e => e && typeof e === 'object' && !Array.isArray(e) && typeof e.list === 'string' && typeof e.domain === 'string')
  .map(e => {
    const out = { ...e, list: e.list.trim(), domain: e.domain.trim().toLowerCase() };
    out.ips = Array.isArray(e.ips) ? e.ips.filter(x => typeof x === 'string') : [];
    if (Array.isArray(e.off)) out.off = e.off.filter(x => typeof x === 'string');
    else delete out.off;                        // absent = entrée ancienne, migration au prochain sync
    if (Array.isArray(e.del)) out.del = e.del.filter(x => typeof x === 'string');
    else delete out.del;
    if (out.description !== undefined && typeof out.description !== 'string') delete out.description;
    if (out.error !== undefined && typeof out.error !== 'string') out.error = null;
    return out;
  });
const health = { last: 0, running: false, errors: 0, ok: null };
const saveD = () => store.save(DDNS_FILE, DDNS, true);
async function persistDdns() { try { await saveD(); } catch (e) { console.error('ddns save:', e.message); } }
const LOCK = 'allowlists';

async function ensureList(name) {
  const l = await lapi('/v1/allowlists');
  const list = Array.isArray(l) ? l : [];
  if (!list.some(x => x && x.name === name)) {
    await docker.cscli(['allowlists', 'create', name, '-d', 'Géré par crowdsec-ui']);
    clearCache();
  }
}

/** État d'une allowlist : { exists: true, items } / { exists: false, items: [] } / null si le LAPI ne répond pas. */
async function listState(name) {
  try {
    const res = await getAL(true);
    const lists = Array.isArray(res?.lists) ? res.lists : [];
    const l = lists.find(x => x && x.name === name);
    if (!l) return { exists: false, items: [] };
    return { exists: true, items: Array.isArray(l.items) ? l.items : [] };
  } catch { return null; }
}
/** IPs of a DDNS entry it may remove: not used by another domain of the list, and not added by hand (description without « ddns: »). */
function removable(e, ips, items) {
  if (!Array.isArray(items)) return [];
  const others = new Set(DDNS.filter(x => x !== e && x.list === e.list).flatMap(x => Array.isArray(x.ips) ? x.ips : []));
  return (Array.isArray(ips) ? ips : []).filter(i =>
    !others.has(i) && items.some(x => x && x.value === i && String(x.description || '').startsWith('ddns:')));
}

/** Lève les décisions des IPs indiquées et retente celles en attente (e.del) ; un échec n'interrompt pas le sync. */
async function unbanIps(e, candidates) {
  const pending = [...new Set([...(Array.isArray(e.del) ? e.del : []), ...(Array.isArray(candidates) ? candidates : [])])]
    .filter(i => typeof i === 'string' && i);
  if (!pending.length) { e.del = []; return; }
  const failed = [];
  for (const i of pending) {
    try {
      await lapiDelete('/v1/decisions?' + (i.includes('/') ? 'range=' : 'ip=') + encodeURIComponent(i), ['decisions', 'delete', i.includes('/') ? '--range' : '--ip', i]);
    } catch (x) {
      failed.push(i);
      console.error(`ddns: levée de décision en échec pour ${i} : ${redact(x?.message || String(x)).slice(0, 200)}`);
    }
  }
  e.del = failed;
  clearCache();
}

async function syncDdns(e) {
  const old = Array.isArray(e.ips) ? e.ips.filter(i => typeof i === 'string') : [];
  const hadOff = Array.isArray(e.off);
  if (!hadOff) delete e.off;                          // préserve l'absence pour la migration (liste/entrée ancienne)
  if (!Array.isArray(e.del)) e.del = [];
  const look = async fam => {
    try {
      const ips = await (fam === 4 ? dns.resolve4 : dns.resolve6)(e.domain);
      return { ok: true, ips: Array.isArray(ips) ? ips : [] };
    } catch (x) { return { ok: ['ENODATA', 'ENOTFOUND'].includes(x.code), ips: [], code: x.code }; }
  };
  const [r4, r6] = await Promise.all([look(4), look(6)]);
  const ips = [...new Set([...(r4.ips || []), ...(r6.ips || [])])];
  e.checked = Date.now();
  const state = await listState(e.list);

  if (!ips.length) {
    e.error = 'Résolution DNS échouée';
    const authEmpty = r4.ok && r6.ok;                 // ENODATA/ENOTFOUND : réponse DNS vide autoritaire
    if (authEmpty && state !== null) {
      const rm = removable(e, old, state.items);
      if (rm.length) await docker.cscli(['allowlists', 'remove', e.list, ...rm]);
      e.ips = [];
      e.off = [];
      if (old.length) e.changed = Date.now();
      if (rm.length) clearCache();
      await unbanIps(e, []);
      await persistDdns();
    } else {
      // Erreur DNS transitoire ou LAPI indisponible : on ne supprime rien.
      await unbanIps(e, []);
      await persistDdns();
    }
    return;
  }

  const partial = !r4.ok || !r6.ok;
  e.error = partial ? 'Résolution DNS partielle' : null;
  const fresh = ips.filter(i => !old.includes(i));
  // Each family is judged on its own answer: a failing AAAA lookup must not keep outdated IPv4 addresses, and vice versa.
  const famOk = i => (i.includes(':') ? r6.ok : r4.ok);
  const gone = old.filter(i => !ips.includes(i) && famOk(i));
  let have, rm;
  if (state === null) {
    // LAPI/jointure allowlists indisponible : ne rien supprimer et ne pas marquer off.
    have = i => old.includes(i);
    rm = [];
    if (hadOff) e.off = e.off.filter(i => ips.includes(i));
  } else if (!state.exists) {
    // Liste disparue/réinitialisée : tout est à recréer et off ne doit pas bloquer.
    have = () => false;
    rm = [];
    e.off = [];
  } else {
    have = i => state.items.some(x => x && x.value === i);
    // Entries saved before v3.12 did not record manual removals: a tracked IP missing from the list was removed on purpose.
    if (!hadOff) e.off = old.filter(i => !have(i));
    e.off = e.off.filter(i => ips.includes(i));         // removed by hand: not added back
    rm = removable(e, gone, state.items);
  }
  // Compared with the real list, so entries lost on the CrowdSec side (new database, expiry) come back.
  const off = Array.isArray(e.off) ? e.off : [];
  const add = ips.filter(i => !have(i) && !off.includes(i));
  if (add.length) {
    await ensureList(e.list);
    await docker.cscli(['allowlists', 'add', e.list, ...add, '-d', 'ddns:' + e.domain]);
    clearCache();
  }
  if (rm.length) {
    await docker.cscli(['allowlists', 'remove', e.list, ...rm]);
    clearCache();
  }
  await unbanIps(e, [...fresh, ...add]);
  e.ips = [...ips, ...old.filter(i => !ips.includes(i) && !famOk(i))];
  if (fresh.length || gone.length || add.length || rm.length) e.changed = Date.now();
  await persistDdns();
}

const syncAll = singleFlight(() => {
  if (C.RO) return Promise.resolve();
  return withLock(LOCK, async () => {
    health.running = true;
    let errors = 0;
    try {
      for (const e of DDNS) {
        try { await syncDdns(e); } catch (x) { e.error = redact(x?.message || String(x)).slice(0, 300); }
        if (e.error) errors++;
      }
    } finally {
      Object.assign(health, { running: false, last: Date.now(), errors, ok: errors === 0 });
      await store.save.safe(DDNS_FILE, DDNS, true);
    }
  });
});

async function getAL(strict) {
  let l = await lapi('/v1/allowlists?with_content=true');
  if (!Array.isArray(l)) l = [];
  l = await Promise.all(l.filter(x => x && typeof x === 'object').map(async x => {
    let it = x.items || x.Items;
    if (!it) {
      const d = await lapi('/v1/allowlists/' + encodeURIComponent(x.name) + '?with_content=true').catch(e => { if (strict) throw e; return null; });
      it = d?.items || d?.Items;
    }
    it = Array.isArray(it) ? it : [];
    return { name: x.name, description: x.description, items: it.filter(i => i && typeof i === 'object').map(i => ({ value: i.value, description: i.description, expiration: i.expiration, created_at: i.created_at })) };
  }));
  return { lists: l, ddns: DDNS, docker: docker.socketExists() };
}

function add(input) {
  const { list, value: rawValue, description, expiration: rawExpiration } = input || {};
  for (const [k, v] of Object.entries({ list, value: rawValue, description, expiration: rawExpiration })) {
    if (v !== undefined && typeof v !== 'string') throw bad(`Champ ${k} invalide`);
  }
  if (typeof list !== 'string' || !NAME.test(list)) throw bad('Nom de liste invalide');
  let value = String(rawValue || '').trim();
  const expiration = String(rawExpiration || '').trim();
  if (expiration && !validDuration(expiration)) throw bad('Expiration invalide (ex : 7d)');
  const desc = cliText(description, 120);
  if (isIpOrCidr(value) && isTooBroad(value)) throw bad('Plage trop large (minimum /8 en IPv4, /32 en IPv6)');
  if (!isIpOrCidr(value) && !DOM.test(value)) throw bad('Valeur invalide : IP, CIDR ou nom de domaine attendu');
  const isIp = isIpOrCidr(value);
  if (!isIp && expiration) throw bad('Expiration non prise en charge pour un domaine');
  return withLock(LOCK, async () => {
    await ensureList(list);
    if (isIp) {
      const a = ['allowlists', 'add', list, value];
      if (desc) a.push('-d', desc);
      if (expiration) a.push('-e', expiration);
      await docker.cscli(a);
      clearCache();                                     // l'allowlist a changé, même si la levée de décision échoue
      try {
        await lapiDelete('/v1/decisions?' + (value.includes('/') ? 'range=' : 'ip=') + encodeURIComponent(value), ['decisions', 'delete', value.includes('/') ? '--range' : '--ip', value]);
      } catch (x) {
        clearCache();
        throw bad(`IP ajoutée à l'allowlist mais levée de la décision impossible : ${redact(x?.message || String(x)).slice(0, 200)}`, 502);
      }
      clearCache();
      return { ok: 1 };
    }
    value = value.toLowerCase();
    const existing = DDNS.find(e => e.list === list && e.domain === value);
    if (existing) {
      if (description !== undefined) existing.description = desc;
      await syncDdns(existing);
      await saveD();
      return { ok: 1 };
    }
    const e = { list, domain: value, ips: [], description: desc };
    await syncDdns(e);
    DDNS.push(e);
    await saveD();
    return { ok: 1 };
  });
}

/**
 * Adds the missing Cloudflare ranges to the « cloudflare » allowlist (created if needed, an existing « Cloudflare » is reused),
 * then lifts the bans that touch them: an allowlist does not cover decisions already in place on every CrowdSec version.
 * Can be run again at any time. Entries are never removed.
 */
async function addCloudflare() {
  const { ranges, source } = await cloudflare.getRanges();
  return withLock(LOCK, async () => {
    const lists = (await getAL(true)).lists.filter(l => typeof l.name === 'string' && l.name.toLowerCase() === 'cloudflare');
    const cur = lists.find(l => l.name === 'cloudflare') || lists[0];
    const list = cur ? cur.name : 'cloudflare';
    const have = new Set((cur ? cur.items : []).map(i => cloudflare.canonCidr(i.value)));
    const missing = ranges.filter(r => !have.has(r));
    if (!cur) await docker.cscli(['allowlists', 'create', list, '-d', 'Cloudflare edge ranges']);
    try { if (missing.length) await docker.cscli(['allowlists', 'add', list, ...missing, '-d', 'Cloudflare']); }
    finally { clearCache(); }
    let unbanErrors = 0;
    for (const r of ranges) {
      try {
        // « range= » alone matches the decisions containing the range, « contains=false » those inside it (single edge IPs).
        const q = '/v1/decisions?range=' + encodeURIComponent(r);
        await lapiDelete(q, ['decisions', 'delete', '--range', r]);
        await lapiDelete(q + '&contains=false', ['decisions', 'delete', '--range', r, '--contained']);
      } catch (x) {
        unbanErrors++;
        console.error(`cloudflare: decisions not lifted for ${r}: ${redact(x?.message || String(x)).slice(0, 200)}`);
      }
    }
    clearCache();
    return { ok: 1, list, added: missing.length, total: ranges.length, source, unbanErrors };
  });
}

/** Vrai si l'IP résolue est couverte par la valeur retirée (égalité canonique ou plage CIDR). */
function coversValue(value, ip) {
  const c = canonIp(ip);
  const p = parseCidr(value);
  if (!c || !p) return false;
  if (p.m === null) return canonIp(p.a) === c;
  const t = net.isIP(c);
  if (t !== p.t) return false;
  try {
    const bl = new net.BlockList();
    bl.addSubnet(canonIp(p.a) || p.a, p.m, p.t === 4 ? 'ipv4' : 'ipv6');
    return bl.check(c, p.t === 4 ? 'ipv4' : 'ipv6');
  } catch { return false; }
}

function remove(input) {
  const { list, value: raw } = input || {};
  if (typeof list !== 'string' || typeof raw !== 'string' || !NAME.test(list) || !isIpOrCidr(raw)) throw bad('Paramètres invalides');
  const value = raw.trim();
  return withLock(LOCK, async () => {
    await docker.cscli(['allowlists', 'remove', list, value]);
    clearCache();
    let changed = false;
    for (const e of DDNS) {
      if (e.list !== list || !Array.isArray(e.ips)) continue;
      const covered = e.ips.filter(ip => coversValue(value, ip));
      if (!covered.length) continue;
      e.off = [...new Set([...(Array.isArray(e.off) ? e.off : []), ...covered])];
      changed = true;
    }
    if (changed) await saveD();
    return { ok: 1 };
  });
}

function create(input) {
  const { name, description } = input || {};
  if (typeof name !== 'string' || !NAME.test(name)) throw bad('Nom invalide (lettres, chiffres, . _ -)');
  if (description !== undefined && typeof description !== 'string') throw bad('Description invalide');
  return withLock(LOCK, async () => {
    await docker.cscli(['allowlists', 'create', name, '-d', cliText(description, 120) || 'créée via web-ui']);
    clearCache();
    return { ok: 1 };
  });
}

/** Supprime une allowlist entière (cscli allowlists delete) et arrête le suivi DDNS qui l'alimentait. */
function deleteList(input) {
  const { name } = input || {};
  if (typeof name !== 'string' || !NAME.test(name)) throw bad('Nom invalide');
  return withLock(LOCK, async () => {
    await docker.cscli(['allowlists', 'delete', name]);
    clearCache();
    const before = DDNS.length;
    for (let i = DDNS.length - 1; i >= 0; i--) if (DDNS[i].list === name) DDNS.splice(i, 1);   // sinon la synchro DDNS recréerait la liste
    if (DDNS.length !== before) await saveD();
    return { ok: 1, ddnsRemoved: before - DDNS.length };
  });
}

function ddnsDelete(rawList, rawDomain) {
  const list = typeof rawList === 'string' ? rawList.trim() : '';
  const domain = typeof rawDomain === 'string' ? rawDomain.trim().toLowerCase() : '';
  if (!NAME.test(list) || !DOM.test(domain)) throw bad('Paramètres invalides');
  return withLock(LOCK, async () => {
    const i = DDNS.findIndex(e => e.list === list && String(e.domain || '').toLowerCase() === domain);
    if (i < 0) throw bad('Introuvable', 404);
    const e = DDNS[i];
    const ips = Array.isArray(e.ips) ? e.ips : [];
    const st = ips.length ? await listState(e.list) : null;
    const rm = st ? removable(e, ips, st.items) : [];
    if (rm.length) {
      await docker.cscli(['allowlists', 'remove', e.list, ...rm]);
      clearCache();
    }
    DDNS.splice(i, 1);
    await saveD();
    return { ok: 1 };
  });
}

function start() {
  // Checked every 5 s against the last sync, so an interval changed in Settings applies at once, not after the old wait.
  setInterval(() => {
    if (!syncAll.isRunning() && Date.now() - health.last >= C.DDNS_INTERVAL * 1000) syncAll().catch(e => console.error('ddns:', e.message));
  }, 5000).unref?.();
}

module.exports = { getAL, add, addCloudflare, remove, create, deleteList, ddnsDelete, syncAll, start, health, check: q => lapi('/v1/allowlists/check/' + encodeURIComponent(q)) };
