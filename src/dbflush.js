'use strict';
// Periodic purge of expired decisions in the CrowdSec PostgreSQL database.
// Runs psql inside the database container through the Docker API (argument array, no shell). It relies on
// the image's local socket trust, so no database password is needed here.
// READ_ONLY=true (C.RO) disables every background write, including this purge.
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
  if (C.RO) { health.enabled = false; return health; }
  if (!C.DB_CONTAINER || running) return health;
  running = true;
  const target = C.DB_CONTAINER;       // the setting may change during a long purge: its result must not be shown for the new container
  try {
    const env = await docker.containerEnv(target);
    if (!env) throw new Error(`Container "${target}" not found`);
    const user = env.POSTGRES_USER || 'postgres', db = env.POSTGRES_DB || user;
    const r = await docker.execIn(target, ['psql', '-U', user, '-d', db, '-v', 'ON_ERROR_STOP=1', '-Atc', sql()], { timeout: 300000 });
    if (r.exitCode !== 0) throw new Error((r.stderr || r.stdout).trim().slice(0, 300) || 'psql exit code ' + r.exitCode);
    const n = Number((r.stdout.match(/DELETE (\d+)/) || [])[1] || 0);
    if (!C.RO && C.DB_CONTAINER === target) Object.assign(health, { ok: true, at: Date.now(), deleted: n, total: health.total + n, err: '' });
    console.log(`db flush: ${n} expired decisions removed`);
  } catch (e) {
    const err = redact(e.message).slice(0, 300);
    if (!C.RO && C.DB_CONTAINER === target) Object.assign(health, { ok: false, at: Date.now(), err });
    console.error('db flush:', err);
  } finally { running = false; }
  return health;
}

// Checked every minute so that enabling / disabling it in Settings applies without a restart.
function tick() {
  health.enabled = !C.RO && !!C.DB_CONTAINER;
  if (health.enabled && Date.now() - health.at >= C.DB_FLUSH_INTERVAL * 1000) run().catch(() => {});
}
function start() {
  health.enabled = !C.RO && !!C.DB_CONTAINER;
  if (C.RO) return;
  setTimeout(tick, 60000).unref?.();
  setInterval(tick, 60000).unref?.();
}
/** Called after the setting changes: run now when it was just enabled, reset the status when disabled. */
function changed() {
  health.enabled = !C.RO && !!C.DB_CONTAINER;
  Object.assign(health, { ok: null, at: 0, deleted: 0, err: '' });
  if (health.enabled) run().catch(() => {});
}

module.exports = { start, run, changed, health };
