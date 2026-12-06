'use strict';
// Periodic purge of expired decisions in the CrowdSec PostgreSQL database.
// Runs psql inside the database container through the Docker API (argument array, no shell). It relies on
// the image's local socket trust, so no database password is needed here.
const C = require('./config');
const docker = require('./docker');
const { redact } = require('./util');

const health = { enabled: false, ok: null, at: 0, deleted: 0, total: 0, err: '' };
let running = false;

function sql() {
  const keep = C.DB_FLUSH_KEEP_ORIGINS.map(o => `'${o}'`).join(',');
  return `DELETE FROM decisions WHERE until < now() - interval '${C.DB_FLUSH_GRACE_HOURS} hours'` + (keep ? ` AND origin NOT IN (${keep})` : '') + ';';
}

async function run() {
  if (!C.DB_CONTAINER || running) return health;
  running = true;
  try {
    const env = await docker.containerEnv(C.DB_CONTAINER);
    if (!env) throw new Error(`Container "${C.DB_CONTAINER}" not found`);
    const user = env.POSTGRES_USER || 'postgres', db = env.POSTGRES_DB || user;
    const r = await docker.execIn(C.DB_CONTAINER, ['psql', '-U', user, '-d', db, '-v', 'ON_ERROR_STOP=1', '-Atc', sql()], { timeout: 300000 });
    if (r.exitCode !== 0) throw new Error((r.stderr || r.stdout).trim().slice(0, 300) || 'psql exit code ' + r.exitCode);
    const n = Number((r.stdout.match(/DELETE (\d+)/) || [])[1] || 0);
    Object.assign(health, { ok: true, at: Date.now(), deleted: n, total: health.total + n, err: '' });
    console.log(`db flush: ${n} expired decisions removed`);
  } catch (e) {
    Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) });
    console.error('db flush:', health.err);
  } finally { running = false; }
  return health;
}

function start() {
  if (!C.DB_CONTAINER) return;
  health.enabled = true;
  setTimeout(run, 60000).unref?.();
  setInterval(run, C.DB_FLUSH_INTERVAL * 1000).unref?.();
}

module.exports = { start, run, health };
