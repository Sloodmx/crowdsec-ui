'use strict';
// Sessions de connexion (formulaire) : jeton aléatoire dans un cookie HttpOnly, seul son hash est gardé en mémoire.
const crypto = require('crypto');

const COOKIE = 'csui_sid';
const IDLE_MS = 12 * 3600e3;            // déconnexion après 12 h d'inactivité
const SESSION_MS = 24 * 3600e3;         // durée max sans « se souvenir de moi »
const REMEMBER_MS = 30 * 864e5;         // durée max avec « se souvenir de moi »
const MAX_SESSIONS = 1000;

const sessions = new Map();             // sha256(token) -> { user, role, created, seen, exp, remember }
const hash = t => crypto.createHash('sha256').update(t).digest('hex');

function parseCookies(h) {
  const out = {};
  for (const part of String(h || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) { const v = part.slice(i + 1).trim(); try { out[part.slice(0, i).trim()] = decodeURIComponent(v); } catch { /* malformed cookie from another app: ignore it */ } }
  }
  return out;
}

function create(user, role, remember) {
  if (sessions.size >= MAX_SESSIONS) {
    // on évince la session la plus ancienne
    let oldest = null;
    for (const [k, v] of sessions) if (!oldest || v.seen < oldest[1].seen) oldest = [k, v];
    if (oldest) sessions.delete(oldest[0]);
  }
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  sessions.set(hash(token), { user, role, created: now, seen: now, exp: now + (remember ? REMEMBER_MS : SESSION_MS), remember: !!remember });
  return { token, maxAge: remember ? REMEMBER_MS / 1000 : null };
}

/** Renvoie la session valide associée au cookie de la requête (et prolonge son activité), sinon null. */
function get(req) {
  const t = parseCookies(req.headers.cookie)[COOKIE];
  if (!t || t.length > 100) return null;
  const k = hash(t), s = sessions.get(k), now = Date.now();
  if (!s) return null;
  if (now > s.exp || now - s.seen > (s.remember ? REMEMBER_MS : IDLE_MS)) { sessions.delete(k); return null; }
  s.seen = now;
  return s;
}

function destroy(req) {
  const t = parseCookies(req.headers.cookie)[COOKIE];
  if (t) sessions.delete(hash(t));
}

/** En-tête Set-Cookie : HttpOnly, SameSite=Strict, Secure quand la connexion est en HTTPS. */
function cookie(token, maxAge, secure) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}${maxAge != null ? '; Max-Age=' + Math.floor(maxAge) : ''}`;
}
const clearCookie = secure => `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}; Max-Age=0`;

setInterval(() => {
  const now = Date.now();
  for (const [k, s] of sessions) if (now > s.exp || now - s.seen > (s.remember ? REMEMBER_MS : IDLE_MS)) sessions.delete(k);
}, 10 * 60e3).unref();

module.exports = { create, get, destroy, cookie, clearCookie, count: () => sessions.size };
