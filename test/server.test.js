'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const test = require('node:test');
const assert = require('node:assert/strict');

const ROOT = path.join(__dirname, '..');
const ADMIN = { user: 'admin', pass: 'super-secret-password-123' };
const VIEWER = { user: 'viewer', pass: 'viewer-secret-password-123' };
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'csui-srv-'));
const auditFile = path.join(dataDir, 'audit.log');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const basic = u => 'Basic ' + Buffer.from(`${u.user}:${u.pass}`).toString('base64');
const CSRF = { 'X-Requested-With': 'crowdsec-ui', 'Content-Type': 'application/json' };

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer(); s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}
async function startServer(extra = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env, PORT: String(port), DATA_DIR: dataDir, AUDIT_FILE: auditFile,
      AUTH_USER: ADMIN.user, AUTH_PASS: ADMIN.pass, READONLY_USER: VIEWER.user, READONLY_PASS: VIEWER.pass,
      TRUST_PROXY: 'true', LAPI_URL: 'http://proxyuser:lapi-secret-pass@127.0.0.1:9', MACHINE_ID: 'webui', MACHINE_PASSWORD: 'secret-machine-password',
      DOCKER_SOCKET: path.join(dataDir, 'no.sock'), READ_ONLY: 'false', ...extra,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = ''; child.stdout.on('data', d => log += d); child.stderr.on('data', d => log += d);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(base + '/login'); if (r.status === 200) break; } catch {}
    await sleep(50);
  }
  return { base, child, log: () => log, stop: async () => { child.kill('SIGTERM'); await sleep(300); try { child.kill('SIGKILL'); } catch {} } };
}

let S;
test.before(async () => { S = await startServer(); });
test.after(async () => { if (S) await S.stop(); try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {} });

const req = (method, p, { headers = {}, body, cookie } = {}) => {
  const h = { ...headers };
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
  return fetch(S.base + p, { method, headers: h, body, redirect: 'manual' });
};
const waitAudit = async text => { for (let i = 0; i < 40; i++) { try { if (fs.readFileSync(auditFile, 'utf8').includes(text)) return true; } catch {} await sleep(25); } return false; };

test('authentification : 401 sans challenge, session, logout, Basic', async () => {
  let r = await req('GET', '/api/health');
  assert.equal(r.status, 401);
  assert.equal(r.headers.get('www-authenticate'), null);
  r = await req('POST', '/api/login', { headers: CSRF, body: { user: ADMIN.user, pass: 'wrong' } });
  assert.equal(r.status, 401);
  await sleep(750);
  r = await req('POST', '/api/login', { headers: CSRF, body: { user: ADMIN.user, pass: ADMIN.pass } });
  assert.equal(r.status, 200);
  const setc = r.headers.get('set-cookie') || '';
  assert.match(setc, /HttpOnly/i); assert.match(setc, /SameSite=Strict/i); assert.match(setc, /csui_sid=/);
  const cookie = setc.split(';')[0];
  r = await req('GET', '/api/me', { cookie });
  assert.equal(r.status, 200);
  const me = await r.json();
  assert.equal(me.user, ADMIN.user); assert.equal(me.role, 'admin'); assert.equal(me.via, 'session');
  r = await req('POST', '/api/logout', { cookie, headers: { 'X-Requested-With': 'crowdsec-ui' } });
  assert.equal(r.status, 200);
  r = await req('GET', '/api/me', { cookie });
  assert.equal(r.status, 401);
  r = await req('GET', '/api/me', { headers: { Authorization: basic(ADMIN) } });
  assert.equal(r.status, 200); assert.equal((await r.json()).via, 'basic');
  r = await req('GET', '/api/me', { headers: { Authorization: basic(VIEWER) } });
  assert.equal((await r.json()).role, 'ro');
});

test('redirection /login?next= : chemins locaux seulement', async () => {
  const auth = { Authorization: basic(ADMIN) };
  let r = await req('GET', '/login?next=%2F..%2F%2Fevil.com', { headers: auth });
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/');
  r = await req('GET', '/login?next=%2F%2Fevil.com', { headers: auth });
  assert.equal(r.headers.get('location'), '/');
  r = await req('GET', '/login?next=https%3A%2F%2Fevil.com', { headers: auth });
  assert.equal(r.headers.get('location'), '/');
  r = await req('GET', '/login?next=%2Falr%3Fq%3Dcountry%253DFR', { headers: auth });
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/alr?q=country%3DFR');
});

test('CSRF et lecture seule sur les routes d’écriture', async () => {
  let r = await req('POST', '/api/ban', { headers: { Authorization: basic(ADMIN), 'Content-Type': 'application/json' }, body: { ip: '1.2.3.4' } });
  assert.equal(r.status, 403);
  r = await req('POST', '/api/ban', { headers: { ...CSRF, Authorization: basic(VIEWER) }, body: { ip: '1.2.3.4' } });
  assert.equal(r.status, 403);
  assert.match((await r.json()).error, /lecture seule/i);
  r = await req('POST', '/api/allowlists/remove', { headers: { ...CSRF, Authorization: basic(ADMIN) }, body: { list: ['x'], value: '1.2.3.4' } });
  assert.equal(r.status, 400);
});

test('statique : 404 asset inconnu, gzip;q=0, 304 avec en-têtes, HEAD', async () => {
  const auth = { Authorization: basic(ADMIN) };
  let r = await req('GET', '/does-not-exist.js', { headers: auth });
  assert.equal(r.status, 404);
  r = await req('GET', '/app.css', { headers: { ...auth, 'Accept-Encoding': 'gzip;q=0' } });
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-encoding'), null);
  r = await req('GET', '/app.css', { headers: { ...auth, 'Accept-Encoding': 'gzip' } });
  assert.equal(r.headers.get('content-encoding'), 'gzip');
  const etag = r.headers.get('etag');
  r = await req('GET', '/app.css', { headers: { ...auth, 'If-None-Match': etag } });
  assert.equal(r.status, 304);
  assert.ok(r.headers.get('content-security-policy')); assert.equal(r.headers.get('cache-control'), 'no-cache');
  r = await req('HEAD', '/app.css', { headers: auth });
  assert.equal(r.status, 200); assert.ok(Number(r.headers.get('content-length')) > 0);
});

test('santé, connexion masquée et garde de changement d’origine', async () => {
  const admin = { ...CSRF, Authorization: basic(ADMIN) };
  const viewer = { Authorization: basic(VIEWER) };
  let r = await req('GET', '/api/health', { headers: viewer });
  assert.equal(r.status, 200);
  const h = await r.json();
  assert.equal(typeof h.ok, 'number'); assert.equal(typeof h.healthy, 'boolean');
  r = await req('GET', '/api/connection', { headers: viewer });
  const txt = await r.text();
  assert.doesNotMatch(txt, /lapi-secret-pass|proxyuser/);
  assert.match(txt, /\*\*\*/);
  r = await req('POST', '/api/connection', { headers: admin, body: { op: 'save', lapiUrl: 'http://127.0.0.1:10', force: true } });
  assert.equal(r.status, 400);
  r = await req('POST', '/api/connection', { headers: admin, body: { op: 'test', lapiUrl: 'http://127.0.0.1:10' } });
  assert.equal(r.status, 400);
  r = await req('POST', '/api/connection', { headers: admin, body: { op: 'test', metrics: [{ name: 'a', url: 'http://example.com/;x=http://169.254.169.254/' }] } });
  assert.equal(r.status, 400);
});

test('notifications : secrets masqués en RO, URL masquée conservée, origine changée = secrets effacés', async () => {
  const admin = { ...CSRF, Authorization: basic(ADMIN) };
  const viewer = { Authorization: basic(VIEWER) };
  const created = await notifyTest();
  async function notifyTest() {
    let r = await req('POST', '/api/notif', { headers: admin, body: {
      op: 'addChannel', type: 'webhook', name: 'hook', url: 'http://127.0.0.1:9/hooks/SUPERSECRETPATH?token=abc&access_token=def', k: 'TOPSECRETTOKEN', headers: { 'X-Secret': 'HDRSECRET' },
    } });
    assert.equal(r.status, 200);
    r = await req('GET', '/api/notif', { headers: viewer });
    const viewTxt = await r.text();
    for (const secret of ['SUPERSECRETPATH', 'TOPSECRETTOKEN', 'HDRSECRET', 'token=abc', 'access_token=def']) assert.doesNotMatch(viewTxt, new RegExp(secret));
    const view = JSON.parse(viewTxt);
    const ch = view.channels.find(c => c.name === 'hook');
    assert.equal(ch.k, '********');
    assert.match(ch.url, /\*\*\*/);
    // URL masquée renvoyée telle quelle : l'URL d'origine est conservée
    r = await req('POST', '/api/notif', { headers: admin, body: { op: 'updateChannel', id: ch.id, name: 'hook', url: ch.url, k: '********', headers: { 'X-Secret': '********' } } });
    assert.equal(r.status, 200);
    let disk = JSON.parse(fs.readFileSync(path.join(dataDir, 'notif.json'), 'utf8'));
    let saved = disk.channels.find(c => c.id === ch.id);
    assert.equal(saved.url, 'http://127.0.0.1:9/hooks/SUPERSECRETPATH?token=abc&access_token=def');
    assert.equal(saved.k, 'TOPSECRETTOKEN');
    // Masques réutilisés avec une nouvelle origine : refusé et aucune mutation partielle
    r = await req('POST', '/api/notif', { headers: admin, body: { op: 'updateChannel', id: ch.id, url: 'http://127.0.0.1:10/new-hook', k: '********', headers: { 'X-Secret': '********' } } });
    assert.equal(r.status, 400);
    disk = JSON.parse(fs.readFileSync(path.join(dataDir, 'notif.json'), 'utf8'));
    assert.equal(disk.channels.find(c => c.id === ch.id).url, 'http://127.0.0.1:9/hooks/SUPERSECRETPATH?token=abc&access_token=def');
    // Changement d'origine : token et headers secrets effacés
    r = await req('POST', '/api/notif', { headers: admin, body: { op: 'updateChannel', id: ch.id, url: 'http://127.0.0.1:10/new-hook' } });
    assert.equal(r.status, 200);
    disk = JSON.parse(fs.readFileSync(path.join(dataDir, 'notif.json'), 'utf8'));
    saved = disk.channels.find(c => c.id === ch.id);
    assert.equal(saved.url, 'http://127.0.0.1:10/new-hook');
    assert.equal(saved.k, ''); assert.deepEqual(saved.headers, {});
    return ch;
  }
  assert.ok(created.id);
});

test('blocklists : vue RO sans fuite d’URL, 37 flux, op run refusé proprement', async () => {
  const admin = { ...CSRF, Authorization: basic(ADMIN) };
  const viewer = { Authorization: basic(VIEWER) };
  let r = await req('POST', '/api/blocklists', { headers: admin, body: { op: 'addCustom', name: 'CredsFeed', url: 'http://u:p@127.0.0.1:9/feed.txt?token=xyz', c: '#', f: 0 } });
  assert.equal(r.status, 200);
  r = await req('GET', '/api/blocklists', { headers: viewer });
  assert.equal(r.status, 200);
  const txt = await r.text();
  assert.doesNotMatch(txt, /u:p@|token=xyz/);
  const v = JSON.parse(txt);
  assert.equal(v.feeds.length, 38); // 37 intégrés + le flux personnalisé ajouté
  assert.equal(v.feeds.find(f => f.name.startsWith('ThreatFox')).requiresKey, 'THREATFOX_API_KEY');
  r = await req('POST', '/api/blocklists', { headers: admin, body: { op: 'cfg', preset: 'standard', duration: '5m', interval: 60 } });
  assert.equal(r.status, 400);
});

test('filtres : validation, audit, allowlist check IP seule', async () => {
  const admin = { ...CSRF, Authorization: basic(ADMIN) };
  let r = await req('POST', '/api/filters', { headers: admin, body: { name: { x: 1 }, q: 'country:FR', view: 'alr' } });
  assert.equal(r.status, 400);
  r = await req('POST', '/api/filters', { headers: admin, body: { name: 'FR', q: 'country:FR', view: 'alr' } });
  assert.equal(r.status, 200);
  assert.equal(await waitAudit('/api/filters'), true);
  r = await req('DELETE', '/api/filters?view=alr', { headers: { Authorization: basic(ADMIN), 'X-Requested-With': 'crowdsec-ui' } });
  assert.equal(r.status, 400);
  r = await req('GET', '/api/allowlists/check?ip=1.2.3.0%2F24', { headers: { Authorization: basic(VIEWER) } });
  assert.equal(r.status, 400);
});

test('verrouillage : 20 échecs Basic par compte, mot de passe correct jamais bloqué, verrou par IP', async () => {
  // 20 échecs Basic sur le compte admin depuis 20 IP différentes
  for (let i = 0; i < 20; i++) {
    const r = await req('GET', '/api/me', { headers: { 'X-Forwarded-For': `10.1.0.${i + 1}`, Authorization: 'Basic ' + Buffer.from('admin:wrong').toString('base64') } });
    assert.ok(r.status === 401 || r.status === 429, 'status ' + r.status);
  }
  // Le bon mot de passe fonctionne toujours depuis une nouvelle IP
  let r = await req('GET', '/api/me', { headers: { 'X-Forwarded-For': '10.1.1.1', Authorization: basic(ADMIN) } });
  assert.equal(r.status, 200);
  // Un mauvais mot de passe est limité par le compteur de compte
  r = await req('GET', '/api/me', { headers: { 'X-Forwarded-For': '10.1.1.2', Authorization: 'Basic ' + Buffer.from('admin:wrong2').toString('base64') } });
  assert.equal(r.status, 429);
  // Verrouillage par IP : 20 échecs sur un utilisateur inexistant depuis la même IP
  for (let i = 0; i < 20; i++) {
    await req('GET', '/api/me', { headers: { 'X-Forwarded-For': '10.9.9.9', Authorization: 'Basic ' + Buffer.from('ghost:wrong').toString('base64') } });
  }
  r = await req('GET', '/api/me', { headers: { 'X-Forwarded-For': '10.9.9.9', Authorization: basic(ADMIN) } });
  assert.equal(r.status, 429);
});

test('lecture seule globale : aucune écriture, pas de purge ni notification', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'csui-ro-srv-'));
  // règle de notification active dans les données
  fs.writeFileSync(path.join(dir, 'notif.json'), JSON.stringify({ channels: [{ id: 'c1', name: 'c', type: 'webhook', url: 'http://127.0.0.1:9/hook', k: '', headers: {} }], rules: [{ id: 'r1', name: 'r', type: 'alert-threshold', channel: 'c1', enabled: true, window: 10, threshold: 1, percent: 100, scenario: '', recovery: true }], log: [] }));
  const S2 = await startServer({ DATA_DIR: dir, AUDIT_FILE: path.join(dir, 'audit.log'), READ_ONLY: 'true', DB_CONTAINER: 'crowdsec-db', ALLOWED_CONTAINERS: 'crowdsec-db' });
  try {
    let r = await fetch(S2.base + '/api/ban', { method: 'POST', headers: { ...CSRF, Authorization: basic(ADMIN) }, body: JSON.stringify({ ip: '1.2.3.4' }) });
    assert.equal(r.status, 403);
    await sleep(400);
    const notif = JSON.parse(fs.readFileSync(path.join(dir, 'notif.json'), 'utf8'));
    assert.equal(notif.log.length, 0);
  } finally { await S2.stop(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
});
