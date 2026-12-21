'use strict';
// Utilitaires partagés : erreurs HTTP, validations, verrous, lecture plafonnée, masquage des secrets.
const net = require('net');

const bad = (m, s = 400) => { const e = new Error(m); e.status = s; return e; };

/* ---------- Validations ---------- */
function isIpOrCidr(v) {
  const [a, m] = String(v ?? '').trim().split('/');
  const t = net.isIP(a);
  if (!t) return false;
  if (m === undefined) return true;
  return /^\d{1,3}$/.test(m) && +m <= (t === 4 ? 32 : 128);
}
const DUR = /^\d{1,6}[smhd]$/;
const durMs = d => {
  const m = String(d).match(/^(\d+)([smhd])$/);
  return m ? +m[1] * { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[2]] : 864e5;
};
const MAX_DUR_MS = 3650 * 864e5;
const validDuration = d => typeof d === 'string' && DUR.test(d) && durMs(d) > 0 && durMs(d) <= MAX_DUR_MS;
const NAME = /^\w[\w.-]{0,63}$/;
const DOM = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;
const HEADER_NAME = /^[A-Za-z0-9-]{1,64}$/;

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const o = ip.split('.').map(Number);
    return o[0] === 0 || o[0] === 10 || o[0] === 127 || o[0] >= 224 || (o[0] === 172 && o[1] >= 16 && o[1] <= 31) ||
      (o[0] === 192 && o[1] === 168) || (o[0] === 169 && o[1] === 254) || (o[0] === 100 && o[1] >= 64 && o[1] <= 127);
  }
  if (net.isIPv6(ip)) return /^(::1?$|fe80|fc|fd)/i.test(ip);
  return false;
}
function httpUrl(u, max = 2048) {
  const s = String(u ?? '');
  if (!s || s.length > max) return false;
  try { const x = new URL(s); return x.protocol === 'http:' || x.protocol === 'https:'; } catch { return false; }
}
/** Plage trop large pour un ban manuel ou un flux : IPv4 < /8, IPv6 < /32 (ex. 0.0.0.0/0 bannirait tout Internet). */
function isTooBroad(v) {
  const [a, m] = String(v ?? '').split('/');
  if (m === undefined) return false;
  return net.isIP(a) === 4 ? +m < 8 : +m < 32;
}
/** URL pointant vers un service de métadonnées cloud (SSRF) : 169.254.0.0/16, fd00:ec2::254, noms connus. */
function isMetadataUrl(u) {
  try {
    let h = new URL(String(u)).hostname.replace(/^\[|\]$/g, '').toLowerCase();
    // IPv4-mapped IPv6 (::ffff:a9fe:a9fe or ::ffff:169.254.x.x) reaches the same IPv4 host: check the IPv4 form.
    const m = h.match(/^(?:0{0,4}:){0,4}:?:ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (m) { const a = parseInt(m[1], 16), b = parseInt(m[2], 16); h = [a >> 8, a & 255, b >> 8, b & 255].join('.'); }
    else h = h.replace(/^(?:0{0,4}:){0,4}:?:ffff:(\d+\.\d+\.\d+\.\d+)$/, '$1');
    return /^169\.254\./.test(h) || /^fe80:/i.test(h) || h === 'fd00:ec2::254' || h === '100.100.100.200' ||
      h === 'metadata.google.internal' || h === 'metadata' || h.endsWith('.metadata.google.internal');
  } catch { return true; }
}
/** Texte libre passé en argument à cscli : on retire les tirets initiaux (évite qu'il soit lu comme une option). */
const cliText = (s, max) => cleanText(s, max).replace(/^-+\s*/, '');
const cleanText = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
function intIn(v, d, min, max) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : d;
}

/** Teste l'ouverture TCP d'un hôte:port (base PostgreSQL / MySQL / MariaDB locale, sans exec de conteneur). */
function probeHost(host, port, timeout = 3000) {
  return new Promise(resolve => {
    const s = net.connect({ host, port });
    const done = ok => { clearTimeout(t); s.destroy(); resolve(ok); };
    const t = setTimeout(() => done(false), timeout);
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
}

/* ---------- Masquage des secrets dans les messages et URL ---------- */
function redact(s) {
  return String(s ?? '')
    .replace(/(Bearer\s+)[\w.\-~+/=]+/gi, '$1***')
    .replace(/([?&](?:token|key|apikey|api_key|password|secret|auth)=)[^&\s"']+/gi, '$1***')
    .replace(/("(?:password|pass|passwd|machine_password|token|key|api_?key|apikey|secret)"\s*:\s*")[^"]*/gi, '$1***')
    .replace(/\b((?:password|passwd|pass|token|secret|api[_-]?key|apikey|x-api-key|x-gotify-key|mysql_pwd|pgpassword|db[_-]?password)\s*[:=]\s*)"(?:\\[\s\S]|[^"\\])*"/gi, '$1"***"')
    .replace(/\b((?:password|passwd|pass|token|secret|api[_-]?key|apikey|x-api-key|x-gotify-key|mysql_pwd|pgpassword|db[_-]?password)\s*[:=]\s*)'(?:\\[\s\S]|[^'\\])*'/gi, "$1'***'")
    .replace(/\b((?:MYSQL_PWD|PGPASSWORD)\s*=\s*)[^\s]+/gi, '$1***')
    .replace(/\b((?:password|passwd|pass|token|secret|api[_-]?key|apikey|x-api-key|x-gotify-key|mysql_pwd|pgpassword|db[_-]?password)\s*[:=]\s*)(?!\*\*\*)[^\s,;"'&]+/gi, '$1***')
    .replace(/(\/\/)[^/@\s:]+:[^/@\s]+@/g, '$1***:***@');
}

/* ---------- Verrou simple (file d'attente par clé) ---------- */
const locks = new Map();
function withLock(key, fn) {
  const prev = locks.get(key) || Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => {});
  locks.set(key, tail);
  tail.then(() => { if (locks.get(key) === tail) locks.delete(key); });
  return run;
}

/* ---------- Exécution non chevauchante d'une tâche périodique ---------- */
function singleFlight(fn) {
  let running = null;
  const wrapped = (...a) => {
    if (running) return running;
    running = Promise.resolve().then(() => fn(...a)).finally(() => { running = null; });
    return running;
  };
  wrapped.isRunning = () => !!running;
  return wrapped;
}

/* ---------- Pool de concurrence ---------- */
async function pool(items, n, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; await fn(items[k], k); }
  });
  await Promise.all(workers);
}

/* ---------- Lecture d'une réponse fetch avec taille maximale ---------- */
async function readLimited(r, max) {
  const cl = Number(r.headers.get('content-length'));
  if (cl && cl > max) throw new Error(`Réponse trop volumineuse (${Math.round(cl / 1048576)} Mo > ${Math.round(max / 1048576)} Mo)`);
  if (!r.body) return '';
  const reader = r.body.getReader();
  const chunks = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { reader.cancel().catch(() => {}); throw new Error(`Réponse trop volumineuse (> ${Math.round(max / 1048576)} Mo)`); }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks).toString('utf8');
}

/* ---------- Corps de requête JSON ---------- */
const readBody = (req, max = 1048576) => new Promise((ok, ko) => {
  let b = '', n = 0, big = false;
  req.on('data', d => { if (big) return; n += d.length; if (n > max) { big = true; b = ''; return; } b += d; });
  req.on('end', () => {
    if (big) return ko(bad('Requête trop volumineuse', 413));
    if (!b.trim()) return ok({});
    try { const j = JSON.parse(b); ok(j && typeof j === 'object' && !Array.isArray(j) ? j : {}); } catch { ko(bad('JSON invalide')); }
  });
  req.on('error', ko);
});

module.exports = {
  bad, isIpOrCidr, DUR, durMs, validDuration, NAME, DOM, HEADER_NAME, isPrivateIp, httpUrl, cleanText, intIn,
  probeHost, redact, withLock, singleFlight, pool, readLimited, readBody, isTooBroad, isMetadataUrl, cliText,
};
