'use strict';
// Position du serveur pour la carte : forcée par variables d'environnement ou géolocalisée via ipwho.is.
const net = require('net');
const dns = require('dns').promises;
const C = require('./config');
const { isPrivateIp } = require('./util');

let srvLocCache = null, srvLocAt = 0;

async function geoIp(ip) {
  const r = await fetch('https://ipwho.is/' + (ip ? encodeURIComponent(ip) : ''), { headers: { 'User-Agent': 'crowdsec-ui' }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('GeoIP HTTP ' + r.status);
  const j = await r.json();
  if (j.success === false || j.latitude == null || j.longitude == null) throw new Error(j.message || 'Géolocalisation impossible');
  return { lat: +j.latitude, lon: +j.longitude, city: j.city || '', country: j.country || '', ip: j.ip || ip || '' };
}

async function serverLocation(force) {
  const ttl = srvLocCache ? 6 * 3600e3 : 5 * 60e3;
  if (!force && srvLocAt && Date.now() - srvLocAt < ttl) return srvLocCache;
  if (C.MAP_SERVER_LAT != null && C.MAP_SERVER_LON != null) {
    srvLocCache = { lat: C.MAP_SERVER_LAT, lon: C.MAP_SERVER_LON, name: C.MAP_SERVER_NAME || 'Serveur' };
    srvLocAt = Date.now(); return srvLocCache;
  }
  let ip = null;
  try { const h = new URL(C.LAPI_URL).hostname; ip = net.isIP(h) ? h : (await dns.lookup(h)).address; } catch {}
  let g = null;
  try { if (ip && !isPrivateIp(ip)) g = await geoIp(ip); } catch {}
  if (!g) { try { g = await geoIp(null); } catch {} }
  if (!g) { srvLocAt = Date.now(); return srvLocCache; }  // lookup failed: keep the last known position
  srvLocCache = { lat: g.lat, lon: g.lon, name: C.MAP_SERVER_NAME || g.city || g.country || 'Serveur', ip: g.ip };
  srvLocAt = Date.now();
  return srvLocCache;
}

/** Pays / AS d'une IP publique via ipwho.is (cache 24 h, 2000 entrées max). */
const ipCache = new Map();
async function lookupIp(ip) {
  if (!net.isIP(ip) || isPrivateIp(ip)) return null;
  const c = ipCache.get(ip);
  if (c && Date.now() - c.t < 864e5) return c.v;
  const r = await fetch('https://ipwho.is/' + encodeURIComponent(ip), { headers: { 'User-Agent': 'crowdsec-ui' }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('GeoIP HTTP ' + r.status);
  const j = await r.json();
  const v = j.success === false ? null : { cc: j.country_code || '', as: j.connection?.org || j.connection?.isp || '', asn: j.connection?.asn || null };
  if (ipCache.size >= 2000) ipCache.delete(ipCache.keys().next().value);
  ipCache.set(ip, { t: Date.now(), v });
  return v;
}

module.exports = { serverLocation, lookupIp };
