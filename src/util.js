'use strict';
// Utilitaires partagés : erreurs HTTP, validations, verrous, lecture plafonnée, masquage des secrets.
const net = require('net');

const bad = (m, s = 400) => { const e = new Error(m); e.status = s; return e; };

/* ---------- Validations ---------- */
/** Analyse stricte d'une IP ou d'un CIDR. Renvoie { a, m, t } ou null. */
function parseCidr(v) {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const s = String(v ?? '').trim();
  if (!s || /\s/.test(s)) return null;
  const parts = s.split('/');
  if (parts.length > 2 || !parts[0]) return null;
  const a = parts[0], t = net.isIP(a);
  if (!t) return null;
  if (parts.length === 1) return { a, m: null, t };
  if (!/^(0|[1-9]\d{0,2})$/.test(parts[1])) return null;
  const m = Number(parts[1]);
  if (m > (t === 4 ? 32 : 128)) return null;
  return { a, m, t };
}
const isIpOrCidr = v => !!parseCidr(v);

const DUR = /^\d{1,6}[smhd]$/;
const durMs = d => {
  const m = String(d).match(/^(\d+)([smhd])$/);
  return m ? +m[1] * { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[2]] : 864e5;
};
const MAX_DUR_MS = 3650 * 864e5;
const validDuration = d => typeof d === 'string' && DUR.test(d) && durMs(d) > 0 && durMs(d) <= MAX_DUR_MS;
const NAME = /^\w[\w.-]{0,63}$/;
const DOM = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i;
const HEADER_NAME = /^[A-Za-z0-9-]{1,64}$/;

/** Forme canonique d'une IP (IPv6 compressée par URL), ou null. */
function canonIp(ip) {
  const s = String(ip ?? '').trim();
  const fam = net.isIP(s);
  if (!fam) return null;
  if (fam === 4) return s;
  try { return new URL('http://[' + s + ']/').hostname.slice(1, -1); } catch { return s; }
}
/** Si l'adresse est une IPv6 mappée IPv4 (::ffff:a.b.c.d), renvoie l'IPv4 en pointé. */
function unmapIp(ip) {
  const c = canonIp(ip);
  if (!c || !c.includes(':')) return null;
  const m = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(c);
  if (!m) return null;
  const hi = parseInt(m[1], 16), lo = parseInt(m[2], 16);
  return [hi >> 8, hi & 255, lo >> 8, lo & 255].join('.');
}

function isPrivateIp(ip) {
  const s = String(ip ?? '').trim();
  const mapped = unmapIp(s);
  const v4 = net.isIPv4(s) ? s : mapped && net.isIPv4(mapped) ? mapped : null;
  if (v4) {
    const o = v4.split('.').map(Number);
    return o[0] === 0 || o[0] === 10 || o[0] === 100 && o[1] >= 64 && o[1] <= 127 || o[0] === 127 ||
      o[0] === 169 && o[1] === 254 || o[0] === 172 && o[1] >= 16 && o[1] <= 31 ||
      o[0] === 192 && o[1] === 168 || o[0] === 192 && o[1] === 0 && (o[2] === 0 || o[2] === 2) ||
      o[0] === 198 && (o[1] === 18 || o[1] === 19) || o[0] === 198 && o[1] === 51 && o[2] === 100 ||
      o[0] === 203 && o[1] === 0 && o[2] === 113 || o[0] >= 224;
  }
  if (net.isIPv6(s)) {
    const c = canonIp(s);
    if (!c) return true;
    if (c === '::' || c === '::1' || c.startsWith('::ffff:')) return true;
    try {
      const bl = new net.BlockList();
      bl.addSubnet('fc00::', 7, 'ipv6');     // ULA
      bl.addSubnet('fe80::', 10, 'ipv6');    // link-local
      bl.addSubnet('fec0::', 10, 'ipv6');    // site-local (obsolète)
      bl.addSubnet('ff00::', 8, 'ipv6');     // multicast
      bl.addSubnet('2001:db8::', 32, 'ipv6');// documentation
      bl.addSubnet('100::', 64, 'ipv6');     // discard-only
      return bl.check(c, 'ipv6');
    } catch { return true; }
  }
  return false;
}
function httpUrl(u, max = 2048) {
  const s = String(u ?? '');
  if (!s || s.length > max || /[\u0000-\u001f\u007f]/.test(s)) return false;
  try { const x = new URL(s); return x.protocol === 'http:' || x.protocol === 'https:'; } catch { return false; }
}
/** Plage trop large pour un ban manuel ou un flux : IPv4 < /8, IPv6 < /32 (ex. 0.0.0.0/0 bannirait tout Internet). */
function isTooBroad(v) {
  const p = parseCidr(v);
  if (!p || p.m === null) return false;
  const mapped = p.t === 6 ? unmapIp(p.a) : null;
  if (mapped && p.m >= 96) return p.m - 96 < 8;      // ::ffff:0.0.0.0/96 = 0.0.0.0/0
  return p.t === 4 ? p.m < 8 : p.m < 32;
}
/** URL pointant vers un service de métadonnées cloud (SSRF) : 169.254.0.0/16, fd00:ec2::254, noms connus. */
function isMetadataUrl(u) {
  try {
    let h = new URL(String(u)).hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.+$/, '');
    // IPv4-mapped IPv6 (::ffff:a9fe:a9fe or ::ffff:169.254.x.x) reaches the same IPv4 host: check the IPv4 form.
    const mapped = unmapIp(h);
    if (mapped) h = mapped;
    else h = h.replace(/^(?:0{0,4}:){0,4}:?:ffff:(\d+\.\d+\.\d+\.\d+)$/, '$1');
    return /^169\.254\./.test(h) || /^fe80:/i.test(h) || h === 'fd00:ec2::254' || h === '100.100.100.200' ||
      h === 'metadata.google.internal' || h === 'metadata.goog' || h === 'metadata' || h.endsWith('.metadata.google.internal') ||
      h === 'metadata.tencentyun.com' || h.endsWith('.metadata.tencentyun.com') || h === 'instance-data.ec2.internal' ||
      h === 'metadata.packet.net';
  } catch { return true; }
}
/** Texte libre passé en argument à cscli : on retire les tirets initiaux (évite qu'il soit lu comme une option). */
const cleanText = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const cliText = (s, max) => cleanText(s, max).replace(/^-+/, '').trim();
function intIn(v, d, min, max) {
  if (v === undefined || v === null) return d;
  if (typeof v === 'string' && v.trim() === '') return d;
  const n = Number(v);
  if (!Number.isFinite(n)) return d;
  return Math.min(Math.max(Math.round(n), min), max);
}

/* ---------- Masquage des secrets dans les messages et URL ---------- */
function redact(s) {
  return String(s ?? '')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 ***')
    .replace(/([?&](?:token|access_token|refresh_token|id_token|key|api[_-]?key|apikey|password|pass|passwd|secret|client_secret|auth|authorization|signature|sig|bouncer[_-]?key)=)[^&\s"'<>]+/gi, '$1***')
    .replace(/("(?:password|pass|passwd|machine_?password|machinePassword|token|access_token|refresh_token|client_secret|secret|key|api[_-]?key|apikey|apiKey|bouncer[_-]?key|bouncerKey|LAPI_BOUNCER_KEY)"\s*:\s*")(?:[^"\\]|\\.)*"/gi, '$1***"')
    .replace(/\b((?:machine_?password|machinePassword|bouncer[_-]?key|bouncerKey|api[_-]?key|apikey|access_token|client_secret|password|passwd|pass|token|secret|x-api-key|x-gotify-key|authorization|proxy-authorization)\s*[:=]\s*)(?!\*\*\*)[^\s,;"'&]+/gi, '$1***')
    .replace(/(\/\/)[^/@\s:]+:[^/@\s]+@/g, '$1***:***@');
}

/**
 * URL présentable à un client : identifiants et valeurs de requête masqués ; segments de chemin
 * longs/opaques masqués, ou tout le chemin avec { fullPath: true } (webhooks dont le secret est dans le chemin).
 */
function maskUrl(u, { fullPath = false } = {}) {
  let x; try { x = new URL(String(u)); } catch { return '***'; }
  if (x.username || x.password) { x.username = x.username ? '***' : ''; x.password = x.password ? '***' : ''; }
  if (x.search) {
    const keys = [...new Set([...x.searchParams.keys()])];
    for (const k of keys) { x.searchParams.delete(k); x.searchParams.append(k, '***'); }
  }
  if (fullPath && x.pathname && x.pathname !== '/') x.pathname = '/***';
  else if (x.pathname && x.pathname !== '/') {
    x.pathname = x.pathname.split('/').map(seg => (/^[A-Za-z0-9._~-]{16,}$/.test(seg) && /[A-Za-z]/.test(seg) && /\d/.test(seg) ? '***' : seg)).join('/');
  }
  if (x.hash) x.hash = '#***';
  return x.toString();
}
const hasMask = s => /\*\*\*/.test(String(s ?? ''));

/** fetch() qui accepte les identifiants dans l'URL (http://user:pass@hote/...) en les transformant en Basic. */
async function safeFetch(u, opts = {}) {
  let x; try { x = new URL(String(u)); } catch { return fetch(u, opts); }
  let headers = opts.headers;
  if (x.username || x.password) {
    const user = decodeURIComponent(x.username || ''), pass = decodeURIComponent(x.password || '');
    x.username = ''; x.password = '';
    const H = typeof Headers !== 'undefined' && headers instanceof Headers;
    const h = H ? new Headers(headers) : { ...(headers || {}) };
    const hasAuth = H ? h.has('authorization') : Object.keys(h).some(k => k.toLowerCase() === 'authorization');
    if (!hasAuth) {
      const auth = 'Basic ' + Buffer.from(user + ':' + pass).toString('base64');
      if (H) h.set('Authorization', auth); else h.Authorization = auth;
    }
    headers = h;
  }
  return fetch(x.toString(), headers !== undefined ? { ...opts, headers } : opts);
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

/* ---------- Pool de concurrence (attend les workers en cours avant de propager une erreur) ---------- */
async function pool(items, n, fn) {
  let i = 0, firstErr = null, failed = false;
  const worker = async () => {
    while (!failed) {
      const k = i++;
      if (k >= items.length) break;
      try { await fn(items[k], k); } catch (e) { if (!failed) { failed = true; firstErr = e; } break; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, () => worker()));
  if (firstErr) throw firstErr;
}

/* ---------- Lecture d'une réponse fetch avec taille maximale ---------- */
async function readLimited(r, max) {
  const cl = Number(r.headers.get('content-length'));
  if (cl && cl > max) throw new Error(`Réponse trop volumineuse (${Math.round(cl / 1048576)} Mo > ${Math.round(max / 1048576)} Mo)`);
  if (!r.body) return '';
  const reader = r.body.getReader();
  const chunks = []; let n = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > max) { reader.cancel().catch(() => {}); throw new Error(`Réponse trop volumineuse (> ${Math.round(max / 1048576)} Mo)`); }
      chunks.push(Buffer.from(value));
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  return Buffer.concat(chunks).toString('utf8');
}

/* ---------- Corps de requête JSON ---------- */
const readBody = (req, max = 1048576) => new Promise((ok, ko) => {
  let chunks = [], n = 0, done = false, big = false;
  const finish = (fn, v) => { if (done) return; done = true; fn(v); };
  req.on('data', d => {
    if (done) return;
    n += d.length;
    if (n > max) { big = true; chunks = []; finish(ko, bad('Requête trop volumineuse', 413)); return; }
    chunks.push(d);
  });
  const end = () => {
    if (done) return;
    if (big) return finish(ko, bad('Requête trop volumineuse', 413));
    const b = Buffer.concat(chunks).toString('utf8');       // decoded once: a character may be split across two chunks
    if (!b.trim()) return finish(ok, {});
    try { const j = JSON.parse(b); finish(ok, j && typeof j === 'object' && !Array.isArray(j) ? j : {}); } catch { finish(ko, bad('JSON invalide')); }
  };
  req.on('end', end);
  req.on('aborted', () => finish(ko, bad('Requête interrompue')));
  req.on('error', e => finish(ko, e));
  req.on('close', () => { if (!req.complete) finish(ko, bad('Requête interrompue')); else end(); });
});

module.exports = {
  bad, isIpOrCidr, parseCidr, canonIp, unmapIp, DUR, durMs, validDuration, NAME, DOM, HEADER_NAME, isPrivateIp, httpUrl, cleanText, intIn,
  redact, maskUrl, hasMask, safeFetch, withLock, singleFlight, pool, readLimited, readBody, isTooBroad, isMetadataUrl, cliText,
};
