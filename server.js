'use strict';
// Point d'entrée : serveur HTTP natif, authentification, sécurité, routage de l'API et fichiers statiques.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const C = require('./src/config');
const store = require('./src/store');
const { audit, flush: flushAudit } = require('./src/audit');
const { bad, isIpOrCidr, readBody, redact } = require('./src/util');
const lapi = require('./src/lapi');
const docker = require('./src/docker');
const allowlists = require('./src/allowlists');
const stats = require('./src/stats');
const notify = require('./src/notify');
const blocklists = require('./src/blocklists');
const geo = require('./src/geo');
const metrics = require('./src/metrics');
const settings = require('./src/settings');
const engine = require('./src/engine');
const sessions = require('./src/sessions');
const cti = require('./src/cti');
const conn = require('./src/conn');
const report = require('./src/report');
const dbflush = require('./src/dbflush');

/* ---------- Fichiers statiques (liste blanche, chargés au démarrage) ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png' };
const STATIC = new Map();
try {
  for (const f of fs.readdirSync(C.PUBLIC_DIR)) {
    const ext = path.extname(f);
    if (!MIME[ext]) continue;
    const body = fs.readFileSync(path.join(C.PUBLIC_DIR, f));
    STATIC.set('/' + f, { type: MIME[ext], body, gz: zlib.gzipSync(body), etag: '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 16) + '"' });
  }
} catch (e) { console.error('public/ introuvable :', e.message); }
/* Version + anti-cache : index.html référence app.js?v=<empreinte>, donc tout nouveau déploiement
   force le navigateur à recharger les scripts et la feuille de style. */
const VERSION = '3.12.0';
/* Pour index.html et login.html : références vers les ressources avec empreinte (?v=…) + version. */
for (const page of ['/index.html', '/login.html']) {
  const idx = STATIC.get(page);
  if (!idx) continue;
  let html = idx.body.toString('utf8');
  for (const f of ['/app.css', '/engine.css', '/i18n.js', '/app.js', '/engine.js', '/insights.js', '/d3.min.js', '/topo.js', '/login.js']) { const a = STATIC.get(f); if (a) html = html.split(`"${f}"`).join(`"${f}?v=${a.etag.slice(1, 9)}"`); }
  html = html.replace('</head>', `<meta name="app-version" content="${VERSION}">\n</head>`);
  const body = Buffer.from(html);
  STATIC.set(page, { ...idx, body, gz: zlib.gzipSync(body), etag: '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 16) + '"' });
}

const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://flagcdn.com; connect-src 'self' https://cdn.jsdelivr.net https://unpkg.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

/** Négociation Accept-Encoding : gzip accepté si q > 0 (rejette « gzip;q=0 »). */
function acceptsGzip(header) {
  if (!header) return false;
  let gzip = null, star = null;
  for (const part of String(header).split(',')) {
    const bits = part.trim().toLowerCase().split(';').map(s => s.trim());
    let q = 1;
    for (const b of bits.slice(1)) { const m = /^q=([0-9.]+)$/.exec(b); if (m) q = Number(m[1]); }
    if (bits[0] === 'gzip') gzip = q;
    else if (bits[0] === '*') star = q;
  }
  return (gzip ?? star ?? 0) > 0;
}

/** Réponse JSON, compressée en gzip si le client l'accepte et que le corps dépasse 2 Ko. */
const send = (res, c, o, req) => {
  if (res.headersSent) { try { res.end(); } catch {} return; }
  const body = Buffer.from(JSON.stringify(o));
  const h = { ...SEC_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding' };
  if (req && body.length > 2048 && acceptsGzip(req.headers['accept-encoding'])) {
    return zlib.gzip(body, { level: 5 }, (err, gz) => {
      if (res.destroyed) return;
      if (err) { res.writeHead(c, h); return res.end(body); }
      res.writeHead(c, { ...h, 'Content-Encoding': 'gzip' });
      res.end(gz);
    });
  }
  res.writeHead(c, h);
  res.end(body);
};

/* ---------- Authentification Basic durcie ---------- */
const h256 = s => crypto.createHash('sha256').update(String(s)).digest();
const eq = (a, b) => crypto.timingSafeEqual(h256(a), h256(b));
function parseBasic(h) {
  if (typeof h !== 'string' || h.length > 2048) return null;
  const m = /^Basic\s+([A-Za-z0-9+/]+={0,2})\s*$/i.exec(h);
  if (!m) return null;
  const s = Buffer.from(m[1], 'base64').toString('utf8');
  const i = s.indexOf(':');
  if (i < 1) return null;
  return { user: s.slice(0, i), pass: s.slice(i + 1) };
}
/** Vérifie un couple identifiant / mot de passe (temps constant, toutes les comparaisons sont exécutées). */
function checkCredentials(user, pass) {
  const adminOk = eq(user, C.AUTH_USER) & eq(pass, C.AUTH_PASS);
  if (adminOk) return { role: C.RO ? 'ro' : 'admin', user };
  if (C.READONLY_USER && C.READONLY_PASS && (eq(user, C.READONLY_USER) & eq(pass, C.READONLY_PASS))) return { role: 'ro', user };
  return null;
}
/**
 * Authentification d'une requête :
 *  1. cookie de session (page de connexion) ;
 *  2. sinon en-tête « Authorization: Basic » (scripts, curl) — accepté mais jamais demandé
 *     (pas de WWW-Authenticate, donc plus de fenêtre de connexion du navigateur).
 * Renvoie { role, user, via } ou null ; « basicFailed » indique un en-tête Basic présent mais refusé.
 */
function authenticate(req) {
  if (!C.AUTH_USER) return { role: C.RO ? 'ro' : 'admin', user: '-', via: 'none' };
  const s = sessions.get(req);
  if (s) return { role: s.role, user: s.user, via: 'session' };
  if (req.headers.authorization) {
    const c = parseBasic(req.headers.authorization);
    if (c) req.basicUser = String(c.user || '').toLowerCase();
    const who = c && checkCredentials(c.user, c.pass);
    if (who) return { ...who, via: 'basic' };
    req.basicFailed = true;
  }
  return null;
}
const isSecure = req => C.COOKIE_SECURE || !!req.socket.encrypted || (C.TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https');
/** Chemin de redirection après connexion : uniquement un chemin local, validé après normalisation URL. */
function safeNext(v) {
  if (typeof v !== 'string' || !v || v.length > 2048 || /[\x00-\x20\\]/.test(v)) return '/';
  try {
    const base = 'http://local.invalid';
    const u = new URL(v, base);
    if (u.origin !== base) return '/';
    if (!u.pathname.startsWith('/') || u.pathname.startsWith('//') || u.pathname.startsWith('/login')) return '/';
    const out = u.pathname + u.search + u.hash;
    if (new URL(out, base).origin !== base) return '/';
    return out;
  } catch { return '/'; }
}
const PUBLIC_STATIC = new Set(['/login', '/login.html', '/login.js', '/app.css']);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- IP client ----------
 * Par défaut : adresse TCP. Avec TRUST_PROXY=true (UI derrière un reverse proxy), dernière entrée de
 * X-Forwarded-For, c.-à-d. celle ajoutée par le proxy de confiance : un client ne peut pas l'usurper.
 */
const normIp = ip => String(ip || '').replace(/^::ffff:/i, '');
function clientIp(req) {
  if (C.TRUST_PROXY) {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
    if (xff.length && require('net').isIP(normIp(xff[xff.length - 1]))) return normIp(xff[xff.length - 1]);
  }
  return normIp(req.socket.remoteAddress) || '?';
}

/* Limitation des échecs d'authentification : 20 échecs / 10 min par IP => 429.
 * Table plafonnée (10 000 IP) pour qu'un attaquant aux adresses multiples ne puisse pas épuiser la mémoire. */
const fails = new Map();
const FAIL_MAX = 20, FAIL_WINDOW = 600000, FAIL_TABLE_MAX = 10000;
/* In-flight attempts count as failures until they resolve. Keys: client IP, and 'u:<user>' per account
 * (the account counter only slows/refuses wrong passwords; a correct password is never locked out). */
const pending = new Map();
const PENDING_MAX = 10000;
function tooMany(key) {
  const f = fails.get(key), n = (f && Date.now() - f.t < FAIL_WINDOW ? f.n : 0) + (pending.get(key) || 0);
  return n >= FAIL_MAX;
}
function hold(key) {
  if (!pending.has(key) && pending.size >= PENDING_MAX) return;
  pending.set(key, (pending.get(key) || 0) + 1);
}
function release(key) {
  const n = (pending.get(key) || 1) - 1;
  if (n > 0) pending.set(key, n); else pending.delete(key);
}
function failed(ip) {
  const f = fails.get(ip);
  if (!f || Date.now() - f.t > FAIL_WINDOW) {
    if (fails.size >= FAIL_TABLE_MAX) fails.delete(fails.keys().next().value);
    fails.set(ip, { n: 1, t: Date.now() });
    audit('AUTH FAIL', { from: ip });
  } else if (++f.n === FAIL_MAX) audit('AUTH LOCKOUT', { from: ip, minutes: FAIL_WINDOW / 60000 });
}
setInterval(() => { const now = Date.now(); for (const [k, v] of fails) if (now - v.t > FAIL_WINDOW) fails.delete(k); }, 600000).unref();

/* Protection DNS rebinding (optionnelle) : seuls les noms d'hôte listés dans ALLOWED_HOSTS sont acceptés. */
function hostAllowed(req) {
  if (!C.ALLOWED_HOSTS.length) return true;
  const host = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '').replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  return C.ALLOWED_HOSTS.includes(host);
}

/* ---------- Avertissements de configuration ---------- */
const WEAK = /^(change[-_ ]?moi|change[-_ ]?me|changeme|admin|password|passw0rd|123456|crowdsec|secret)/i;
function configWarnings() {
  const w = [];
  if (!C.AUTH_USER) w.push('AUTH_USER is empty: the UI is reachable WITHOUT authentication. Set AUTH_USER and AUTH_PASS.');
  if (!C.AUTH_USER && C.AUTH_PASS) w.push('AUTH_PASS is set but AUTH_USER is empty: requests will be refused. Set AUTH_USER too.');
  if (C.AUTH_USER && (C.AUTH_PASS.length < 12 || WEAK.test(C.AUTH_PASS))) w.push('AUTH_PASS is short or a default value: use at least 12 random characters.');
  if (C.READONLY_USER && !C.READONLY_PASS) w.push('READONLY_USER is set without READONLY_PASS: the read-only account is disabled.');
  if (C.READONLY_PASS && (C.READONLY_PASS.length < 12 || WEAK.test(C.READONLY_PASS))) w.push('READONLY_PASS is short or a default value.');
  if (WEAK.test(C.MACHINE_PASSWORD)) w.push('MACHINE_PASSWORD looks like a default value: regenerate the machine with a random password.');
  for (const k of ['CROWDSEC_CONTAINER', 'DB_CONTAINER']) {
    if (C[k] && !C.conn.allowed(C[k])) w.push(`${k}="${C[k]}" (saved in Settings) is not in ALLOWED_CONTAINERS: Docker actions on it are refused. Add it to ALLOWED_CONTAINERS.`);
  }
  if (C.TRUST_PROXY) w.push('TRUST_PROXY=true: make sure port 3000 is only reachable through the proxy, otherwise clients can spoof X-Forwarded-For.');
  if (!C.AUTH_USER && !C.ALLOWED_HOSTS.length) w.push('Without authentication, set ALLOWED_HOSTS to block DNS-rebinding attacks.');
  return w;
}

/* ---------- Santé multi-composants ---------- */
async function health(ro) {
  const d = await docker.check();
  const bv = blocklists.last();
  const lapiOk = lapi.health.ok !== false, dockerOk = d.ok !== false;
  return {
    ok: lapiOk && dockerOk ? 1 : 0, healthy: lapiOk && dockerOk, ro, version: VERSION,
    lapi: { ...lapi.health },
    docker: { ...d, socket: docker.socketExists() },
    stats: { ...stats.health },
    ddns: { ...allowlists.health },
    blocklists: { running: blocklists.isRunning(), last: bv ? bv.at : 0, errors: bv ? bv.errors : 0, feedErrors: bv ? (bv.feedErrors || 0) : 0 },
    dbflush: { ...dbflush.health },
  };
}

/* ---------- Routes API ---------- */
// Chaque route : [méthode, chemin ou RegExp, handler(ctx) => objet JSON, write?]
const routes = [
  ['GET', '/api/health', c => health(c.ro)],
  ['GET', '/api/me', c => ({ user: c.who.user, role: c.who.role, via: c.who.via, auth: !!C.AUTH_USER })],
  ['GET', '/api/data', c => { const h = c.q.get('hours'); return lapi.getData(h === '0' ? 0 : Math.min(Math.max(Math.floor(+h) || 48, 1), 720), c.q.get('ext') === '1', c.q.get('fresh') === '1'); }],
  ['GET', '/api/config', async c => ({ map: { server: await geo.serverLocation(c.q.has('refresh') && !c.ro) } })],
  ['POST', '/api/ban', async c => { const r = await lapi.ban(await c.body(), c.ip); c.audit(r); return { ok: 1, ...r }; }, true],
  ['DELETE', '/api/unban', async c => { const ip = String(c.q.get('ip') || '').trim(); await lapi.unbanValue(ip); c.audit({ ip }); return { ok: 1 }; }, true],
  ['DELETE', /^\/api\/decision\/(\d+)$/, async c => { await lapi.deleteDecision(c.m[1]); c.audit({ id: c.m[1] }); return { ok: 1 }; }, true],
  ['GET', '/api/ipinfo', c => lapi.ipInfo(c.q.get('ip'))],
  ['GET', '/api/allowlists', () => allowlists.getAL()],
  ['POST', '/api/allowlists/add', async c => { const b = await c.body(); const r = await allowlists.add(b); c.audit({ list: b.list, value: b.value }); return r; }, true],
  ['POST', '/api/allowlists/cloudflare', async c => { const r = await allowlists.addCloudflare(); c.audit({ list: r.list, added: r.added, source: r.source, unbanErrors: r.unbanErrors }); return r; }, true],
  ['POST', '/api/allowlists/remove', async c => { const b = await c.body(); await allowlists.remove(b); c.audit({ list: b.list, value: b.value }); return { ok: 1 }; }, true],
  ['POST', '/api/allowlists/create', async c => { const b = await c.body(); await allowlists.create(b); c.audit({ name: b.name }); return { ok: 1 }; }, true],
  ['POST', '/api/allowlists/delete', async c => { const b = await c.body(); const r = await allowlists.deleteList(b); c.audit({ name: b.name, ddnsRemoved: r.ddnsRemoved }); return r; }, true],
  ['GET', '/api/allowlists/check', async c => { const ip = String(c.q.get('ip') || '').trim(); if (!isIpOrCidr(ip) || ip.includes('/')) throw bad('IP invalide'); return await allowlists.check(ip) || {}; }],
  ['POST', '/api/ddns/sync', async c => { await allowlists.syncAll(); c.audit({}); return { ok: 1 }; }, true],
  ['DELETE', '/api/ddns', async c => { const l = c.q.get('list'), d = c.q.get('domain'); await allowlists.ddnsDelete(l, d); c.audit({ list: l, domain: d }); return { ok: 1 }; }, true],
  ['GET', /^\/api\/alert\/(\d+)$/, c => lapi.getAlert(c.m[1])],
  ['DELETE', /^\/api\/alert\/(\d+)$/, async c => { await lapi.deleteAlert(c.m[1]); c.audit({ id: c.m[1] }); return { ok: 1 }; }, true],
  ['GET', '/api/history', () => stats.get()],
  // v3.5 : réputation CTI, rapports hebdomadaires
  ['GET', '/api/connection', c => conn.view(c.ro)],
  ['POST', '/api/connection', async c => {
    const b = await c.body();
    const origin = u => { try { return new URL(u).origin; } catch { return ''; } };
    const before = origin(C.LAPI_URL);
    const r = b.op === 'test' ? await conn.test(b) : await conn.save(b);
    c.audit({ op: b.op || 'save', fields: Object.keys(b).filter(k => !['op', 'force'].includes(k)) });
    if (b.op !== 'test' && origin(C.LAPI_URL) !== before) audit('LAPI ORIGIN CHANGE', { user: c.who.user, from: c.ip, fromOrigin: before, toOrigin: origin(C.LAPI_URL) });
    return r;
  }, true],
  ['GET', '/api/cti/status', () => cti.status()],
  ['GET', '/api/cti', c => cti.cachedOf(String(c.q.get('ip') || '').trim()) || { ip: c.q.get('ip'), cached: false, data: null }],
  ['GET', '/api/cti/cached', c => cti.cachedMany(String(c.q.get('ips') || '').split(',').map(s => s.trim()).filter(Boolean))],
  ['POST', '/api/cti/lookup', async c => { const b = await c.body(); const r = await cti.lookup(b.ip, { refresh: b.refresh === true }); c.audit({ ip: b.ip, cached: r.cached }); return { ...r, status: cti.status() }; }, true],
  ['POST', '/api/cti/config', async c => { const b = await c.body(); const r = await cti.config(b); c.audit({ key: b.key !== undefined && b.key !== '********', limit: b.limit, clearCache: !!b.clearCache }); return r; }, true],
  ['GET', '/api/reports', () => report.view()],
  ['GET', /^\/api\/reports\/(\d{4}-W\d{2})$/, c => report.get(c.m[1])],
  ['POST', '/api/reports', async c => { const b = await c.body(); const r = await report.op(b); c.audit({ op: b.op, id: b.id }); return r; }, true],
  ['GET', '/api/filters', c => settings.filters(c.q.get('view'))],
  ['POST', '/api/filters', async c => { const b = await c.body(); const r = await settings.saveFilter(b); c.audit({ name: b.name, view: b.view }); return r; }, true],
  ['DELETE', '/api/filters', async c => { const name = c.q.get('name'), view = c.q.get('view'); const r = await settings.deleteFilter(name, view); c.audit({ name, view }); return r; }, true],
  ['GET', '/api/notif', () => notify.publicView()],
  ['POST', '/api/notif', async c => { const b = await c.body(); const r = await notify.op(b); c.audit({ op: b.op, id: b.id }); return r; }, true],
  ['GET', '/api/blocklists', c => blocklists.view(c.ro)],
  ['POST', '/api/blocklists', async c => { const b = await c.body(); const r = await blocklists.op(b); c.audit({ op: b.op, id: b.id }); return r; }, true],
  ['GET', '/api/metrics', c => metrics.getMetricsWindow(Math.min(Math.max(parseInt(c.q.get('hours'), 10) || 0, 0), 24 * 400))],
  // Moteur CrowdSec (cscli via le socket Docker)
  ['GET', '/api/engine/machines', () => engine.machines()],
  ['POST', '/api/engine/machines', async c => { const b = await c.body(); const r = await engine.machineOp(b); c.audit({ op: b.op, name: b.name }); return r; }, true],
  ['GET', '/api/engine/bouncers', () => engine.bouncers()],
  ['GET', '/api/engine/bouncers/usage', () => engine.bouncerUsage()],
  ['POST', '/api/engine/bouncers', async c => { const b = await c.body(); const r = await engine.bouncerOp(b); c.audit({ op: b.op, name: b.name }); return r; }, true],
  ['POST', '/api/engine/reload', async c => { const r = await engine.reload(); c.audit(); return r; }, true],
  ['GET', '/api/hub', c => engine.hub(c.q.get('refresh') === '1')],
  ['GET', '/api/hub/item', c => engine.hubItem(c.q.get('type'), c.q.get('name'))],
  ['POST', '/api/hub', async c => { const b = await c.body(); const r = await engine.hubOp(b); c.audit({ op: b.op, type: b.type, name: b.name }); return r; }, true],
  ['GET', '/api/simulation', () => engine.simulation()],
  ['POST', '/api/simulation', async c => { const b = await c.body(); const r = await engine.simulationOp(b); c.audit({ op: b.op, scenario: b.scenario, global: b.global === true }); return r; }, true],
  ['GET', '/api/console', () => engine.consoleStatus()],
  ['POST', '/api/console', async c => { const b = await c.body(); const r = await engine.consoleOp(b); c.audit({ op: b.op, option: b.option }); return r; }, true],
];

function match(method, pathname) {
  let pathHit = false;
  for (const [m, p, h, w] of routes) {
    const mm = typeof p === 'string' ? (p === pathname ? [] : null) : pathname.match(p);
    if (!mm) continue;
    pathHit = true;
    if (m === method) return { h, w: !!w, m: mm };
  }
  return pathHit ? 'method' : null;
}

const server = http.createServer(async (req, res) => {
  const ip = clientIp(req);
  try {
    if (!hostAllowed(req)) { res.writeHead(421, { ...SEC_HEADERS, 'Content-Type': 'text/plain' }); return res.end('Misdirected request'); }
    if (C.AUTH_USER && !C.AUTH_PASS) return send(res, 503, { error: 'AUTH_PASS manquant' });
    if (!C.AUTH_USER && C.AUTH_PASS) return send(res, 503, { error: 'AUTH_USER manquant' });
    if (tooMany(ip)) { res.writeHead(429, { ...SEC_HEADERS, 'Retry-After': '600' }); return res.end(); }
    let u; try { u = new URL(req.url, 'http://x'); } catch { throw bad('URL invalide'); }
    if (isSecure(req) && C.TRUST_PROXY) res.setHeader('Strict-Transport-Security', 'max-age=31536000');

    /* ----- Connexion / déconnexion (accessibles sans session) ----- */
    if (u.pathname === '/api/login') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Méthode non autorisée' });
      if (req.headers['x-requested-with'] !== 'crowdsec-ui') return send(res, 403, { error: 'En-tête X-Requested-With manquant (CSRF)' });
      if (!C.AUTH_USER) return send(res, 200, { ok: 1, role: C.RO ? 'ro' : 'admin', user: '-' });
      hold(ip);
      let who, ukey, heldUkey = false;
      try {
        const b0 = await readBody(req, 4096);
        req.loginBody = b0;
        const user = String(b0.user ?? '').slice(0, 256), pass = String(b0.pass ?? '').slice(0, 1024);
        ukey = 'u:' + user.toLowerCase();
        hold(ukey); heldUkey = true;
        who = user && pass ? checkCredentials(user, pass) : null;
        if (!who) {
          failed(ip); failed(ukey);
          await sleep(400 + Math.random() * 300);         // ralentit le brute force, masque le temps de réponse
          // Un mot de passe correct n'est jamais bloqué par le seuil du compte (anti-DoS) ; seuls les échecs
          // reçoivent 429 quand la limite par compte ou par IP est atteinte.
          if (tooMany(ukey) || tooMany(ip)) { res.writeHead(429, { ...SEC_HEADERS, 'Retry-After': '600' }); return res.end(); }
          return send(res, 401, { error: 'Identifiant ou mot de passe incorrect' });
        }
      } finally {
        release(ip);
        if (heldUkey) release(ukey);
      }
      // Success only clears the counter of the account that logged in: logging in with another account
      // (for example the read-only one) no longer resets the IP counter used against the admin password.
      fails.delete(ukey);
      const b = req.loginBody;
      const { token, maxAge } = sessions.create(who.user, who.role, !!b.remember);
      res.setHeader('Set-Cookie', sessions.cookie(token, maxAge, isSecure(req)));
      audit('LOGIN', { user: who.user, from: ip, role: who.role, remember: !!b.remember });
      return send(res, 200, { ok: 1, role: who.role, user: who.user });
    }
    if (u.pathname === '/api/logout') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Méthode non autorisée' });
      if (req.headers['x-requested-with'] !== 'crowdsec-ui') return send(res, 403, { error: 'En-tête X-Requested-With manquant (CSRF)' });
      const s = sessions.get(req);
      sessions.destroy(req);
      res.setHeader('Set-Cookie', sessions.clearCookie(isSecure(req)));
      if (s) audit('LOGOUT', { user: s.user, from: ip });
      return send(res, 200, { ok: 1 });
    }

    const who = authenticate(req);
    if (!who) {
      if (req.basicFailed) {
        failed(ip);
        if (req.basicUser) {
          const ukey = 'u:' + req.basicUser;
          failed(ukey);
          if (tooMany(ukey)) { res.writeHead(429, { ...SEC_HEADERS, 'Retry-After': '600' }); return res.end(); }
        }
      }
      if (u.pathname.startsWith('/api/')) {
        res.writeHead(401, { ...SEC_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        return res.end(JSON.stringify({ error: 'Non authentifié', login: '/login' }));
      }
      if (!PUBLIC_STATIC.has(u.pathname)) {
        const next = u.pathname === '/' ? '' : '?next=' + encodeURIComponent(u.pathname + u.search);
        res.writeHead(302, { ...SEC_HEADERS, Location: '/login' + next, 'Cache-Control': 'no-store' });
        return res.end();
      }
    } else if (u.pathname === '/login' || u.pathname === '/login.html') {
      res.writeHead(302, { ...SEC_HEADERS, Location: safeNext(u.searchParams.get('next')), 'Cache-Control': 'no-store' });
      return res.end();
    }
    const ro = who?.role === 'ro';

    if (u.pathname.startsWith('/api/')) {
      const r = match(req.method, u.pathname);
      if (!r) return send(res, 404, { error: 'Route inconnue' });
      if (r === 'method') return send(res, 405, { error: 'Méthode non autorisée' });
      if (r.w) {
        if (ro) return send(res, 403, { error: 'Mode lecture seule' });
        // Anti-CSRF : un en-tête custom impose un preflight CORS, impossible depuis un autre site.
        if (req.headers['x-requested-with'] !== 'crowdsec-ui') return send(res, 403, { error: 'En-tête X-Requested-With manquant (CSRF)' });
      }
      let parsed;
      const ctx = {
        q: u.searchParams, m: r.m, ro, ip, who,
        body: async () => (parsed ??= await readBody(req)),
        audit: (d = {}) => audit(req.method + ' ' + u.pathname, { user: who.user, from: ip, ...d }),
      };
      return send(res, 200, await r.h(ctx), req);
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Méthode non autorisée' });
    const f = (u.pathname === '/login' ? STATIC.get('/login.html') : STATIC.get(u.pathname)) ||
      (path.extname(u.pathname) ? null : STATIC.get('/index.html'));
    if (!f) return send(res, 404, { error: 'Ressource introuvable' });
    const gz = !!f.gz && acceptsGzip(req.headers['accept-encoding']);
    const body = gz ? f.gz : f.body;
    const common = { ...SEC_HEADERS, 'Content-Security-Policy': CSP, 'Cache-Control': 'no-cache', ETag: f.etag, Vary: 'Accept-Encoding' };
    // Weak comparison: a proxy that compresses the response turns "x" into W/"x".
    if (String(req.headers['if-none-match'] || '').split(',').some(t => t.trim().replace(/^W\//, '') === f.etag)) {
      res.writeHead(304, { ...common, ...(gz ? { 'Content-Encoding': 'gzip' } : {}) }); return res.end();
    }
    res.writeHead(200, { ...common, 'Content-Type': f.type, 'Content-Length': body.length, ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (e) {
    const isTimeout = e.name === 'TimeoutError' || /timeout|aborted/i.test(e.message || '');
    const isNetwork = e.cause && (e.cause.code || e.cause.name === 'Error') || e.message === 'fetch failed';
    const status = e.status || (isTimeout ? 504 : isNetwork ? 502 : 500);
    if (status >= 500) console.error(req.method, redact(req.url), '->', redact(e.message));
    const internal = status === 500 && !e.status && (e instanceof TypeError || e instanceof ReferenceError || e instanceof SyntaxError) && !e.cause;
    const msg = internal ? 'Erreur interne (voir les logs du conteneur)' : redact(e.message);
    send(res, status, { error: msg });
  }
});
// Timeouts contre les connexions lentes (slowloris) et limite d'en-têtes.
server.headersTimeout = 20000;
server.requestTimeout = 60000;
server.keepAliveTimeout = 5000;
server.maxHeadersCount = 100;
server.listen(C.PORT, () => {
  console.log('crowdsec-ui v' + VERSION + ' sur :' + C.PORT + (C.RO ? ' (lecture seule)' : ''));
  for (const w of configWarnings()) console.warn('SECURITY WARNING: ' + w);
  setTimeout(async () => {
    try { await lapi.login(); console.log('LAPI OK : ' + redact(C.LAPI_URL) + ' (machine ' + C.MACHINE_ID + ')'); }
    catch (e) { console.error('LAPI KO : ' + redact(e.message)); }
  }, 1500);
  lapi.startWarm();
  allowlists.start();
  stats.start();
  report.start();
  notify.start();
  blocklists.start();
  metrics.start();
  dbflush.start();
});

/* ---------- Arrêt propre : on arrête les tâches et on termine les écritures en cours ---------- */
let shuttingDown = false;
async function shutdown(sig) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(sig + ' reçu, écriture des données…');
  const t = setTimeout(() => process.exit(0), 7000);
  t.unref?.();
  try { server.close(); } catch {}
  for (const mod of [allowlists, stats, report, notify, blocklists, dbflush, lapi, metrics]) {
    try { if (typeof mod.stop === 'function') await mod.stop(); } catch {}
  }
  try { await metrics.save(); } catch {}
  for (let i = 0; i < 3; i++) {
    await Promise.allSettled([store.flush(), flushAudit ? flushAudit() : Promise.resolve()]);
    await sleep(50);
  }
  await Promise.allSettled([store.flush(), flushAudit ? flushAudit() : Promise.resolve()]);
  clearTimeout(t);
  process.exit(0);
}
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { shutdown(sig).catch(() => process.exit(0)); });
