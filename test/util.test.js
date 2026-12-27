'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const u = require('../src/util');

test('parseCidr / isIpOrCidr stricts', () => {
  assert.equal(u.isIpOrCidr('1.2.3.4'), true);
  assert.equal(u.isIpOrCidr('1.2.3.0/24'), true);
  assert.equal(u.isIpOrCidr('2001:db8::/32'), true);
  assert.equal(u.isIpOrCidr('1.2.3.4/24/extra'), false);
  assert.equal(u.isIpOrCidr('1.2.3.4/24/'), false);
  assert.equal(u.isIpOrCidr('1.2.3.4/08'), false);
  assert.equal(u.isIpOrCidr('1.2.3.4/033'), false);
  assert.equal(u.isIpOrCidr('1.2.3.4/33'), false);
  assert.equal(u.isIpOrCidr('1.2.3.4 '), true);
  assert.equal(u.isIpOrCidr('1.2. 3.4'), false);
  assert.equal(u.isIpOrCidr('not-an-ip'), false);
});

test('isPrivateIp couvre IPv4, IPv6 et formes mappées/étendues', () => {
  for (const ip of ['10.0.0.1', '127.0.0.1', '169.254.169.254', '172.16.0.1', '192.168.1.1', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '0:0:0:0:0:0:0:1', 'fe80::1', 'fe90::1', 'fc00::1', 'fd12::1', 'ff02::1', '2001:db8::1']) {
    assert.equal(u.isPrivateIp(ip), true, ip);
  }
  for (const ip of ['8.8.8.8', '1.1.1.1', '2001:4860:4860::8888', '::ffff:8.8.8.8']) {
    assert.equal(u.isPrivateIp(ip), false, ip);
  }
});

test('isTooBroad tient compte des IPv4 mappées', () => {
  assert.equal(u.isTooBroad('1.0.0.0/7'), true);
  assert.equal(u.isTooBroad('1.0.0.0/8'), false);
  assert.equal(u.isTooBroad('::/0'), true);
  assert.equal(u.isTooBroad('2001:db8::/32'), false);
  assert.equal(u.isTooBroad('::ffff:0.0.0.0/96'), true);
  assert.equal(u.isTooBroad('::ffff:1.2.3.4/128'), false);
  assert.equal(u.isTooBroad('1.2.3.4'), false);
});

test('isMetadataUrl normalise le point final et les alias', () => {
  for (const url of ['http://169.254.169.254/latest', 'http://[::ffff:a9fe:a9fe]/', 'http://2852039166/', 'http://0xa9fea9fe/', 'http://metadata.google.internal./', 'http://metadata.goog/', 'http://metadata.tencentyun.com/', 'http://[fd00:ec2::254]/', 'http://100.100.100.200/']) {
    assert.equal(u.isMetadataUrl(url), true, url);
  }
  assert.equal(u.isMetadataUrl('http://example.com/'), false);
});

test('intIn : vide/null/undefined gardent le défaut', () => {
  assert.equal(u.intIn('', 10, 1, 1440), 10);
  assert.equal(u.intIn('  ', 10, 1, 1440), 10);
  assert.equal(u.intIn(null, 10, 1, 1440), 10);
  assert.equal(u.intIn(undefined, 10, 1, 1440), 10);
  assert.equal(u.intIn('0', 10, 1, 1440), 1);
  assert.equal(u.intIn('5', 10, 1, 1440), 5);
  assert.equal(u.intIn('abc', 10, 1, 1440), 10);
});

test('redact masque les secrets sans casser le JSON', () => {
  const out = u.redact(JSON.stringify({ machinePassword: 'x"y', token: 'abc', other: 'ok' }));
  const j = JSON.parse(out);
  assert.equal(j.machinePassword, '***');
  assert.equal(j.token, '***');
  assert.equal(j.other, 'ok');
  assert.match(u.redact('Authorization: Basic dXNlcjpwYXNz'), /\*\*\*/);
  assert.doesNotMatch(u.redact('https://h/x?access_token=SECRET&a=1'), /SECRET/);
  assert.match(u.redact('machinePassword=secret'), /\*\*\*/);
});

test('maskUrl masque identifiants, query et chemins opaques', () => {
  const m = u.maskUrl('http://user:pass@host:6060/metrics?token=abc&x=1');
  assert.doesNotMatch(m, /pass|abc/);
  assert.match(m, /\/metrics/);
  const webhook = u.maskUrl('https://hooks.slack.com/services/T000/B000/abcdefghijklmnop1234', { fullPath: true });
  assert.equal(webhook, 'https://hooks.slack.com/***');
  assert.equal(u.hasMask(webhook), true);
  assert.equal(u.hasMask('http://user:pass@host/x'), false);
  assert.equal(u.maskUrl('not a url'), '***');
});

test('pool attend les workers en cours avant de propager une erreur', async () => {
  let finished = false;
  await assert.rejects(u.pool([1, 2], 2, async n => {
    if (n === 1) throw new Error('boom');
    await new Promise(r => setTimeout(r, 60));
    finished = true;
  }), /boom/);
  assert.equal(finished, true, 'le worker en cours doit être terminé avant le rejet');
});

test('safeFetch transforme user:pass@ en Authorization Basic', async () => {
  let seen = null;
  const srv = http.createServer((req, res) => { seen = { url: req.url, auth: req.headers.authorization }; res.end('ok'); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  try {
    const r = await u.safeFetch(`http://user:p%40ss@127.0.0.1:${port}/path?x=1`, { headers: { 'X-Test': '1' } });
    assert.equal(await r.text(), 'ok');
    assert.equal(seen.url, '/path?x=1');
    assert.equal(seen.auth, 'Basic ' + Buffer.from('user:p@ss').toString('base64'));
  } finally { await new Promise(r => srv.close(r)); }
});

test('cliText retire tous les tirets initiaux', () => {
  assert.equal(u.cliText('--force', 50), 'force');
  assert.equal(u.cliText('- -x', 50), '-x');
  assert.equal(u.cliText('  --option value', 50), 'option value');
});

test('readLimited limite la taille', async () => {
  const srv = http.createServer((req, res) => { res.end('x'.repeat(2000)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/`);
    await assert.rejects(u.readLimited(r, 100), /trop volumineuse/);
  } finally { await new Promise(r => srv.close(r)); }
});
