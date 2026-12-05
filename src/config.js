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

module.exports = Object.freeze({
  PORT: num(env.PORT, 3000, 1, 65535),
  LAPI_URL: (env.LAPI_URL || 'http://crowdsec:8080').replace(/\/+$/, ''),
  MACHINE_ID: env.MACHINE_ID || '',
  MACHINE_PASSWORD: env.MACHINE_PASSWORD || '',
  UA: env.LAPI_USER_AGENT || 'curl/8.23.0',
  LAPI_BOUNCER_KEY: env.LAPI_BOUNCER_KEY || '',

  AUTH_USER: env.AUTH_USER || '',
  AUTH_PASS: env.AUTH_PASS || '',
  READONLY_USER: env.READONLY_USER || '',
  READONLY_PASS: env.READONLY_PASS || '',
  RO: env.READ_ONLY === 'true',

  AUDIT_FILE: env.AUDIT_FILE || '',
  STATS_DAYS: num(env.STATS_DAYS, 365, 1, 3650),
  DDNS_INTERVAL: num(env.DDNS_INTERVAL, 300, 30, 86400),
  DATA_DIR: env.DATA_DIR || '/data',

  CROWDSEC_CONTAINER: env.CROWDSEC_CONTAINER || 'crowdsec',
  DOCKER_SOCKET: env.DOCKER_SOCKET || '/var/run/docker.sock',
  METRICS_URLS: env.METRICS_URLS || '',

  MAP_SERVER_LAT: optNum(env.MAP_SERVER_LAT),
  MAP_SERVER_LON: optNum(env.MAP_SERVER_LON),
  MAP_SERVER_NAME: env.MAP_SERVER_NAME || '',

  // Sécurité (v2.2)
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

  PUBLIC_DIR: path.join(__dirname, '..', 'public'),
});
