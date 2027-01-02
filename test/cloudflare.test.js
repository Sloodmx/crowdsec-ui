'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Isolated configuration, set before the modules read the environment.
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'csui-cf-'));
Object.assign(process.env, { DATA_DIR, LAPI_URL: 'http://127.0.0.1:9', MACHINE_ID: 'webui', MACHINE_PASSWORD: 'x', DOCKER_SOCKET: path.join(DATA_DIR, 'no.sock'), READ_ONLY: 'false' });

const test = require('node:test');
const assert = require('node:assert/strict');
const docker = require('../src/docker');
const cf = require('../src/cloudflare');
const allowlists = require('../src/allowlists');

const realFetch = globalThis.fetch, realCscli = docker.cscli;
test.afterEach(() => { globalThis.fetch = realFetch; docker.cscli = realCscli; });
test.after(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));

const V4 = cf.BUNDLED.filter(r => !r.includes(':')), V6 = cf.BUNDLED.filter(r => r.includes(':'));
const answer = (v4 = V4, v6 = V6, success = true) => JSON.stringify({ success, result: { ipv4_cidrs: v4, ipv6_cidrs: v6 } });
const json = (o, status = 200) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

/** Fake Cloudflare API and LAPI; returns the recorded cscli calls and decision deletions. */
function mock({ lists = [], cloudflare = () => json(answer()), del = () => json({ nbDeleted: '0' }) } = {}) {
  const calls = { cscli: [], deleted: [] };
  docker.cscli = async a => { calls.cscli.push(a); return ''; };
  globalThis.fetch = async (u, o = {}) => {
    const x = new URL(String(u));
    if (x.hostname === 'api.cloudflare.com') { assert.equal(o.redirect, 'error'); return cloudflare(); }
    if (x.pathname === '/v1/watchers/login') return json({ code: 200, token: 't', expire: new Date(Date.now() + 36e5).toISOString() });
    if (x.pathname === '/v1/allowlists') return json(lists);
    if (x.pathname === '/v1/decisions' && o.method === 'DELETE') { calls.deleted.push(x.search); return del(x); }
    return json([]);
  };
  return calls;
}

test('cloudflare: the official answer is accepted, bad ones are rejected', () => {
  assert.deepEqual(cf.parseRanges(answer()), cf.BUNDLED);
  const bad = {
    'not JSON': '<html>', 'null': 'null', 'success false': answer(V4, V6, false), 'no IPv4': answer([]), 'no IPv6': answer(V4, []),
    'everything': answer(['0.0.0.0/0']), 'too broad v4': answer(['104.0.0.0/8']), 'too broad v6': answer(V4, ['2000::/3']),
    'private': answer(['192.168.0.0/16']), 'no prefix': answer(['104.16.0.1']), 'wrong family': answer(V6, V4),
    'option': answer(['--help']), 'not a string': answer([{}]), 'too many': answer(Array(300).fill('104.16.0.0/13')),
  };
  for (const [k, v] of Object.entries(bad)) assert.throws(() => cf.parseRanges(v), undefined, k);
});

test('cloudflare: bundled list used when the API fails', async () => {
  for (const cloudflare of [() => { throw new TypeError('fetch failed'); }, () => json({}, 503), () => json(answer(['0.0.0.0/0']))]) {
    mock({ cloudflare });
    assert.deepEqual(await cf.getRanges(), { ranges: cf.BUNDLED, source: 'bundled' });
  }
});

test('cloudflare: creates the list, adds every range and lifts bans inside and around them', async () => {
  const calls = mock();
  const r = await allowlists.addCloudflare();
  assert.deepEqual(r, { ok: 1, list: 'cloudflare', added: 22, total: 22, source: 'cloudflare', unbanErrors: 0 });
  assert.deepEqual(calls.cscli.map(a => a.slice(0, 3)), [['allowlists', 'create', 'cloudflare'], ['allowlists', 'add', 'cloudflare']]);
  assert.deepEqual(calls.cscli[1].slice(3, -2), cf.BUNDLED);
  assert.equal(calls.deleted.length, 44);
  assert.equal(calls.deleted.filter(q => q.endsWith('&contains=false')).length, 22);
});

test('cloudflare: reuses an existing « Cloudflare » list and only adds what is missing', async () => {
  const items = cf.BUNDLED.slice(1).map(value => ({ value: value === '2400:cb00::/32' ? '2400:CB00:0::/32' : value }));
  let calls = mock({ lists: [{ name: 'Cloudflare', items }] });
  let r = await allowlists.addCloudflare();
  assert.equal(r.list, 'Cloudflare'); assert.equal(r.added, 1);
  assert.deepEqual(calls.cscli, [['allowlists', 'add', 'Cloudflare', cf.BUNDLED[0], '-d', 'Cloudflare']]);
  calls = mock({ lists: [{ name: 'Cloudflare', items: cf.BUNDLED.map(value => ({ value })) }] });
  r = await allowlists.addCloudflare();
  assert.equal(r.added, 0); assert.deepEqual(calls.cscli, []); assert.equal(calls.deleted.length, 44);
});

test('cloudflare: a failed ban removal is reported and does not stop the others', async () => {
  const calls = mock({ del: x => (x.searchParams.get('range') === cf.BUNDLED[0] ? json({ message: 'boom' }, 500) : json({ nbDeleted: '0' })) });
  const r = await allowlists.addCloudflare();
  assert.equal(r.unbanErrors, 1); assert.equal(r.added, 22);
  assert.ok(calls.deleted.some(q => q.includes(encodeURIComponent(cf.BUNDLED[21]))));
});
