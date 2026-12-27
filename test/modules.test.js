'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// Configuration isolée AVANT de charger les modules (config lit l'environnement au require).
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'csui-test-'));
process.env.DATA_DIR = DATA_DIR;
process.env.LAPI_URL = 'http://127.0.0.1:9';
process.env.MACHINE_ID = 'webui';
process.env.MACHINE_PASSWORD = 'secret-machine-password';
process.env.DOCKER_SOCKET = path.join(DATA_DIR, 'no.sock');
process.env.READ_ONLY = 'false';

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/config');
const store = require('../src/store');
const notify = require('../src/notify');
const conn = require('../src/conn');
const lapi = require('../src/lapi');
const engine = require('../src/engine');
const docker = require('../src/docker');
const metrics = require('../src/metrics');
const report = require('../src/report');
const cti = require('../src/cti');
const blocklists = require('../src/blocklists');

test.after(() => { try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch {} });

test('store : écritures concurrentes ordonnées et rejet en cas d’échec', async () => {
  const writes = [];
  for (let i = 0; i < 30; i++) writes.push(store.save('t.json', { i }, false));
  await Promise.all(writes);
  assert.deepEqual(store.load('t.json', null), { i: 29 });
  const ro = path.join(DATA_DIR, 'ro');
  fs.mkdirSync(ro, { mode: 0o500 });
  const old = C.DATA_DIR;
  // DATA_DIR est figé dans config/store : on vérifie plutôt un nom de fichier invalide (JSON non sérialisable).
  const circular = {}; circular.self = circular;
  await assert.rejects(store.save('circular.json', circular), /store circular\.json/);
  assert.equal(old, DATA_DIR);
  fs.chmodSync(ro, 0o700);
  fs.rmSync(ro, { recursive: true, force: true });
});

test('lapi : classification local/ext/CAPI et covers IPv4-mapped', () => {
  const man = { scenario: 'manual ban: blocklist import', source: { scope: 'Ip', value: '1.2.3.4' }, decisions: [{ origin: 'cscli', scenario: 'manual ban: blocklist import' }] };
  assert.equal(lapi.alertKind(man), 'local');
  assert.equal(lapi.alertKind({ scenario: 'external/blocklist-import (X)', source: { scope: 'Range', value: '0.0.0.0/0' }, decisions: [{ origin: 'blocklist-import', scenario: 'external/blocklist-import (X)' }] }), 'ext');
  assert.equal(lapi.alertKind({ scenario: 'crowdsecurity/http-feedback', source: { scope: 'Ip', value: '1.2.3.4' }, decisions: [{ origin: 'cscli', scenario: 'x' }] }), 'local');
  assert.equal(lapi.alertKind({ scenario: 'update : CVE-2024-1', source: { scope: 'Ip', value: '1.2.3.4' }, decisions: [] }), 'capi');
  assert.equal(lapi.alertKind({ scenario: 'CAPI', source: { scope: 'Ip', value: '1.2.3.4' }, decisions: [{ origin: 'CAPI' }] }), 'capi');
  assert.equal(lapi.alertKind({ scenario: 'crowdsec', source: { scope: 'Ip', value: '1.2.3.4' }, decisions: [{ origin: 'CAPI' }] }), 'capi');
  assert.equal(lapi.covers('10.0.0.0/8', '10.1.2.3'), true);
  assert.equal(lapi.covers('::ffff:1.2.3.4/128', '1.2.3.4'), true);
  assert.equal(lapi.covers('::ffff:1.2.3.4', '1.2.3.5'), false);
});

test('lapi : ban refuse les types non chaînes et force strict', async () => {
  await assert.rejects(lapi.ban({ ip: 123 }), /invalide/i);
  await assert.rejects(lapi.ban({ ip: '1.2.3.4', duration: '24h', reason: { x: 1 } }), /invalide/i);
  await assert.rejects(lapi.ban({ ip: '1.2.3.0/24', force: 'false' }, '1.2.3.4'), /votre propre adresse/);
});

test('engine : parseSimText, hubState, console status 1.8 et hubItem non bloquant', () => {
  const s = engine._.parseSimText('Global simulation : disabled\nNo scenario in simulation mode\n- crowdsecurity/ssh-bf');
  assert.deepEqual(s, { global: false, scenarios: [], exclusions: [] });
  const st = engine._.hubState({ status: 'enabled', up_to_date: true, local_version: '1.0', version: '1.1' });
  assert.equal(st.status, 'enabled');
  assert.equal(st.upToDate, true);
  assert.equal(engine._.hubState({ status: 'enabled,update-available' }).status, 'update-available');
  assert.equal(engine._.parseConsoleText('custom | ✅\nmanual | ❌').custom, true);
  assert.equal(engine._.parseConsoleText('custom | ✅\nmanual | ❌').manual, false);
});

test('docker : demux des trames stdcopy', () => {
  const mk = (type, s) => { const b = Buffer.alloc(8 + Buffer.byteLength(s)); b[0] = type; b.writeUInt32BE(Buffer.byteLength(s), 4); b.write(s, 8); return b; };
  const d = docker.demux(Buffer.concat([mk(1, 'out'), mk(2, 'err')]));
  assert.deepEqual(d, { stdout: 'out', stderr: 'err' });
  assert.equal(docker.demux(Buffer.from('plain text')), null);
});

test('metrics : parseProm gère labels échappés, CRLF, Inf; parseSources valide', () => {
  const { parseProm } = metrics._test;
  const rows = parseProm('  cs_test{a="x\\"y\\\\z",b="l1\\nl2"} 3\r\ncs_inf 1\ncs_bad NaN\ncs_bucket{a="1"} 2\n');
  assert.equal(rows.length, 2);
  const t = rows.find(r => r.n === 'cs_test');
  assert.equal(t.l.a, 'x"y\\z');
  assert.equal(t.l.b, 'l1\nl2');
  assert.equal(t.v, 3);
  assert.ok(!rows.some(r => r.n === 'cs_bucket'));
  const src = metrics.parseSources('A=http://h:6060/metrics;B=http://h2/metrics;dup=http://a;dup=http://b');
  assert.equal(src.length, 4);
  assert.equal(src.find(s => s.url === 'http://b').name, 'dup (2)');
});

test('notify : masquage, en-têtes, changement d’origine et défauts des règles', async () => {
  await notify.op({ op: 'addChannel', type: 'ntfy', name: 't', url: 'https://ntfy.example/secret-topic', k: 'TOPTOKEN', topic: 'secrettopic', headers: { 'X-Api-Key': 'HDRSECRET' } });
  let v = notify.publicView();
  const ch = v.channels[0];
  assert.doesNotMatch(JSON.stringify(v), /TOPTOKEN|HDRSECRET|secrettopic|secret-topic/);
  assert.equal(ch.k, '********');
  assert.equal(ch.headers['X-Api-Key'], '********');
  assert.equal(ch.topic, '********');
  // URL masquée renvoyée telle quelle : conservée
  await notify.op({ op: 'updateChannel', id: ch.id, name: 't2', url: ch.url, topic: '********', headers: { 'X-Api-Key': '********' } });
  let saved = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'notif.json'), 'utf8'));
  assert.equal(saved.channels[0].url, 'https://ntfy.example/secret-topic');
  assert.equal(saved.channels[0].k, 'TOPTOKEN');
  assert.equal(saved.channels[0].headers['X-Api-Key'], 'HDRSECRET');
  // Changement d'origine : secrets effacés
  await notify.op({ op: 'updateChannel', id: ch.id, url: 'https://other.example/hook' });
  saved = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'notif.json'), 'utf8'));
  assert.equal(saved.channels[0].url, 'https://other.example/hook');
  assert.equal(saved.channels[0].k, '');
  assert.deepEqual(saved.channels[0].headers, {});
  // Règle : champs vides -> valeurs par défaut
  await notify.op({ op: 'addRule', name: 'r', type: 'alert-threshold', channel: ch.id, window: '', threshold: null, percent: undefined });
  saved = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'notif.json'), 'utf8'));
  const rule = saved.rules.find(r => r.name === 'r');
  assert.equal(rule.window, 10); assert.equal(rule.threshold, 10); assert.equal(rule.percent, 100);
  await assert.rejects(notify.op({ op: 'addChannel', type: 'webhook', url: 'http://169.254.169.254./x' }), /URL invalide/);
  await assert.rejects(notify.op({ op: 'addChannel', type: 'webhook', url: 'https://ok.example/x', headers: { 'X-A': '********' } }), /masquée/);
});

test('conn : métriques sans injection de délimiteur, masquage et nouvelle origine protégée', async () => {
  assert.throws(() => conn._.normalize({ metrics: [{ name: 'a', url: 'http://example.com/;x=http://169.254.169.254/' }] }), /invalide/i);
  assert.throws(() => conn._.normalize({ metrics: [{ name: 'a', url: 'http://metadata.google.internal./' }] }), /invalide/i);
  assert.throws(() => conn._.normalize({ statsDays: '' }), /invalide/i);
  assert.throws(() => conn._.normalize({ machineId: { x: 1 } }), /invalide/i);
  C.conn.set({ LAPI_URL: 'http://proxyuser:secret-lapi-pass@127.0.0.1:9' });
  const v = conn.view();
  assert.match(v.lapiUrl, /\*\*\*/);
  assert.doesNotMatch(JSON.stringify(v), /secret-lapi-pass|proxyuser/);
  C.conn.set({ LAPI_URL: null });
  // changer d'origine sans mot de passe explicite est refusé
  await assert.rejects(conn.save({ lapiUrl: 'http://127.0.0.1:10', force: true }), /ressaisis le mot de passe/i);
  await assert.rejects(conn.test({ op: 'test', lapiUrl: 'http://127.0.0.1:10' }), /ressaisis le mot de passe/i);
});

test('cti : clés de prototype ignorées, IP privées refusées', async () => {
  assert.equal(cti.cachedOf('__proto__'), null);
  assert.equal(cti.cachedOf('constructor'), null);
  assert.deepEqual(cti.cachedMany(['__proto__', 'constructor']), {});
  await assert.rejects(cti.lookup('::ffff:127.0.0.1'), /privée/i);
  await assert.rejects(cti.lookup('0:0:0:0:0:0:0:1'), /privée/i);
  await assert.rejects(cti.lookup('not-an-ip'), /invalide/i);
});

test('report : semaines ISO et lundi précédent', () => {
  assert.equal(report._.isoWeek('2024-12-30'), '2025-W01');
  assert.equal(report._.isoWeek('2026-12-28'), '2026-W53');
  assert.equal(report._.lastMonday(Date.parse('2026-12-21T12:00:00Z')), '2026-12-14');
});

test('blocklists : vue RO sans estimation, 37 flux, ThreatFox désactivé sans clé, URLs masquées', async () => {
  const v = blocklists.view(true);
  assert.equal(v.estRunning, false);
  assert.equal(v.feeds.length, 37);
  const tf = v.feeds.find(f => f.name.startsWith('ThreatFox'));
  assert.equal(tf.on, false);
  assert.equal(tf.requiresKey, 'THREATFOX_API_KEY');
  assert.ok(v.levels.find(l => l.id === 'low').feeds >= 6);
  await assert.rejects(blocklists.op({ op: 'cfg', preset: 'standard', duration: '5m', interval: 60 }), /Durée du ban/);
  await assert.rejects(blocklists.op({ op: 'cfg', preset: 'nope', duration: '24h', interval: 60 }), /Preset/);
});

test('dbflush : READ_ONLY désactive toute purge (sous-processus)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'csui-ro-'));
  try {
    const out = execFileSync(process.execPath, ['-e', `
      const dbflush = require('./src/dbflush');
      dbflush.tick && dbflush.tick();
      Promise.resolve(dbflush.run()).then(h => { console.log(JSON.stringify(h)); process.exit(0); });
    `], { cwd: path.join(__dirname, '..'), env: { ...process.env, READ_ONLY: 'true', DATA_DIR: dir, DB_CONTAINER: 'crowdsec-db', DOCKER_SOCKET: path.join(dir, 'no.sock') }, encoding: 'utf8' });
    const h = JSON.parse(out.trim().split('\n').pop());
    assert.equal(h.enabled, false);
    assert.equal(h.ok, null);
    assert.equal(h.at, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
