'use strict';
// Configuration centralisée : mêmes variables d'environnement que la v1 (compatibilité docker-compose.yml).
const path = require('path');
const env = process.env;
const trim = v => (typeof v === 'string' ? v.trim() : v);
const truthy = v => ['true', '1', 'yes', 'on'].includes(String(v ?? '').trim().toLowerCase());

const num = (v, d, min, max) => {
  if (v === undefined || v === null) return d;
  const s = String(v).trim();
  if (s === '') return d;
  const n = Number(s);
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : d;
};
const optNum = (v, min = -Infinity, max = Infinity) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/*
 * Connexion modifiable depuis Paramètres (v3.6) : URL du LAPI, machine, clé bouncer, URLs de métriques.
 * Valeurs par défaut = variables d'environnement ; une valeur enregistrée dans l'interface
 * (DATA_DIR/connection.json) a priorité. Exposées par des accesseurs : le reste du code lit C.LAPI_URL etc.
 * comme avant, et un changement s'applique sans redémarrage.
 */
const fs = require('fs');
const CONN_KEYS = ['LAPI_URL', 'MACHINE_ID', 'MACHINE_PASSWORD', 'LAPI_BOUNCER_KEY', 'METRICS_URLS', 'CROWDSEC_CONTAINER', 'DDNS_INTERVAL', 'STATS_DAYS', 'DB_CONTAINER', 'DB_FLUSH_INTERVAL'];
/** Clés numériques : [min, max]. */
const CONN_NUM = { DDNS_INTERVAL: [30, 86400], STATS_DAYS: [1, 3650], DB_FLUSH_INTERVAL: [300, 86400] };
const ENV_CONN = {
  LAPI_URL: String(env.LAPI_URL || 'http://crowdsec:8080').trim().replace(/\/+$/, ''),
  MACHINE_ID: String(env.MACHINE_ID || '').trim(), MACHINE_PASSWORD: env.MACHINE_PASSWORD || '',
  LAPI_BOUNCER_KEY: String(env.LAPI_BOUNCER_KEY || '').trim(), METRICS_URLS: env.METRICS_URLS || '',
  CROWDSEC_CONTAINER: String(env.CROWDSEC_CONTAINER || 'crowdsec').trim(), DDNS_INTERVAL: num(env.DDNS_INTERVAL, 300, 30, 86400), STATS_DAYS: num(env.STATS_DAYS, 365, 1, 3650),
  DB_CONTAINER: String(env.DB_CONTAINER || '').trim(),
  DB_FLUSH_INTERVAL: num(env.DB_FLUSH_INTERVAL, 3600, 300, 86400),
};
/* Containers the UI may exec into, inspect or restart through the Docker socket. A UI admin can only pick
 * names from this list, so a stolen session cannot turn the socket against unrelated containers.
 * Default: the CrowdSec and database containers named in the environment; extend with ALLOWED_CONTAINERS. */
const ALLOWED_CONTAINERS = new Set([ENV_CONN.CROWDSEC_CONTAINER, ENV_CONN.DB_CONTAINER,
  ...String(env.ALLOWED_CONTAINERS || '').split(',').map(s => s.trim().replace(/^["']+|["']+$/g, '').trim())].filter(Boolean));
const CONN_FILE = path.join(env.DATA_DIR || '/data', 'connection.json');
let UI_CONN = {};
try {
  const j = JSON.parse(fs.readFileSync(CONN_FILE, 'utf8'));
  if (j && typeof j === 'object' && !Array.isArray(j)) for (const k of CONN_KEYS) if (typeof j[k] === 'string') UI_CONN[k] = j[k];
} catch {}
const connGet = k => { if (UI_CONN[k] === undefined) return ENV_CONN[k]; const r = CONN_NUM[k]; return r ? num(UI_CONN[k], ENV_CONN[k], r[0], r[1]) : UI_CONN[k]; };

const C = {
  PORT: num(env.PORT, 3000, 1, 65535),
  UA: env.LAPI_USER_AGENT || 'curl/8.23.0',

  AUTH_USER: env.AUTH_USER || '',
  AUTH_PASS: env.AUTH_PASS || '',
  READONLY_USER: env.READONLY_USER || '',
  READONLY_PASS: env.READONLY_PASS || '',
  RO: truthy(env.READ_ONLY),

  AUDIT_FILE: env.AUDIT_FILE || '',
  DATA_DIR: env.DATA_DIR || '/data',

  DOCKER_SOCKET: env.DOCKER_SOCKET || '/var/run/docker.sock',

  MAP_SERVER_LAT: optNum(env.MAP_SERVER_LAT, -90, 90),
  MAP_SERVER_LON: optNum(env.MAP_SERVER_LON, -180, 180),
  MAP_SERVER_NAME: env.MAP_SERVER_NAME || '',

  // Sécurité (v2.2)
  COOKIE_SECURE: truthy(env.COOKIE_SECURE),                     // force the Secure cookie flag (HTTPS proxy without TRUST_PROXY)
  TRUST_PROXY: truthy(env.TRUST_PROXY),                         // lire l'IP client dans X-Forwarded-For (dernier saut)
  ALLOWED_HOSTS: (env.ALLOWED_HOSTS || '').split(',').map(s => s.trim().toLowerCase().replace(/\.+$/, '')).filter(Boolean),
  GEOIP_LOOKUP: !['false', '0', 'no', 'off'].includes(String(env.GEOIP_LOOKUP ?? '').trim().toLowerCase()), // géolocalisation ipwho.is des IP inconnues

  // Nouveaux réglages optionnels (valeurs par défaut sûres)
  FEED_MAX_BYTES: num(env.FEED_MAX_BYTES, 25 * 1024 * 1024, 64 * 1024, 200 * 1024 * 1024),
  FEED_CONCURRENCY: num(env.FEED_CONCURRENCY, 3, 1, 8),

  // v3.5 : réputation CrowdSec CTI (clé gratuite « Community » : 120 recherches / mois)
  CTI_API_KEY: env.CTI_API_KEY || '',
  CTI_MONTHLY_LIMIT: num(env.CTI_MONTHLY_LIMIT, 120, 1, 1e7),
  CTI_CACHE_DAYS: num(env.CTI_CACHE_DAYS, 7, 1, 365),
  CTI_URL: String(env.CTI_URL || 'https://cti.api.crowdsec.net/v2/smoke/').trim(),

  // v3.8 : AbuseIPDB en API directe (clé gratuite : 5 téléchargements de la liste noire par jour)
  ABUSEIPDB_API_KEY: (env.ABUSEIPDB_API_KEY || (() => { try { return env.ABUSEIPDB_API_KEY_FILE ? fs.readFileSync(env.ABUSEIPDB_API_KEY_FILE, 'utf8') : ''; } catch { return ''; } })()).trim(),
  ABUSEIPDB_URL: String(env.ABUSEIPDB_URL || 'https://api.abuseipdb.com/api/v2/blacklist').trim(),

  // v3.10: periodic purge of expired decisions in the CrowdSec PostgreSQL database.
  DB_FLUSH_GRACE_HOURS: num(env.DB_FLUSH_GRACE_HOURS, 1, 0, 720),
  // Origins never purged, so the history of local detections and manual bans stays complete.
  DB_FLUSH_KEEP_ORIGINS: (env.DB_FLUSH_KEEP_ORIGINS ?? 'crowdsec,cscli').split(',').map(s => s.trim()).filter(s => /^[\w.:-]{1,64}$/.test(s)),

  PUBLIC_DIR: path.join(__dirname, '..', 'public'),
};
for (const k of CONN_KEYS) Object.defineProperty(C, k, { get: () => connGet(k), enumerable: true });
/** Connexion : origine de chaque valeur, et mise à jour (null = revenir à la variable d'environnement). */
C.conn = Object.freeze({
  KEYS: CONN_KEYS, NUM: CONN_NUM, FILE: CONN_FILE,
  source: k => (UI_CONN[k] !== undefined ? 'ui' : ENV_CONN[k] ? 'env' : 'none'),
  envValue: k => ENV_CONN[k],
  set(patch) { const next = { ...UI_CONN }; for (const [k, v] of Object.entries(patch)) { if (!CONN_KEYS.includes(k)) continue; if (v === null) delete next[k]; else next[k] = String(v); } UI_CONN = next; return { ...UI_CONN }; },
  saved: () => ({ ...UI_CONN }),
  allowed: name => ALLOWED_CONTAINERS.has(String(name || '')),
  allowedList: () => [...ALLOWED_CONTAINERS],
});
module.exports = Object.freeze(C);
