'use strict';
// Persistance JSON dans DATA_DIR : écriture atomique (tmp + fsync + rename) et file d'attente par fichier.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { DATA_DIR } = require('./config');

const queues = new Map();
const file = name => path.join(DATA_DIR, name);

function load(name, def) {
  try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') console.error(`store ${name}: lecture impossible (${e.message})`); return def; }
}

async function fsyncDir(dir) {
  try { const fh = await fsp.open(dir, 'r'); try { await fh.sync(); } finally { await fh.close(); } } catch { /* systèmes sans fsync de dossier */ }
}

async function writeAtomic(f, data) {
  const dir = path.dirname(f);
  await fsp.mkdir(dir, { recursive: true });
  const tmp = `${f}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  try {
    const fh = await fsp.open(tmp, 'w', 0o600);
    try { await fh.writeFile(data); await fh.sync(); } finally { await fh.close(); }
    await fsp.rename(tmp, f);
    await fsyncDir(dir);
  } catch (e) {
    fsp.unlink(tmp).catch(() => {});
    throw e;
  }
}

/**
 * Sérialise l'objet immédiatement (instantané cohérent) puis l'écrit après
 * les écritures précédentes du même fichier. La promesse renvoyée rejette si l'écriture échoue.
 */
function save(name, value, pretty = false) {
  const f = file(name);
  let data;
  try { data = JSON.stringify(value, null, pretty ? 1 : 0); }
  catch (e) { const err = new Error(`store ${name}: ${e.message}`); console.error(err.message); return Promise.reject(err); }
  const prev = queues.get(f) || Promise.resolve();
  const tail = prev.then(() => writeAtomic(f, data));
  const handled = tail.catch(e => console.error(`store ${name}:`, e.message));
  queues.set(f, handled);
  handled.then(() => { if (queues.get(f) === handled) queues.delete(f); });
  return tail;
}
/** Variante pour les appelants « au fil de l'eau » : journalise sans promesse rejetée non gérée. */
save.safe = (name, value, pretty = false) => save(name, value, pretty).catch(() => {});

const flush = () => Promise.all([...queues.values()]);

module.exports = { load, save, flush, file };
