'use strict';
// Periodic purge of expired decisions in the CrowdSec PostgreSQL / MySQL / MariaDB database.
// Uniform model in Docker and Kubernetes/broker: the local client (psql or mariadb/mysql, both
// installed in the image) runs in the UI or broker container and connects over TCP to
// DB_HOST:DB_PORT. The password is read from a mounted secret file (DB_PASSWORD_FILE) and passed
// through PGPASSWORD / MYSQL_PWD in the child process environment, never in argv. No container or
// pod exec is used for database access.
const C = require('./config');
const runtime = require('./runtime');
const { readPassword } = require('./dbsecret');
const { runLocal } = require('./localexec');
const { redact } = require('./util');

const health = { enabled: false, ok: null, at: 0, deleted: 0, total: 0, err: '' };
let running = false;
const IDENT = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,62}$/;
const HOST = /^[A-Za-z0-9][A-Za-z0-9.:_-]{0,252}$/;

function keepOrigins() {
  return C.DB_FLUSH_KEEP_ORIGINS.map(o => `'${o}'`).join(',');
}
function sqlPostgres() {
  const keep = keepOrigins();
  return `DELETE FROM decisions WHERE until < now() - interval '${C.DB_FLUSH_GRACE_HOURS} hours'` + (keep ? ` AND origin NOT IN (${keep})` : '') + ';';
}
function sqlMysql() {
  const keep = keepOrigins();
  return `DELETE FROM decisions WHERE \`until\` < UTC_TIMESTAMP() - INTERVAL ${C.DB_FLUSH_GRACE_HOURS} HOUR` + (keep ? ` AND origin NOT IN (${keep})` : '') + '; SELECT ROW_COUNT();';
}

/** Whether the database target is fully configured (engine, host, user and password source). */
function configured() {
  return (C.DB_TYPE === 'postgres' || C.DB_TYPE === 'mysql') && !!C.DB_HOST && !!C.DB_USER
    && (!!C.BROKER_URL || !!C.DB_PASSWORD_FILE);
}
/** Whether the purge is active: target configured and the Settings toggle not off. */
function enabled() {
  return configured() && C.DB_FLUSH_ENABLED !== '0';
}

function validateTarget() {
  if (!C.DB_HOST) throw new Error('DB_HOST requis pour le nettoyage de la base');
  if (!HOST.test(C.DB_HOST)) throw new Error('DB_HOST invalide');
}

/** Runs the database client locally (or through the broker, which runs it locally itself). */
async function runDbClient(bin, args, passwordEnv) {
  const timeout = 300000;
  if (C.BROKER_URL) {
    // Broker mode: the broker reads DB_PASSWORD_FILE itself; the UI never sees the database password.
    // The broker validates the exact argv and pins DB_HOST/DB_PORT/user/database to its own config.
    return runtime.runLocal([bin, ...args], { timeout });
  }
  const env = { [passwordEnv]: readPassword(C.DB_PASSWORD_FILE) };
  return runLocal([bin, ...args], { env, timeout });
}

async function runPostgres() {
  const user = C.DB_USER || 'postgres';
  const db = C.DB_NAME || user;
  if (!IDENT.test(user)) throw new Error('DB_USER invalide');
  if (!IDENT.test(db)) throw new Error('DB_NAME invalide');
  validateTarget();

  const args = [
    '-h', C.DB_HOST, '-p', String(C.DB_PORT),
    '-U', user, '-d', db,
    '-v', 'ON_ERROR_STOP=1', '-Atc', sqlPostgres(),
  ];
  const r = await runDbClient('psql', args, 'PGPASSWORD');
  if (r.exitCode !== 0) throw new Error((r.stderr || r.stdout).trim().slice(0, 300) || 'psql exit code ' + r.exitCode);
  return Number((r.stdout.match(/DELETE (\d+)/) || [])[1] || 0);
}

async function runMysql() {
  const user = C.DB_USER || 'root';
  const db = C.DB_NAME || 'crowdsec';
  if (!IDENT.test(user)) throw new Error('DB_USER invalide');
  if (!IDENT.test(db)) throw new Error('DB_NAME invalide');
  validateTarget();

  const args = [
    '--batch', '--skip-column-names',
    '-h', C.DB_HOST, '-P', String(C.DB_PORT),
    '-u', user, '-D', db,
    '-e', sqlMysql(),
  ];

  // MySQL images ship only `mysql`, MariaDB >= 11 only `mariadb`: fall back when the client is absent.
  // Locally (image ships mariadb-client) prefer `mariadb` to avoid the mysql symlink deprecation warning.
  const clients = ['mariadb', 'mysql'];
  let client = clients[0], r;
  for (const c of clients) {
    client = c;
    r = await runDbClient(c, args, 'MYSQL_PWD');
    if (r.exitCode !== 126 && r.exitCode !== 127) break;
  }
  if (r.exitCode !== 0) throw new Error((r.stderr || r.stdout).trim().slice(0, 300) || `${client} exit code ${r.exitCode}`);
  const m = r.stdout.trim().match(/^(\d+)$/);
  return m ? Number(m[1]) : 0;
}

async function run() {
  if (!enabled() || running) return health;
  running = true;
  try {
    let n;
    if (C.DB_TYPE === 'postgres') {
      n = await runPostgres();
    } else if (C.DB_TYPE === 'mysql') {
      n = await runMysql();
    } else {
      throw new Error(`DB_TYPE invalide : "${C.DB_TYPE}" (postgres ou mysql)`);
    }
    Object.assign(health, { ok: true, at: Date.now(), deleted: n, total: health.total + n, err: '' });
    console.log(`db flush: ${n} expired decisions removed`);
  } catch (e) {
    Object.assign(health, { ok: false, at: Date.now(), err: redact(e.message).slice(0, 300) });
    console.error('db flush:', health.err);
  } finally { running = false; }
  return health;
}

// Checked every minute so that enabling / disabling it in Settings applies without a restart.
function tick() {
  health.enabled = enabled();
  if (health.enabled && Date.now() - health.at >= C.DB_FLUSH_INTERVAL * 1000) run();
}
function start() {
  health.enabled = enabled();
  setTimeout(tick, 60000).unref?.();
  setInterval(tick, 60000).unref?.();
}
/** Called after the setting changes: run now when it was just enabled, reset the status when disabled. */
function changed() {
  health.enabled = enabled();
  Object.assign(health, { ok: null, at: 0, deleted: 0, err: '' });
  if (health.enabled) run();
}

module.exports = { start, run, changed, enabled, configured, health, sql: () => (C.DB_TYPE === 'mysql' ? sqlMysql() : sqlPostgres()) };
