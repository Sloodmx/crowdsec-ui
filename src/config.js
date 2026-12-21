'use strict';
// Configuration centralisée : mêmes variables d'environnement que la v1 (compatibilité docker-compose.yml).
const path = require('path');
const env = process.env;

const num = (v, d, min, max) => {
  if (v === undefined || v === '') return d;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : d;
};
const optNum = v => (v !== undefined && v !== '' && Number.isFinite(+v) ? +v : null);
const normDbType = v => {
  const t = String(v || 'postgres').trim().toLowerCase();
  return t === 'postgresql' ? 'postgres' : t === 'mariadb' ? 'mysql' : (t || 'postgres');
};
const envDbPort = Number(env.DB_PORT);
const ENV_DB_PORT = Number.isInteger(envDbPort) && envDbPort >= 1 && envDbPort <= 65535 ? envDbPort : null;
const envFlushEnabled = env.DB_FLUSH_ENABLED === undefined || env.DB_FLUSH_ENABLED === '' ? ''
  : (/^(1|true|yes|on)$/i.test(env.DB_FLUSH_ENABLED) ? '1' : '0');

/*
 * Connexion modifiable depuis Paramètres (v3.6) : URL du LAPI, machine, clé bouncer, URLs de métriques.
 * Valeurs par défaut = variables d'environnement ; une valeur enregistrée dans l'interface
 * (DATA_DIR/connection.json) a priorité. Exposées par des accesseurs : le reste du code lit C.LAPI_URL etc.
 * comme avant, et un changement s'applique sans redémarrage.
 */
const fs = require('fs');
const CONN_KEYS = ['LAPI_URL', 'MACHINE_ID', 'MACHINE_PASSWORD', 'LAPI_BOUNCER_KEY', 'METRICS_URLS', 'CROWDSEC_CONTAINER', 'DDNS_INTERVAL', 'STATS_DAYS',
  'DB_TYPE', 'DB_HOST', 'DB_PORT', 'DB_USER', 'DB_NAME', 'DB_FLUSH_ENABLED', 'DB_FLUSH_INTERVAL'];
/** Clés numériques : [min, max]. */
const CONN_NUM = { DDNS_INTERVAL: [30, 86400], STATS_DAYS: [1, 3650], DB_FLUSH_INTERVAL: [300, 86400] };
const ENV_CONN = {
  LAPI_URL: (env.LAPI_URL || 'http://crowdsec:8080').replace(/\/+$/, ''), MACHINE_ID: env.MACHINE_ID || '', MACHINE_PASSWORD: env.MACHINE_PASSWORD || '',
  LAPI_BOUNCER_KEY: env.LAPI_BOUNCER_KEY || '', METRICS_URLS: env.METRICS_URLS || '',
  CROWDSEC_CONTAINER: env.CROWDSEC_CONTAINER || 'crowdsec', DDNS_INTERVAL: num(env.DDNS_INTERVAL, 300, 30, 86400), STATS_DAYS: num(env.STATS_DAYS, 365, 1, 3650),
  DB_TYPE: normDbType(env.DB_TYPE), DB_HOST: env.DB_HOST || '', DB_PORT: ENV_DB_PORT, DB_USER: env.DB_USER || '', DB_NAME: env.DB_NAME || '',
  DB_FLUSH_ENABLED: envFlushEnabled,
  DB_FLUSH_INTERVAL: num(env.DB_FLUSH_INTERVAL, 3600, 300, 86400),
};
/* Containers the UI may exec into, inspect or restart through the Docker socket. A UI admin can only pick
 * names from this list, so a stolen session cannot turn the socket against unrelated containers.
 * Default: the CrowdSec container named in the environment; extend with ALLOWED_CONTAINERS. */
const ALLOWED_CONTAINERS = new Set([ENV_CONN.CROWDSEC_CONTAINER,
  ...String(env.ALLOWED_CONTAINERS || '').split(',').map(s => s.trim().replace(/^["']+|["']+$/g, ''))].filter(Boolean));
const CONN_FILE = path.join(env.DATA_DIR || '/data', 'connection.json');
let UI_CONN = {};
try { const j = JSON.parse(fs.readFileSync(CONN_FILE, 'utf8')); if (j && typeof j === 'object') for (const k of CONN_KEYS) if (typeof j[k] === 'string') UI_CONN[k] = j[k]; } catch {}
const connGet = k => {
  if (k === 'DB_TYPE') return normDbType(UI_CONN[k] !== undefined ? UI_CONN[k] : ENV_CONN[k]);
  if (k === 'DB_PORT') {
    const raw = UI_CONN[k] !== undefined ? UI_CONN[k] : ENV_CONN[k];
    const p = Number(raw);
    if (raw !== null && raw !== '' && Number.isInteger(p) && p >= 1 && p <= 65535) return p;
    return connGet('DB_TYPE') === 'mysql' ? 3306 : 5432;
  }
  if (UI_CONN[k] === undefined) return ENV_CONN[k];
  const r = CONN_NUM[k]; return r ? num(UI_CONN[k], ENV_CONN[k], r[0], r[1]) : UI_CONN[k];
};

const C = {
  PORT: num(env.PORT, 3000, 1, 65535),
  UA: env.LAPI_USER_AGENT || 'curl/8.23.0',

  AUTH_USER: env.AUTH_USER || '',
  AUTH_PASS: env.AUTH_PASS || '',
  READONLY_USER: env.READONLY_USER || '',
  READONLY_PASS: env.READONLY_PASS || '',
  RO: env.READ_ONLY === 'true',

  AUDIT_FILE: env.AUDIT_FILE || '',
  DATA_DIR: env.DATA_DIR || '/data',

  DOCKER_SOCKET: env.DOCKER_SOCKET || '/var/run/docker.sock',

  // v3.11 : backend Kubernetes. Quand l'UI tourne dans un pod (k3s = containerd, pas de socket Docker),
  // cscli est exécuté via l'API du serveur (pods/exec), avec le service account du pod.
  // Activé automatiquement dans un cluster ; K8S=false force le backend Docker.
  K8S: env.K8S !== 'false' && (env.K8S === 'true' || !!env.KUBERNETES_SERVICE_HOST),
  K8S_NAMESPACE: env.K8S_NAMESPACE || '',                        // vide = namespace du service account
  CROWDSEC_POD: env.CROWDSEC_POD || '',                          // nom de pod explicite (sinon sélecteur)
  CROWDSEC_LABEL_SELECTOR: env.CROWDSEC_LABEL_SELECTOR || 'k8s-app=crowdsec,type=lapi',
  CROWDSEC_K8S_CONTAINER: env.CROWDSEC_K8S_CONTAINER || '',      // vide = crowdsec / crowdsec-lapi / 1er conteneur
  K8S_TIMEOUT: num(env.K8S_TIMEOUT, 60000, 1000, 600000),
  BROKER_URL: (env.BROKER_URL || '').replace(/\/+$/, ''),       // broker cscli en sidecar (voir broker.js) : l'UI n'a alors aucun accès à l'API Kubernetes

  MAP_SERVER_LAT: optNum(env.MAP_SERVER_LAT),
  MAP_SERVER_LON: optNum(env.MAP_SERVER_LON),
  MAP_SERVER_NAME: env.MAP_SERVER_NAME || '',

  // Sécurité (v2.2)
  COOKIE_SECURE: env.COOKIE_SECURE === 'true',                   // force the Secure cookie flag (HTTPS proxy without TRUST_PROXY)
  TRUST_PROXY: env.TRUST_PROXY === 'true',                       // lire l'IP client dans X-Forwarded-For (dernier saut)
  ALLOWED_HOSTS: (env.ALLOWED_HOSTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
  GEOIP_LOOKUP: env.GEOIP_LOOKUP !== 'false',                    // géolocalisation ipwho.is des IP inconnues

  // Nouveaux réglages optionnels (valeurs par défaut sûres)
  FEED_MAX_BYTES: num(env.FEED_MAX_BYTES, 25 * 1024 * 1024, 64 * 1024, 200 * 1024 * 1024),
  FEED_CONCURRENCY: num(env.FEED_CONCURRENCY, 3, 1, 8),

  // v3.5 : réputation CrowdSec CTI (clé gratuite « Community » : 120 recherches / mois)
  CTI_API_KEY: env.CTI_API_KEY || '',
  CTI_MONTHLY_LIMIT: num(env.CTI_MONTHLY_LIMIT, 120, 1, 1e7),
  CTI_CACHE_DAYS: num(env.CTI_CACHE_DAYS, 7, 1, 365),
  CTI_URL: env.CTI_URL || 'https://cti.api.crowdsec.net/v2/smoke/',

  // v3.8 : AbuseIPDB en API directe (clé gratuite : 5 téléchargements de la liste noire par jour)
  ABUSEIPDB_API_KEY: (env.ABUSEIPDB_API_KEY || (() => { try { return env.ABUSEIPDB_API_KEY_FILE ? fs.readFileSync(env.ABUSEIPDB_API_KEY_FILE, 'utf8') : ''; } catch { return ''; } })()).trim(),
  ABUSEIPDB_URL: env.ABUSEIPDB_URL || 'https://api.abuseipdb.com/api/v2/blacklist',

  // v3.10: periodic purge of expired decisions in the CrowdSec PostgreSQL / MySQL / MariaDB database.
  // Uniform model: the local client (psql or mariadb/mysql) runs in the UI or broker container and
  // connects over TCP to DB_HOST:DB_PORT in Docker and Kubernetes alike. DB_TYPE/DB_HOST/DB_PORT/DB_USER/DB_NAME
  // and DB_FLUSH_ENABLED are connection keys (editable in Settings, env defaults); DB_PASSWORD_FILE holds the
  // mounted password secret and is never editable. No container/pod exec.
  // CrowdSec's own db_config.flush only prunes alerts, so expired blocklist decisions pile up and slow down
  // /v1/decisions/stream until bouncers time out.
  DB_PASSWORD_FILE: env.DB_PASSWORD_FILE || '',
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
