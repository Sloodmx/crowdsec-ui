'use strict';
// Cloudflare edge ranges: official list from the public API, with a bundled copy when it cannot be reached.
const { parseCidr, canonIp, isPrivateIp, safeFetch, readLimited, redact } = require('./util');

const URL_IPS = 'https://api.cloudflare.com/client/v4/ips';
// Copy of the official list (2026-12-30).
const BUNDLED = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18',
  '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
];

/** Canonical « address/prefix », or null. */
function canonCidr(v) {
  const p = parseCidr(v);
  return p && `${canonIp(p.a)}/${p.m ?? (p.t === 4 ? 32 : 128)}`;
}

/**
 * Checks the API answer before anything is allowlisted: both families present, public ranges only, and none broader
 * than what Cloudflare can plausibly announce (IPv4 /11, IPv6 /28). One bad entry rejects the whole answer.
 */
function parseRanges(body) {
  const j = JSON.parse(body), r = j && j.success === true && j.result;
  const v4 = r && r.ipv4_cidrs, v6 = r && r.ipv6_cidrs;
  if (!Array.isArray(v4) || !Array.isArray(v6) || !v4.length || !v6.length || v4.length + v6.length > 200) throw new Error('unexpected answer');
  const check = (list, family, min) => list.map(v => {
    const p = typeof v === 'string' ? parseCidr(v) : null;
    if (!p || p.t !== family || p.m === null || p.m < min || isPrivateIp(p.a)) throw new Error('unexpected range');
    return canonCidr(v);
  });
  return [...new Set([...check(v4, 4, 11), ...check(v6, 6, 28)])];
}

/** { ranges, source: 'cloudflare' | 'bundled' } */
async function getRanges() {
  try {
    const r = await safeFetch(URL_IPS, { headers: { Accept: 'application/json', 'User-Agent': 'crowdsec-ui' }, redirect: 'error', signal: AbortSignal.timeout(10000) });
    if (!r.ok) { r.body?.cancel().catch(() => {}); throw new Error('HTTP ' + r.status); }
    return { ranges: parseRanges(await readLimited(r, 65536)), source: 'cloudflare' };
  } catch (e) {
    console.error('cloudflare ranges: bundled list used:', redact(e.message).slice(0, 200));
    return { ranges: [...BUNDLED], source: 'bundled' };
  }
}

module.exports = { getRanges, parseRanges, canonCidr, BUNDLED };
