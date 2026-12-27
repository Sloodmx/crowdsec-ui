'use strict';
// Position du serveur pour la carte : forcée par variables d'environnement ou géolocalisée via ipwho.is.
const net = require('net');
const dns = require('dns').promises;
const C = require('./config');
const { isPrivateIp, canonIp, safeFetch, readLimited } = require('./util');

const GEO_MAX_BYTES = 1024 * 1024;
const validLat = v => Number.isFinite(v) && v >= -90 && v <= 90;
const validLon = v => Number.isFinite(v) && v >= -180 && v <= 180;

async function fetchGeoTxt(url, ms) {
  let r;
  try {
    r = await safeFetch(url, { headers: { 'User-Agent': 'crowdsec-ui' }, redirect: 'error', signal: AbortSignal.timeout(ms) });
  } catch (e) { throw new Error('GeoIP injoignable : ' + (e.cause?.code || e.message || 'réseau')); }
  if (!r.ok) { r.body?.cancel().catch(() => {}); throw new Error('GeoIP HTTP ' + r.status); }
  let t;
  try { t = await readLimited(r, GEO_MAX_BYTES); }
  catch (e) { throw new Error('Réponse GeoIP illisible'); }
  let j;
  try { j = JSON.parse(t); } catch { throw new Error('Réponse GeoIP illisible'); }
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('Réponse GeoIP illisible');
  return j;
}

async function geoIp(ip) {
  const j = await fetchGeoTxt('https://ipwho.is/' + (ip ? encodeURIComponent(ip) : ''), 6000);
  if (j.success === false) throw new Error(typeof j.message === 'string' && j.message ? j.message : 'Géolocalisation impossible');
  const lat = Number(j.latitude), lon = Number(j.longitude);
  if (j.latitude == null || j.longitude == null || !validLat(lat) || !validLon(lon)) throw new Error('Géolocalisation impossible');
  return { lat, lon, city: typeof j.city === 'string' ? j.city : '', country: typeof j.country === 'string' ? j.country : '', ip: typeof j.ip === 'string' ? j.ip : (ip || '') };
}

let srvLocCache = null, srvLocAt = 0, srvLocP = null;
function serverLocation(force) {
  const ttl = srvLocCache ? 6 * 3600e3 : 5 * 60e3;
  if (!force && srvLocAt && Date.now() - srvLocAt < ttl && srvLocCache) return Promise.resolve(srvLocCache);
  if (srvLocP) return srvLocP;
  const p = doServerLocation(force).finally(() => { if (srvLocP === p) srvLocP = null; });
  srvLocP = p;
  return p;
}

async function doServerLocation(force) {
  const ttl = srvLocCache ? 6 * 3600e3 : 5 * 60e3;
  if (!force && srvLocAt && Date.now() - srvLocAt < ttl && srvLocCache) return srvLocCache;
  if (C.MAP_SERVER_LAT != null && C.MAP_SERVER_LON != null) {
    const lat = Number(C.MAP_SERVER_LAT), lon = Number(C.MAP_SERVER_LON);
    if (validLat(lat) && validLon(lon)) {
      srvLocCache = { lat, lon, name: C.MAP_SERVER_NAME || 'Serveur' };
      srvLocAt = Date.now(); return srvLocCache;
    }
  }
  let ip = null;
  try {
    const h = new URL(C.LAPI_URL).hostname.replace(/^\[|\]$/g, '');   // URL.hostname garde les crochets autour d'une IPv6 littérale
    ip = net.isIP(h) ? h : (await dns.lookup(h)).address;
  } catch {}
  let g = null;
  try { if (ip && !isPrivateIp(ip)) g = await geoIp(ip); } catch {}
  if (!g) { try { g = await geoIp(null); } catch {} }
  if (!g || !validLat(g.lat) || !validLon(g.lon)) { srvLocAt = Date.now(); return srvLocCache; }  // lookup failed: keep the last known position
  srvLocCache = { lat: g.lat, lon: g.lon, name: C.MAP_SERVER_NAME || g.city || g.country || 'Serveur', ip: g.ip };
  srvLocAt = Date.now();
  return srvLocCache;
}

/** Pays / AS d'une IP publique via ipwho.is (cache 24 h, 2000 entrées max). */
const ipCache = new Map();
const IP_CACHE_MAX = 2000, IP_TTL = 864e5, IP_NEG_TTL = 3600e3;
async function lookupIp(ip) {
  const s = String(ip ?? '').trim();
  if (!net.isIP(s) || isPrivateIp(s)) return null;
  const k = canonIp(s) || s;
  const c = ipCache.get(k);
  if (c) {
    const ttl = c.v ? IP_TTL : IP_NEG_TTL;
    if (Date.now() - c.t < ttl) return c.v;
    ipCache.delete(k);
  }
  const j = await fetchGeoTxt('https://ipwho.is/' + encodeURIComponent(k), 5000);
  const v = j.success === false ? null : {
    cc: typeof j.country_code === 'string' ? j.country_code : '',
    as: j.connection?.org || j.connection?.isp || '',
    asn: j.connection?.asn || null,
  };
  if (ipCache.size >= IP_CACHE_MAX) {
    const now = Date.now();
    for (const [key, ent] of ipCache) if (now - ent.t >= (ent.v ? IP_TTL : IP_NEG_TTL)) ipCache.delete(key);
    while (ipCache.size >= IP_CACHE_MAX) ipCache.delete(ipCache.keys().next().value);
  }
  ipCache.set(k, { t: Date.now(), v });
  return v;
}

module.exports = { serverLocation, lookupIp };
