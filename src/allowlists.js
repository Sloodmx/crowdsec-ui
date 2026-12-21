'use strict';
// Allowlists CrowdSec (lecture LAPI, écriture cscli) et suivi DDNS des noms de domaine.
const dns = require('dns').promises;
const C = require('./config');
const store = require('./store');
const runtime = require('./runtime');
const { lapi, lapiDelete, clearCache } = require('./lapi');
const { bad, isIpOrCidr, NAME, DOM, validDuration, cliText, withLock, singleFlight, isTooBroad } = require('./util');

const DDNS_FILE = 'ddns.json';
let DDNS = store.load(DDNS_FILE, []);
if (!Array.isArray(DDNS)) DDNS = [];
const health = { last: 0, running: false, errors: 0 };
const saveD = () => store.save(DDNS_FILE, DDNS, true);
const LOCK = 'allowlists';

async function ensureList(name) {
  const l = await lapi('/v1/allowlists');
  if (!(l || []).some(x => x.name === name)) await runtime.cscli(['allowlists', 'create', name, '-d', 'Géré par crowdsec-ui']);
}

async function syncDdns(e) {
  const look = async fam => {
    try { return { ok: true, ips: await (fam === 4 ? dns.resolve4 : dns.resolve6)(e.domain) }; }
    catch (x) { return { ok: ['ENODATA', 'ENOTFOUND'].includes(x.code), ips: [] }; }
  };
  const [r4, r6] = await Promise.all([look(4), look(6)]);
  const ips = [...new Set([...(r4.ips || []), ...(r6.ips || [])])];
  e.checked = Date.now();
  if (!ips.length) { e.error = 'Résolution DNS échouée'; return; }
  const partial = !r4.ok || !r6.ok;
  e.error = partial ? 'Résolution DNS partielle' : null;
  const old = e.ips || [], add = ips.filter(i => !old.includes(i)), rm = old.filter(i => !ips.includes(i));
  if (add.length) {
    await ensureList(e.list);
    await runtime.cscli(['allowlists', 'add', e.list, ...add, '-d', 'ddns:' + e.domain]);
    for (const i of add) await lapiDelete('/v1/decisions?' + (i.includes('/') ? 'range=' : 'ip=') + encodeURIComponent(i), ['decisions', 'delete', i.includes('/') ? '--range' : '--ip', i]).catch(() => {});
  }
  if (rm.length && !partial) await runtime.cscli(['allowlists', 'remove', e.list, ...rm]);
  e.ips = partial ? [...new Set([...old, ...ips])] : ips;
  if (add.length || (rm.length && !partial)) e.changed = Date.now();
}

const syncAll = singleFlight(() => {
  if (C.RO) return Promise.resolve();
  return withLock(LOCK, async () => {
    health.running = true;
    let errors = 0;
    try {
      for (const e of DDNS) { try { await syncDdns(e); } catch (x) { e.error = x.message.slice(0, 300); } if (e.error) errors++; }
    } finally {
      Object.assign(health, { running: false, last: Date.now(), errors });
      saveD();
    }
  });
});

async function getAL(strict) {
  let l = await lapi('/v1/allowlists?with_content=true') || [];
  l = await Promise.all(l.map(async x => {
    let it = x.items || x.Items;
    if (!it) {
      const d = await lapi('/v1/allowlists/' + encodeURIComponent(x.name) + '?with_content=true').catch(e => { if (strict) throw e; return null; });
      it = d?.items || d?.Items;
    }
    it = Array.isArray(it) ? it : [];
    return { name: x.name, description: x.description, items: it.map(i => ({ value: i.value, description: i.description, expiration: i.expiration, created_at: i.created_at })) };
  }));
  return { lists: l, ddns: DDNS, docker: runtime.socketExists() };
}

function add({ list, value, description, expiration }) {
  if (!NAME.test(list || '')) throw bad('Nom de liste invalide');
  value = String(value || '').trim();
  expiration = String(expiration || '').trim();
  if (expiration && !validDuration(expiration)) throw bad('Expiration invalide (ex : 7d)');
  const desc = cliText(description, 120);
  if (isIpOrCidr(value) && isTooBroad(value)) throw bad('Plage trop large (minimum /8 en IPv4, /32 en IPv6)');
  if (!isIpOrCidr(value) && !DOM.test(value)) throw bad('Valeur invalide : IP, CIDR ou nom de domaine attendu');
  return withLock(LOCK, async () => {
    await ensureList(list);
    if (isIpOrCidr(value)) {
      const a = ['allowlists', 'add', list, value];
      if (desc) a.push('-d', desc);
      if (expiration) a.push('-e', expiration);
      await runtime.cscli(a);
      await lapiDelete('/v1/decisions?' + (value.includes('/') ? 'range=' : 'ip=') + encodeURIComponent(value), ['decisions', 'delete', value.includes('/') ? '--range' : '--ip', value]).catch(() => {});
      clearCache();
    } else {
      value = value.toLowerCase();
      if (!DDNS.some(e => e.list === list && e.domain === value)) {
        const e = { list, domain: value, ips: [] };
        DDNS.push(e);
        try { await syncDdns(e); } finally { saveD(); }
      }
    }
    return { ok: 1 };
  });
}

function remove({ list, value }) {
  if (!NAME.test(list || '') || !isIpOrCidr(value || '')) throw bad('Paramètres invalides');
  return withLock(LOCK, () => runtime.cscli(['allowlists', 'remove', list, String(value).trim()]));
}

function create({ name, description }) {
  if (!NAME.test(name || '')) throw bad('Nom invalide (lettres, chiffres, . _ -)');
  return withLock(LOCK, () => runtime.cscli(['allowlists', 'create', name, '-d', cliText(description, 120) || 'créée via web-ui']));
}

/** Supprime une allowlist entière (cscli allowlists delete) et arrête le suivi DDNS qui l'alimentait. */
function deleteList({ name }) {
  if (!NAME.test(name || '')) throw bad('Nom invalide');
  return withLock(LOCK, async () => {
    await runtime.cscli(['allowlists', 'delete', name]);
    const before = DDNS.length;
    for (let i = DDNS.length - 1; i >= 0; i--) if (DDNS[i].list === name) DDNS.splice(i, 1);   // sinon la synchro DDNS recréerait la liste
    if (DDNS.length !== before) await saveD();
    return { ok: 1, ddnsRemoved: before - DDNS.length };
  });
}

function ddnsDelete(list, domain) {
  return withLock(LOCK, async () => {
    const i = DDNS.findIndex(e => e.list === list && e.domain === domain);
    if (i < 0) throw bad('Introuvable', 404);
    const e = DDNS[i];
    if (e.ips?.length) await runtime.cscli(['allowlists', 'remove', e.list, ...e.ips]);
    DDNS.splice(i, 1);
    await saveD();
  });
}

function start() {
  // Boucle relancée à chaque tour : un intervalle modifié dans Paramètres s'applique au tour suivant.
  const loop = () => setTimeout(() => syncAll().catch(e => console.error('ddns:', e.message)).finally(loop), C.DDNS_INTERVAL * 1000).unref?.();
  loop();
  setTimeout(() => syncAll().catch(e => console.error('ddns:', e.message)), 5000);
}

module.exports = { getAL, add, remove, create, deleteList, ddnsDelete, syncAll, start, health, check: q => lapi('/v1/allowlists/check/' + encodeURIComponent(q)) };
