'use strict';
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'csui-lapi-'));
process.env.DATA_DIR = DATA_DIR;

const parseMs = s => {
  const m = /^(\d+(?:\.\d+)?)(ms|s|m|h|d)$/.exec(String(s || '')); if (!m) return null;
  return Number(m[1]) * { ms: 1, s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[2]];
};
let mode = 'normal';
const now0 = Date.now();
const alerts = Array.from({ length: 5200 }, (_, i) => ({
  id: 10000 + i, scenario: 'crowdsecurity/ssh-bf', created_at: new Date(now0 - (5200 - i) * 1000).toISOString(), machine_id: 'agent', events_count: 1,
  source: { scope: 'Ip', value: '198.51.100.' + (i % 250 + 1), ip: '198.51.100.' + (i % 250 + 1), cn: 'FR', as_name: 'AS1' },
  decisions: [{ id: 20000 + i, value: '198.51.100.' + (i % 250 + 1), type: 'ban', scenario: 'crowdsecurity/ssh-bf', origin: 'crowdsec', duration: '3h59m' }],
}));
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/v1/watchers/login' && req.method === 'POST') {
    if (mode === 'notoken') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ expire: new Date(Date.now() + 3600e3).toISOString() })); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ token: 'mock-token', expire: new Date(Date.now() + 3600e3).toISOString() }));
  }
  if (u.pathname === '/v1/alerts') {
    if (mode === 'html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html>maintenance</html>'); }
    const now = Date.now();
    const lo = parseMs(u.searchParams.get('since')); const hi = parseMs(u.searchParams.get('until'));
    const minT = lo == null ? 0 : now - lo, maxT = hi == null ? Infinity : now - hi;
    const scope = u.searchParams.get('scope');
    let out = alerts.filter(a => a.source.scope === scope && Date.parse(a.created_at) >= minT && Date.parse(a.created_at) <= maxT);
    out = out.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id);
    const limit = Number(u.searchParams.get('limit') || 0);
    if (limit > 0) out = out.slice(0, limit);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(out));
  }
  res.writeHead(404); res.end();
});

test.before(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  process.env.LAPI_URL = `http://127.0.0.1:${server.address().port}`;
  process.env.MACHINE_ID = 'webui';
  process.env.MACHINE_PASSWORD = 'secret';
});
test.after(async () => { await new Promise(r => server.close(r)); try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch {} });

test('lapiAlerts pagine > 5000 alertes par scope sans doublon', async () => {
  const lapi = require('../src/lapi');
  const list = await lapi.lapiAlerts('since=24h', 15000);
  assert.equal(list.length, 5200);
  assert.equal(new Set(list.map(a => a.id)).size, 5200);
});

test('lapiAlerts : réponse 200 non JSON -> erreur 502 sans donner de liste vide', async () => {
  const lapi = require('../src/lapi');
  mode = 'html';
  await assert.rejects(lapi.lapiAlerts('since=24h', 5000), e => e.status === 502 && /illisible/i.test(e.message));
  mode = 'normal';
});

test('login : réponse 200 sans token -> erreur explicite', async () => {
  const lapi = require('../src/lapi');
  lapi.resetConnection();
  mode = 'notoken';
  await assert.rejects(lapi.login(), e => e.status === 502 && /invalide/i.test(e.message));
  mode = 'normal';
});
