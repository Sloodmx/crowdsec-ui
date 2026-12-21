'use strict';
// Exécution locale d'un client (psql/mysql/mariadb) sans shell, en Docker, Kubernetes et par le broker :
// le mot de passe est lu dans DB_PASSWORD_FILE et passé dans l'environnement du processus enfant
// (PGPASSWORD ou MYSQL_PWD), jamais dans les arguments de commande ni dans les journaux.
const { spawn } = require('child_process');

const MAX_OUTPUT = 1024 * 1024;

/** Lance `cmd` (tableau d'arguments) ; renvoie toujours { stdout, stderr, exitCode }. */
function runLocal(cmd, { env = null, timeout = 60000 } = {}) {
  return new Promise(resolve => {
    let childEnv = process.env;
    if (env) {
      childEnv = { ...process.env };
      for (const [k, v] of Object.entries(env)) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) || typeof v !== 'string' || v.includes('\0')) {
          resolve({ stdout: '', stderr: 'Variable d\'environnement invalide', exitCode: 126 });
          return;
        }
        childEnv[k] = v;
      }
    }
    let child;
    try {
      child = spawn(cmd[0], cmd.slice(1), { stdio: ['ignore', 'pipe', 'pipe'], env: childEnv });
    } catch (e) {
      resolve({ stdout: '', stderr: e.message, exitCode: 126 });
      return;
    }
    let stdout = '', stderr = '', done = false, timer;
    const finish = r => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(r);
    };
    const append = (which, chunk) => {
      if (done) return;
      const s = chunk.toString('utf8');
      if (stdout.length + stderr.length + s.length > MAX_OUTPUT) {
        try { child.kill('SIGKILL'); } catch {}
        finish({ stdout, stderr, exitCode: 124 });
        return;
      }
      if (which === 'out') stdout += s; else stderr += s;
    };
    timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      finish({ stdout, stderr, exitCode: 124 });
    }, timeout);
    child.stdout.on('data', c => append('out', c));
    child.stderr.on('data', c => append('err', c));
    child.on('error', e => {
      const missing = e.code === 'ENOENT';
      finish({ stdout: '', stderr: missing ? '' : e.message, exitCode: missing ? 127 : 126 });
    });
    child.on('close', code => finish({ stdout, stderr, exitCode: typeof code === 'number' ? code : 126 }));
  });
}

module.exports = { runLocal };
