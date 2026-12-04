'use strict';
// Journal d'audit des actions (fichier JSON lines + stdout), secrets masqués.
const fs = require('fs');
const { AUDIT_FILE } = require('./config');
const { redact } = require('./util');

function audit(action, details = {}) {
  const line = redact(JSON.stringify({ t: new Date().toISOString(), a: action, ...details }));
  console.log('AUDIT ' + line);
  if (AUDIT_FILE) fs.appendFile(AUDIT_FILE, line + '\n', () => {});
}

module.exports = { audit };
