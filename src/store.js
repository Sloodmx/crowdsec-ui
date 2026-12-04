'use strict';
// Persistance JSON dans DATA_DIR : écriture atomique (tmp + fsync + rename) et file d'attente par fichier.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { DATA_DIR } = require('./config');

const queues = new Map();
const file = name => path.join(DATA_DIR, name);

function load(name, def) {
  try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch { return def; }
}

async function writeAtomic(f, data) {
  await fsp.mkdir(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  try {
    const fh = await fsp.open(tmp, 'w', 0o600);
    try { await fh.writeFile(data); await fh.sync(); } finally { await fh.close(); }
    await fsp.rename(tmp, f);
  } catch (e) {
    fsp.unlink(tmp).catch(() => {});
    throw e;
  }
}

/**
 * Sérialise l'objet immédiatement (instantané cohérent) puis l'écrit après
 * les écritures précédentes du même fichier. Ne rejette jamais.
 */
function save(name, value, pretty = false) {
  const f = file(name);
  let data;
  try { data = JSON.stringify(value, null, pretty ? 1 : 0); } catch (e) { console.error('store', name, e.message); return Promise.resolve(); }
  const prev = queues.get(f) || Promise.resolve();
  const p = prev.then(() => writeAtomic(f, data)).catch(e => console.error(`store ${name}:`, e.message));
  queues.set(f, p);
  p.then(() => { if (queues.get(f) === p) queues.delete(f); });
  return p;
}

const flush = () => Promise.all([...queues.values()]);

module.exports = { load, save, flush, file };
