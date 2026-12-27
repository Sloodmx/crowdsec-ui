'use strict';
// Préférences serveur partagées entre utilisateurs : filtres sauvegardés, par vue (alertes, décisions, carte, stats).
const store = require('./store');
const { bad, cleanText } = require('./util');

const FILE = 'settings.json';
const VIEWS = ['alr', 'dec', 'map', 'hs'];
const MAX_PER_VIEW = 50;
const OPT_KEY = /^[\w.-]{1,40}$/;

/** Filtre normalisé ; les entrées héritées (sans vue) appartiennent aux alertes. */
const norm = f => ({
  name: String(f.name), view: VIEWS.includes(f.view) ? f.view : 'alr', q: typeof f.q === 'string' ? f.q : '',
  opts: (() => { try { return cleanOpts(f.opts); } catch { return {}; } })(), isDefault: f.isDefault === true,
});

let settings = store.load(FILE, { filters: [] });
if (!settings || typeof settings !== 'object' || Array.isArray(settings)) settings = { filters: [] };
if (!Array.isArray(settings.filters)) settings.filters = [];
settings.filters = settings.filters.filter(f => f && typeof f === 'object' && typeof f.name === 'string' && f.name).map(norm);

function viewOf(v, def = 'alr') {
  if (v === undefined || v === null || v === '') return def;
  if (!VIEWS.includes(v)) throw bad('Vue invalide (alr, dec, map, hs)');
  return v;
}
/** Options propres à la vue : objet plat, 20 clés max, valeurs texte/nombre/booléen (texte ≤ 200 caractères). */
function cleanOpts(o) {
  if (o === undefined || o === null) return {};
  if (typeof o !== 'object' || Array.isArray(o)) throw bad('Options de filtre invalides');
  const keys = Object.keys(o);
  if (keys.length > 20) throw bad('Options de filtre invalides');
  const r = {};
  for (const k of keys) {
    const v = o[k];
    if (!OPT_KEY.test(k) || k === '__proto__' || k === 'constructor' || k === 'prototype') throw bad('Options de filtre invalides');
    if (typeof v === 'string') { if (v.length > 200) throw bad('Options de filtre invalides'); r[k] = cleanText(v, 200); }
    else if (typeof v === 'number') { if (!Number.isFinite(v)) throw bad('Options de filtre invalides'); r[k] = v; }
    else if (typeof v === 'boolean') r[k] = v;
    else throw bad('Options de filtre invalides');
  }
  return r;
}

/** Sans vue : tous les filtres (comportement historique) ; avec vue : ceux de la vue. */
const filters = view => (view === undefined || view === null || view === '' ? settings.filters : settings.filters.filter(f => f.view === viewOf(view)));

async function saveFilter(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw bad('Filtre invalide');
  if (b.name !== undefined && typeof b.name !== 'string') throw bad('Nom du filtre invalide');
  if (b.q !== undefined && typeof b.q !== 'string') throw bad('Filtre invalide');
  const view = viewOf(b.view);
  const name = cleanText(b.name, 60), q = cleanText(b.q, 500), opts = cleanOpts(b.opts);
  if (!name || (!q && !Object.keys(opts).length)) throw bad('Nom et filtre requis');
  const isDefault = b.isDefault === true;
  let list = settings.filters.filter(f => !(f.view === view && f.name === name));
  if (isDefault) list = list.map(f => (f.view === view && f.isDefault ? { ...f, isDefault: false } : f));
  list.push({ name, view, q, opts, isDefault });
  // Plafond par vue : on retire les plus anciens filtres de la vue (comportement historique de slice(-50)).
  const same = list.filter(f => f.view === view);
  if (same.length > MAX_PER_VIEW) { const drop = new Set(same.slice(0, same.length - MAX_PER_VIEW)); list = list.filter(f => !drop.has(f)); }
  settings.filters = list;
  await store.save(FILE, settings);
  return filters(view);
}

async function deleteFilter(name, view) {
  if (typeof name !== 'string' || !cleanText(name, 60)) throw bad('Nom du filtre requis');
  name = cleanText(name, 60);
  view = viewOf(view);
  settings.filters = settings.filters.filter(f => !(f.view === view && f.name === name));
  await store.save(FILE, settings);
  return filters(view);
}

module.exports = { filters, saveFilter, deleteFilter, VIEWS };
