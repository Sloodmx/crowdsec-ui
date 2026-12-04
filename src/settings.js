'use strict';
// Préférences serveur partagées entre utilisateurs (filtres d'alertes sauvegardés).
const store = require('./store');
const { bad, cleanText } = require('./util');

const FILE = 'settings.json';
let settings = store.load(FILE, { filters: [] });
if (!Array.isArray(settings.filters)) settings.filters = [];

const filters = () => settings.filters;

async function saveFilter(b) {
  const name = cleanText(b.name, 60), q = cleanText(b.q, 500);
  if (!name || !q) throw bad('Nom et filtre requis');
  settings.filters = settings.filters.filter(f => f.name !== name);
  settings.filters.push({ name, q });
  settings.filters = settings.filters.slice(-50);
  await store.save(FILE, settings);
  return settings.filters;
}

async function deleteFilter(name) {
  settings.filters = settings.filters.filter(f => f.name !== name);
  await store.save(FILE, settings);
  return settings.filters;
}

module.exports = { filters, saveFilter, deleteFilter };
