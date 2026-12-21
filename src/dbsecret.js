'use strict';
// Mot de passe de la base CrowdSec (PostgreSQL / MySQL / MariaDB) : lu dans un fichier monté (secret), jamais
// depuis les réglages de l'interface, les arguments de commande, les journaux ou les réponses API.
const fs = require('fs');

const MAX_BYTES = 4096;

/** Lit le mot de passe depuis `file`. Ne renvoie jamais le contenu dans un message d'erreur. */
function readPassword(file) {
  if (!file) throw new Error('DB_PASSWORD_FILE non défini');
  let st;
  try { st = fs.statSync(file); } catch { throw new Error('DB_PASSWORD_FILE illisible'); }
  if (!st.isFile() || st.size > MAX_BYTES) throw new Error('DB_PASSWORD_FILE invalide');
  let pw;
  try { pw = fs.readFileSync(file, 'utf8'); } catch { throw new Error('DB_PASSWORD_FILE illisible'); }
  // Un secret Kubernetes n'a pas de saut de ligne final ; on tolère celui laissé par un `echo`.
  pw = pw.replace(/[\r\n]+$/, '');
  if (!pw || /[\x00-\x1f\x7f]/.test(pw)) throw new Error('DB_PASSWORD_FILE vide ou invalide');
  return pw;
}

module.exports = { readPassword };
