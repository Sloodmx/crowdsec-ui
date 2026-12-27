'use strict';
// Gestion du moteur CrowdSec via cscli (socket Docker) : machines, bouncers, hub, simulation, console.
// Les sorties de cscli varient selon les versions : tout est normalisé de façon défensive.
const crypto = require('crypto');
const C = require('./config');
const docker = require('./docker');
const { bad, withLock, redact } = require('./util');

const LOCK = 'cscli';
const TYPES = ['collections', 'parsers', 'scenarios', 'postoverflows', 'contexts', 'appsec-configs', 'appsec-rules'];
const CONSOLE_CORE = ['custom', 'manual', 'tainted', 'context'];
const CONSOLE_OPTIONS = [...CONSOLE_CORE, 'console_management'];   // console_management : déprécié, inclus seulement s'il est présent dans la réponse
const MNAME = /^[\w.@-]{1,128}$/;                           // machines et bouncers
const HNAME = /^[\w.-]+\/[\w.-]+$|^[\w.-]+$/;               // éléments du hub (auteur/nom ou nom)
const OUT_MAX = 4096;
const CONTENT_MAX = 65536;
const HUB_TTL = 60000;

/* ---------- Validations ---------- */
// Le premier caractère ne peut jamais être « - » : aucune valeur ne peut être lue comme une option de cscli.
const okName = v => typeof v === 'string' && MNAME.test(v) && v[0] !== '-';
const okItem = v => typeof v === 'string' && v.length <= 128 && HNAME.test(v) && v[0] !== '-' && !v.split('/').some(p => p === '.' || p === '..');
function needName(v) { if (!okName(v)) throw bad('Nom invalide (lettres, chiffres, . _ @ -, 128 max)'); return v; }
function needType(v) { if (!TYPES.includes(v)) throw bad('Type invalide'); return v; }
function needItem(v) { if (!okItem(v)) throw bad("Nom d'élément du hub invalide"); return v; }
function needOp(op, allowed) { if (!allowed.includes(op)) throw bad('Opération inconnue'); return op; }

/* ---------- Exécution et analyse des sorties ---------- */
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;
const clean = s => String(s ?? '').replace(ANSI, '').replace(/\r/g, '');
/** Extrait un message lisible d'une sortie d'erreur cscli (format logrus « msg="…" » ou « Error: … »). */
function cliError(r) {
  const txt = clean((r.stderr || '') + '\n' + (r.stdout || '')).trim();
  const msgs = [...txt.matchAll(/level=(?:fatal|error)\s+msg="((?:[^"\\]|\\.)*)"/g)].map(m => m[1].replace(/\\"/g, '"'));
  let m = msgs.length ? msgs[msgs.length - 1] : (txt.match(/^Error:\s*(.+)$/m) || [])[1] || txt.split('\n').filter(Boolean).pop() || '';
  m = m.trim().slice(0, 500) || 'cscli code ' + r.exitCode;
  const status = /already exist/i.test(m) ? 409 : /not found|can't find|cannot find|doesn't exist|does not exist|unable to find|no such/i.test(m) ? 404 : 502;
  return bad(redact(m).slice(0, 500), status);
}
const unknownFlag = e => /unknown (flag|shorthand)|unknown command|invalid argument "?json/i.test(e.message);

/** Lance cscli ; lève une erreur HTTP si le code de sortie ≠ 0. */
async function run(args, opts) {
  const r = await docker.cscliJson(args, opts);
  if (r.exitCode !== 0) throw cliError(r);
  return r;
}
/* cscli exits 0 for some operations it did not carry out, and only logs why. The first matching log line becomes the error. */
const REFUSED = /level=error\s+msg="|is auto-created and cannot be deleted|belongs to collections:|is a local item, please delete manually|is tainted, use '--force'/;
function needDone(r) {
  const l = clean((r.stderr || '') + '\n' + (r.stdout || '')).split('\n').find(x => REFUSED.test(x));
  if (!l) return r;
  const e = cliError({ stderr: logMsg(l), exitCode: r.exitCode });
  if (e.status === 502) e.status = 409;
  throw e;
}
/** Essaie plusieurs variantes d'arguments (flags absents des anciennes versions de cscli). */
async function runFirst(variants, opts) {
  let last;
  for (const a of variants) {
    try { return await run(a, opts); } catch (e) { last = e; if (e.status === 503 || !unknownFlag(e)) throw e; }
  }
  throw last;
}
/** Analyse du JSON en tolérant un éventuel bruit avant le premier « { » ou « [ ». */
function parseJson(s) {
  const t = clean(s).trim();
  if (!t) return null;
  try { return JSON.parse(t); } catch {}
  const i = t.search(/[[{]/);
  if (i > 0) { try { return JSON.parse(t.slice(i)); } catch {} }
  throw bad('Réponse cscli invalide (JSON attendu)', 502);
}
/** Ligne logrus « level=info msg="…" » → message ; autre ligne inchangée. */
const logMsg = l => { const m = l.match(/\bmsg="((?:[^"\\]|\\.)*)"/); return m ? m[1].replace(/\\"/g, '"') : l; };
const tail = s => { s = clean(s).trim(); return s.length > OUT_MAX ? '…' + s.slice(-OUT_MAX) : s; };
const output = r => tail([r.stdout, r.stderr].map(x => clean(x).trim()).filter(Boolean).join('\n').split('\n').map(l => logMsg(l)).join('\n'));

/* ---------- Normalisation ---------- */
const pick = (o, ...keys) => { for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k]; return undefined; };
const str = v => (v === undefined || v === null || v === '' ? null : String(v));
const bool = v => (typeof v === 'boolean' ? v : v === undefined || v === null ? undefined : /^(true|1|yes|enabled|on)$/i.test(String(v).trim()));
function date(v) {
  if (v === undefined || v === null || v === '') return null;
  const d = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : new Date(String(v));
  return isNaN(d) || d.getUTCFullYear() < 2000 ? null : d.toISOString();
}
/** online < 5 min, stale < 24 h, offline sinon ; pending si non validée.
 *  Sans heartbeat mais avec un push : client de l'API (script, tableau de bord, cette interface), pas un agent. */
function liveness(iso, validated = true, push = null) {
  if (validated === false) return 'pending';
  if (!iso) return push ? 'client' : 'offline';
  const age = Date.now() - Date.parse(iso);
  return age < 300000 ? 'online' : age < 86400000 ? 'stale' : 'offline';
}
/** Liste JSON de cscli : tableau, null (liste vide) ou objet contenant un tableau. */
function asList(j) {
  if (Array.isArray(j)) return j;
  if (j && typeof j === 'object') { const a = Object.values(j).find(Array.isArray); if (a) return a; }
  return [];
}
const osOf = o => str(pick(o, 'os')) || ([pick(o, 'osname', 'os_name', 'osName'), pick(o, 'osversion', 'os_version', 'osVersion')].filter(Boolean).join(' ') || null);

function normMachine(m) {
  // cscli omits isValidated when it is false (Go omitempty): a missing field means "pending".
  const validated = bool(pick(m, 'isValidated', 'is_validated', 'validated', 'IsValidated')) === true;
  const lastHeartbeat = date(pick(m, 'last_heartbeat', 'lastHeartbeat', 'LastHeartbeat'));
  const lastPush = date(pick(m, 'last_push', 'lastPush', 'LastPush'));
  const name = str(pick(m, 'machineId', 'machine_id', 'machineID', 'MachineId', 'name', 'id'));
  return {
    name,
    self: !!name && name === C.MACHINE_ID,
    ip: str(pick(m, 'ipAddress', 'ip_address', 'IpAddress', 'ip')),
    version: str(pick(m, 'version', 'Version')),
    os: osOf(m),
    lastHeartbeat,
    lastPush,
    validated,
    authType: str(pick(m, 'auth_type', 'authType', 'AuthType')) || 'password',
    status: liveness(lastHeartbeat, validated, lastPush),
  };
}
function normBouncer(b) {
  const revoked = bool(pick(b, 'revoked', 'Revoked'));
  const valid = revoked !== undefined ? !revoked : bool(pick(b, 'valid', 'isValid')) !== false;
  const lastPull = date(pick(b, 'last_pull', 'lastPull', 'LastPull'));
  return {
    name: str(pick(b, 'name', 'Name')),
    ip: str(pick(b, 'ip_address', 'ipAddress', 'IPAddress', 'ip')),
    version: str(pick(b, 'version', 'Version')),
    type: str(pick(b, 'type', 'Type')),
    lastPull,
    valid,
    authType: str(pick(b, 'auth_type', 'authType', 'AuthType')) || 'api-key',
    status: liveness(lastPull),
  };
}

/**
 * État d'un élément du hub à partir de la chaîne « status » (« enabled,update-available », « ⚠️ enabled,tainted »…)
 * et/ou des booléens (installed, up_to_date, tainted, local) selon la version de cscli.
 */
function hubState(i) {
  const o = { ...i, ...(i.state && typeof i.state === 'object' ? i.state : {}), ...(i.State && typeof i.State === 'object' ? i.State : {}) };
  const s = clean(String(pick(o, 'status', 'utf8_status') ?? '')).toLowerCase();
  const localVersion = str(pick(o, 'local_version', 'localVersion', 'LocalVersion'));
  const version = str(pick(o, 'version', 'Version'));
  let installed = bool(pick(o, 'installed', 'Installed'));
  if (installed === undefined) installed = /\benabled\b|\binstalled\b/.test(s) && !/\bdisabled\b/.test(s);
  let tainted = bool(pick(o, 'tainted', 'Tainted'));
  if (tainted === undefined || (!tainted && /tainted/.test(s))) tainted = /tainted/.test(s);
  let local = bool(pick(o, 'local', 'Local', 'is_local'));
  if (local === undefined || (!local && /\blocal\b/.test(s))) local = /\blocal\b/.test(s);
  const upFlag = bool(pick(o, 'up_to_date', 'upToDate', 'uptodate', 'UpToDate'));
  const update = installed && !tainted && !local && upFlag !== true && (/update-available|outdated|update available/.test(s) || upFlag === false ||
    (!!version && !!localVersion && version !== localVersion && !/\?/.test(localVersion)));
  const status = !installed ? 'disabled' : tainted ? 'tainted' : local ? 'local' : update ? 'update-available' : 'enabled';
  return { status, installed, upToDate: installed && !update && !tainted, tainted, local, localVersion, version };
}
function normHubItem(type, i) {
  const st = hubState(i);
  return {
    type, name: str(pick(i, 'name', 'Name')), status: st.status, installed: st.installed, upToDate: st.upToDate, tainted: st.tainted, local: st.local,
    localVersion: st.localVersion, version: st.version,
    description: str(pick(i, 'description', 'Description')), author: str(pick(i, 'author', 'Author')),
  };
}

/* ---------- Cache court des lectures (5 s, requêtes en vol partagées), vidé après chaque écriture ---------- */
const memo = new Map();
function cached(key, fn, ttl = 5000) {
  const c = memo.get(key);
  if (c && (c.p || Date.now() - c.at < ttl)) return c.p || Promise.resolve(c.v);
  const e = { at: 0, p: null };
  e.p = fn().then(v => { e.v = v; e.at = Date.now(); e.p = null; return v; }, err => { if (memo.get(key) === e) memo.delete(key); throw err; });
  memo.set(key, e);
  return e.p;
}
/** Écriture sérialisée ; le cache des lectures est vidé ensuite, qu'elle réussisse ou non. */
const locked = fn => withLock(LOCK, fn).finally(() => memo.clear());

/* ---------- Machines ---------- */
/** Version du moteur CrowdSec local (« cscli version »), référence pour signaler les agents à mettre à jour. */
function parseVersion(s) {
  const m = clean(s).match(/^\s*version:\s*(v?\d+\.\d+\.\d+[\w.+-]*)/im) || clean(s).match(/\b(v\d+\.\d+\.\d+[\w.+-]*)/);
  return m ? m[1] : null;
}
async function machinesNow() {
  const [r, v] = await Promise.all([run(['machines', 'list', '-o', 'json']), run(['version']).catch(() => null)]);
  return {
    machines: asList(parseJson(r.stdout)).filter(x => x && typeof x === 'object').map(normMachine).filter(m => m.name),
    engineVersion: v ? parseVersion((v.stdout || '') + '\n' + (v.stderr || '')) : null,
  };
}
/** Mot de passe aléatoire pour une nouvelle machine (64 caractères, alphabet sans ambiguïté pour YAML). */
const machinePassword = () => crypto.randomBytes(48).toString('base64').replace(/[+/=]/g, '').slice(0, 64);
function machineOp(b) {
  const op = needOp(b.op, ['validate', 'delete', 'add']), name = needName(b.name);
  if (op === 'delete' && name === C.MACHINE_ID) throw bad('Impossible de supprimer la machine utilisée par cette interface');
  if (op === 'add') {
    return locked(async () => {
      const password = machinePassword();
      // -f /dev/null : ne jamais écraser le fichier d'identifiants du conteneur CrowdSec ; pas de --force (pas d'écrasement d'une machine existante).
      await run(['machines', 'add', name, '--password', password, '-f', '/dev/null']);
      return { ok: 1, name, password };
    });
  }
  return locked(async () => ({ ok: 1, output: output(needDone(await run(['machines', op, name]))) }));
}

/* ---------- Bouncers ---------- */
async function bouncersNow() {
  const r = await run(['bouncers', 'list', '-o', 'json']);
  return { bouncers: asList(parseJson(r.stdout)).filter(x => x && typeof x === 'object').map(normBouncer).filter(b => b.name) };
}
/** Clé API dans la sortie de « bouncers add » : -o raw (clé seule), JSON, ou texte « API key for '…': <clé> ». */
function extractKey(r) {
  const s = clean(r.stdout).trim();
  if (/^[\w+/=.-]{16,256}$/.test(s)) return s;
  try { const j = JSON.parse(s); const k = typeof j === 'string' ? j : j && (j.key || j.api_key || j.apiKey); if (k) return String(k); } catch {}
  const m = s.match(/API key for[^\n]*:\s*\n?\s*([\w+/=.-]{16,256})\s*$/im) || s.match(/^\s*([\w+/=.-]{24,256})\s*$/m);
  return m ? m[1] : null;
}
function bouncerOp(b) {
  const op = needOp(b.op, ['add', 'delete']), name = needName(b.name);
  return locked(async () => {
    if (op === 'delete') return { ok: 1, output: output(needDone(await run(['bouncers', 'delete', name]))) };
    const r = await runFirst([['bouncers', 'add', name, '-o', 'raw'], ['bouncers', 'add', name]]);
    const key = extractKey(r);
    if (!key) throw bad('Clé API introuvable dans la sortie de cscli', 502);
    return { ok: 1, key };
  });
}

/* ---------- Hub ---------- */
let hubCache = null;            // { at, data }
let hubInflight = null;
async function loadHub() {
  const byType = {};
  try {
    const j = parseJson((await runFirst([['hub', 'list', '-a', '-o', 'json'], ['hub', 'list', '-o', 'json']])).stdout);
    if (!j || typeof j !== 'object' || Array.isArray(j)) throw bad('Réponse cscli invalide (JSON attendu)', 502);
    for (const t of TYPES) if (Array.isArray(j[t])) byType[t] = j[t];
  } catch (e) {
    if (e.status === 503) throw e;
    // Repli : liste type par type (anciennes versions) ; un type inconnu de cscli est ignoré.
    let any = false, err = e;
    for (const t of TYPES) {
      try {
        const j = parseJson((await runFirst([[t, 'list', '-a', '-o', 'json'], [t, 'list', '-o', 'json']])).stdout);
        byType[t] = Array.isArray(j) ? j : Array.isArray(j?.[t]) ? j[t] : asList(j);
        any = true;
      } catch (x) { if (x.status === 503) throw x; err = x; }
    }
    if (!any) throw err;
  }
  const items = [];
  for (const t of TYPES) for (const i of byType[t] || []) if (i && typeof i === 'object') { const n = normHubItem(t, i); if (n.name) items.push(n); }
  return { items, types: TYPES.filter(t => byType[t]) };
}
/* Génération du hub : incrémentée à chaque écriture, pour qu'une lecture lancée avant une installation
   ne remette pas en cache un état périmé. */
let hubGen = 0;
async function hub(refresh) {
  docker.needSocket();
  if (!refresh && hubCache && hubCache.gen === hubGen && Date.now() - hubCache.at < HUB_TTL) return { ...hubCache.data, cachedAt: new Date(hubCache.at).toISOString() };
  if (!hubInflight || hubInflight.gen !== hubGen) {
    const gen = hubGen;
    const p = loadHub().then(d => { const c = { at: Date.now(), gen, data: d }; if (gen === hubGen) hubCache = c; return c; })
      .finally(() => { if (hubInflight === p) hubInflight = null; });
    p.gen = gen;
    hubInflight = p;
  }
  const c = await hubInflight;
  return { ...c.data, cachedAt: new Date(c.at).toISOString() };
}
const SAFE_PATH = /^\/[\w./@+-]+\.ya?ml$/;
/* Seuls les dossiers du hub et des éléments installés sont lisibles (jamais les fichiers d'identifiants de /etc/crowdsec). */
const SAFE_DIRS = /^\/etc\/crowdsec\/(hub|collections|parsers|scenarios|postoverflows|contexts|appsec-configs|appsec-rules)\//;
/** Contenu YAML d'un élément : champ « content » de cscli, sinon lecture du fichier dans le conteneur. */
async function itemContent(j) {
  const c = j.content ?? j.Content;
  if (typeof c === 'string' && c) {
    if (/^[A-Za-z0-9+/=\s]+$/.test(c) && c.length > 16) {
      const d = Buffer.from(c, 'base64').toString('utf8');
      if (/[:\n]/.test(d) && !/�/.test(d)) return d.slice(0, CONTENT_MAX);
    }
    return c.slice(0, CONTENT_MAX);
  }
  const cands = [];
  const lp = str(pick(j, 'local_path', 'localPath', 'LocalPath'));
  if (lp) cands.push(lp);
  const rp = str(pick(j, 'path', 'Path', 'remote_path'));
  if (rp && !rp.startsWith('/')) cands.push('/etc/crowdsec/hub/' + rp);
  for (const p of cands) {
    if (!SAFE_PATH.test(p) || p.split('/').includes('..') || !SAFE_DIRS.test(p)) continue;
    try { const f = await docker.readFile(p, CONTENT_MAX); if (f) return f.content; } catch {}
  }
  return undefined;
}
const strList = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' || typeof x === 'number').map(String).slice(0, 500) : []);
async function hubItemNow(type, name) {
  let r;
  try { r = await runFirst([[type, 'inspect', name, '-o', 'json', '--no-metrics'], [type, 'inspect', name, '-o', 'json']]); } catch (e) {
    // Les versions récentes renvoient « can't find … » ; d'autres un message générique : 404 dans tous les cas d'élément absent.
    if (e.status === 404 || /can't find|not found/i.test(e.message)) throw bad('Élément du hub introuvable', 404);
    throw e;
  }
  const j = parseJson(r.stdout);
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw bad('Réponse cscli invalide (JSON attendu)', 502);
  const st = hubState(j);
  const deps = {};
  for (const t of TYPES) deps[t] = strList(j[t] ?? j[t.replace('-', '_')]);
  const labels = j.labels && typeof j.labels === 'object' && !Array.isArray(j.labels) ? j.labels : {};
  const out = {
    type, name: str(j.name) || name, status: st.status, installed: st.installed, upToDate: st.upToDate, tainted: st.tainted, local: st.local,
    version: st.version, localVersion: st.localVersion,
    description: str(pick(j, 'description', 'Description')), author: str(pick(j, 'author', 'Author')),
    labels, references: strList(j.references ?? j.References), dependencies: deps,
    belongsTo: strList(j.belongs_to_collections ?? j.belongsToCollections),
  };
  const content = await itemContent(j);
  if (content !== undefined) out.content = content;
  return out;
}
async function hubItem(type, name) {
  needType(type); needItem(name);
  return cached('hubItem:' + type + '/' + name, () => hubItemNow(type, name));
}
function hubOp(b) {
  const op = needOp(b.op, ['update', 'upgrade', 'install', 'remove']);
  let args;
  if (op === 'update') args = ['hub', 'update'];
  else if (op === 'upgrade') {
    if (b.name !== undefined && b.name !== null && b.name !== '') args = [needType(b.type), 'upgrade', needItem(b.name)];
    else if (b.type !== undefined && b.type !== null && b.type !== '') args = [needType(b.type), 'upgrade', '--all'];
    else args = ['hub', 'upgrade'];
  } else args = [needType(b.type), op, needItem(b.name)];
  return locked(async () => {
    try {
      const r = await run(args, { timeout: 300000 });
      needDone(r);
      return { ok: 1, output: output(r), needsReload: op !== 'update' };
    } finally { hubCache = null; hubGen++; }
  });
}

/* ---------- Rechargement ---------- */
/* The container entrypoint may upgrade or install hub items on start, so the hub and enrolment caches go too. */
const reload = () => locked(() => docker.reload()).finally(clearCaches);
/** Forget everything read from the CrowdSec container (restart, or another container chosen in Settings). */
function clearCaches() { memo.clear(); hubCache = null; hubGen++; enrolledCache = null; }

/* ---------- Simulation ---------- */
function parseSimText(txt) {
  let global = null, sect = null;
  const scenarios = [], exclusions = [];
  for (const raw of clean(txt).split('\n')) {
    const l = logMsg(raw).trim();
    let m;
    if ((m = l.match(/global simulation\s*:\s*(enabled|disabled|true|false|on|off)/i))) { global = /enabled|true|on/i.test(m[1]); sect = null; continue; }
    if (/^no scenario/i.test(l)) { sect = null; continue; }
    if (/scenarios? not in simulation mode/i.test(l)) { sect = exclusions; continue; }
    if (/scenarios? in simulation mode/i.test(l)) { sect = scenarios; continue; }
    if (sect && (m = l.match(/^[-*•]\s*(\S+)/)) && okItem(m[1])) sect.push(m[1]);
  }
  if (global === null) return null;
  return { global, scenarios, exclusions };
}
function simFromJson(j) {
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const g = bool(pick(j, 'global', 'simulation', 'global_simulation', 'enabled'));
  if (g === undefined) return null;
  let scenarios = strList(j.scenarios ?? j.simulated), exclusions = strList(j.exclusions ?? j.excluded);
  // Format brut de simulation.yaml : « exclusions » = scénarios simulés si global=false, exclus sinon.
  if (j.simulation !== undefined && j.scenarios === undefined && !g) { scenarios = exclusions; exclusions = []; }
  return { global: g, scenarios, exclusions };
}
async function simulationNow() {
  const r = await docker.cscliJson(['simulation', 'status', '-o', 'json']);
  let j = null;
  if (clean(r.stdout).trim()) { try { j = simFromJson(parseJson(r.stdout)); } catch { j = null; } }
  if (j) return j;
  let s = parseSimText(r.stdout + '\n' + r.stderr);
  if (!s) {
    // CrowdSec 1.6 peut renvoyer une sortie vide avec « -o json » : relancer sans l'option et lire le texte.
    let fallbackErr = null;
    try {
      const r2 = await docker.cscliJson(['simulation', 'status']);
      s = parseSimText((r2.stdout || '') + '\n' + (r2.stderr || ''));
      if (!s && r2.exitCode !== 0) fallbackErr = cliError(r2);
    } catch (e) { if (e.status === 503) throw e; fallbackErr = e; }
    if (!s && fallbackErr) throw fallbackErr;
  }
  if (s) return s;
  if (r.exitCode !== 0) throw cliError(r);
  throw bad('Sortie de cscli simulation status non reconnue', 502);
}
function simulationOp(b) {
  const op = needOp(b.op, ['enable', 'disable']);
  const args = b.global === true ? ['simulation', op, '--global'] : ['simulation', op, (() => { if (!okItem(b.scenario)) throw bad('Scénario invalide'); return b.scenario; })()];
  return locked(async () => ({ ok: 1, output: output(needDone(await run(args))), needsReload: true }));
}

/* ---------- Console ---------- */
let enrolledCache = null;       // { at, v }
async function enrolled() {
  if (enrolledCache && Date.now() - enrolledCache.at < 300000) return enrolledCache.v;
  let v = null;
  try {
    const r = await docker.cscliJson(['capi', 'status'], { timeout: 20000 });
    const t = clean(r.stdout + '\n' + r.stderr);
    if (/not enrolled|isn't enrolled|is not enrolled/i.test(t)) v = false;
    else if (/\benrolled\b/i.test(t)) v = true;
    // CrowdSec 1.6/1.7 prints nothing about the console when not enrolled; "Sharing signals" marks a version that would.
    else if (r.exitCode === 0 && /^Sharing signals is/mi.test(t)) v = false;
  } catch (e) { if (e.status === 503) throw e; }
  enrolledCache = v === null ? null : { at: Date.now(), v };
  return v;
}
const YES = /✅|✔|\btrue\b|\benabled\b|\bon\b|\byes\b/i, NO = /❌|✗|✘|🚫|\bfalse\b|\bdisabled\b|\boff\b|\bno\b/i;
function parseConsoleText(txt) {
  const o = {};
  for (const raw of clean(txt).split('\n')) {
    const cells = logMsg(raw).split(/[│|,]/).map(s => s.trim()).filter(Boolean);
    if (cells.length < 2 || !CONSOLE_OPTIONS.includes(cells[0])) continue;
    o[cells[0]] = YES.test(cells[1]) ? true : NO.test(cells[1]) ? false : null;
  }
  return o;
}
async function consoleStatusNow() {
  const r = await docker.cscliJson(['console', 'status', '-o', 'json']);
  let src = null, flat = null;
  try {
    const j = parseJson(r.stdout);
    if (j && typeof j === 'object' && !Array.isArray(j)) src = j;
    else if (Array.isArray(j)) {
      flat = {};
      for (const x of j) if (x && typeof x === 'object') flat[x.name ?? x.option] = x.enabled ?? x.activated ?? x.value;
    }
  } catch {}
  let fromText = false;
  if (!src && !flat) {
    flat = parseConsoleText(r.stdout + '\n' + r.stderr);
    fromText = true;
    if (!Object.keys(flat).length && r.exitCode !== 0) throw cliError(r);
  }
  // CrowdSec 1.8+ : { sharing_options: {...}, console: { registered, authenticated, enrolled, ... } }.
  // Ancien format plat : { custom, manual, tainted, context, enrolled, ... }.
  const raw = src || {};
  const nestedConsole = raw.console && typeof raw.console === 'object' && !Array.isArray(raw.console) ? raw.console : null;
  const optSrc = raw.sharing_options && typeof raw.sharing_options === 'object' && !Array.isArray(raw.sharing_options)
    ? raw.sharing_options : (flat || raw);
  const options = {};
  if (fromText) {
    for (const k of CONSOLE_CORE) { const v = Object.prototype.hasOwnProperty.call(optSrc, k) ? bool(optSrc[k]) : undefined; options[k] = v === undefined ? null : v; }
    if (Object.prototype.hasOwnProperty.call(optSrc, 'console_management')) { const v = bool(optSrc.console_management); options.console_management = v === undefined ? null : v; }
  } else {
    for (const k of CONSOLE_CORE) { const v = Object.prototype.hasOwnProperty.call(optSrc, k) ? bool(optSrc[k]) : undefined; options[k] = v === undefined ? null : v; }
    if (Object.prototype.hasOwnProperty.call(optSrc, 'console_management')) { const v = bool(optSrc.console_management); options.console_management = v === undefined ? null : v; }
  }
  let e;
  if (nestedConsole && Object.prototype.hasOwnProperty.call(nestedConsole, 'enrolled')) e = bool(nestedConsole.enrolled);
  if (e === undefined && Object.prototype.hasOwnProperty.call(raw, 'enrolled')) e = bool(raw.enrolled);
  return { enrolled: e !== undefined ? e : await enrolled(), options };
}
function consoleOp(b) {
  const op = needOp(b.op, ['enable', 'disable']);
  if (!CONSOLE_OPTIONS.includes(b.option)) throw bad('Option de console invalide');
  return locked(async () => ({ ok: 1, output: output(needDone(await run(['console', op, b.option]))), needsReload: true }));
}

const machines = () => cached('machines', machinesNow);
const bouncers = () => cached('bouncers', bouncersNow);

/*
 * Efficacité des bouncers : « cscli metrics show bouncers -o json » (CrowdSec ≥ 1.6, bouncers qui envoient
 * leurs métriques d'usage au LAPI). Structure : bouncer -> origine -> métrique -> unité -> valeur.
 * Exemples de métriques : dropped (byte, packet, request), processed, active_decisions.
 */
function normUsage(j) {
  const src = j && typeof j === 'object' ? (j.bouncers && typeof j.bouncers === 'object' ? j.bouncers : j) : {};
  const out = [];
  for (const [name, origins] of Object.entries(src)) {
    if (!origins || typeof origins !== 'object') continue;
    const b = { name: String(name).slice(0, 100), origins: [], totals: {} };
    for (const [origin, metrics] of Object.entries(origins)) {
      if (!metrics || typeof metrics !== 'object') continue;
      const o = { origin: origin || '', metrics: {} };
      for (const [m, units] of Object.entries(metrics)) {
        if (!units || typeof units !== 'object') continue;
        for (const [u, v] of Object.entries(units)) {
          const n = Number(v); if (!Number.isFinite(n)) continue;
          const key = `${m.replace(/_gauge$/, '')}:${u}`;
          o.metrics[key] = (o.metrics[key] || 0) + n;
          b.totals[key] = (b.totals[key] || 0) + n;
        }
      }
      b.origins.push(o);
    }
    b.origins.sort((x, y) => sumDropped(y.metrics) - sumDropped(x.metrics));
    out.push(b);
  }
  return out;
}
const sumDropped = m => Object.entries(m).filter(([k]) => k.startsWith('dropped:')).reduce((s, [, v]) => s + v, 0);
async function bouncerUsageNow() {
  const r = await docker.cscliJson(['metrics', 'show', 'bouncers', '-o', 'json'], { timeout: 30000 });
  const rawMsg = clean((r.stderr || '') + '\n' + (r.stdout || ''));
  if (/prometheus[\s\S]*(?:missing|disabled|not enabled)/i.test(rawMsg)) return { supported: false, usage: [], note: 'Prometheus désactivé dans CrowdSec' };
  if (r.exitCode !== 0) {
    const msg = rawMsg.trim();
    if (/unknown|invalid argument|accepts|no such/i.test(msg)) return { supported: false, usage: [], note: 'cscli trop ancien (CrowdSec ≥ 1.6 requis)' };
    throw cliError(r);
  }
  let j = null; try { j = parseJson(r.stdout); } catch {}
  return { supported: true, usage: normUsage(j) };
}
const bouncerUsage = () => cached('bouncerUsage', bouncerUsageNow, 60000);
const simulation = () => cached('simulation', simulationNow);
const consoleStatus = () => cached('console', consoleStatusNow);

module.exports = {
  clearCaches, machines, machineOp, bouncers, bouncerOp, bouncerUsage, hub, hubItem, hubOp, reload, simulation, simulationOp, consoleStatus, consoleOp,
  // exportés pour les tests
  _: { normUsage, normMachine, normBouncer, parseVersion, hubState, parseSimText, parseConsoleText, extractKey, cliError },
};
