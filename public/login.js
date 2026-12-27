/* CrowdSec UI - sign-in page (no inline script: compatible with the strict CSP). */
'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const ls = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

  /* ---------- Theme (same preference as the app) ---------- */
  const th = ls.get('th', 'dark');
  document.documentElement.dataset.th = th === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : th;

  /* ---------- Language (English by default, like the app) ---------- */
  const STR = {
    en: {
      title: 'Sign in', sub: 'Enter your credentials to access the dashboard.', user: 'Username', pass: 'Password',
      remember: 'Remember me for 30 days', submit: 'Sign in', caps: 'Caps Lock is on.', show: 'Show password', hide: 'Hide password',
      required: 'Enter your username and password.', invalid: 'Incorrect username or password.', locked: 'Too many failed attempts. Try again in 10 minutes.',
      server: 'The server could not process the sign-in (HTTP {n}). Check the container logs.',
      network: 'Server unreachable. Check your connection.', busy: 'Signing in…', doc: 'Sign in · CrowdSec UI', secure: 'Secure session',
    },
    fr: {
      title: 'Connexion', sub: 'Entre tes identifiants pour accéder au tableau de bord.', user: 'Identifiant', pass: 'Mot de passe',
      remember: 'Se souvenir de moi pendant 30 jours', submit: 'Se connecter', caps: 'Verrouillage des majuscules activé.', show: 'Afficher le mot de passe', hide: 'Masquer le mot de passe',
      required: 'Saisis ton identifiant et ton mot de passe.', invalid: 'Identifiant ou mot de passe incorrect.', locked: 'Trop de tentatives. Réessaie dans 10 minutes.',
      server: 'Le serveur n\'a pas pu traiter la connexion (HTTP {n}). Vérifie les logs du conteneur.',
      network: 'Serveur injoignable. Vérifie ta connexion.', busy: 'Connexion…', doc: 'Connexion · CrowdSec UI', secure: 'Session sécurisée',
    },
  };
  let lang = ls.get('lang', 'en') === 'fr' ? 'fr' : 'en';
  const t = k => STR[lang][k];
  function applyLang() {
    document.documentElement.lang = lang;
    document.title = t('doc');
    document.querySelectorAll('[data-i]').forEach(el => { el.textContent = t(el.dataset.i); });
    const tg = $('#pwToggle'); tg.setAttribute('aria-label', t(tg.getAttribute('aria-pressed') === 'true' ? 'hide' : 'show'));
  }
  applyLang();

  /* ---------- Form ---------- */
  const err = $('#loginErr'), btn = $('#loginBtn');
  const showErr = m => { err.textContent = m; err.hidden = !m; };
  $('#remember').checked = ls.get('remember', '0') === '1';

  $('#pwToggle').onclick = () => {
    const p = $('#pass'), on = p.type === 'password';
    p.type = on ? 'text' : 'password';
    $('#pwToggle').setAttribute('aria-pressed', String(on));
    $('#pwToggle').setAttribute('aria-label', t(on ? 'hide' : 'show'));
    p.focus();
  };
  $('#pass').addEventListener('keyup', e => { $('#capsHint').hidden = !(e.getModifierState && e.getModifierState('CapsLock')); });

  /** Local redirect only: the URL is validated after normalization (no open redirect). */
  function safeNext(n, origin, hash) {
    let ok = '/';
    try {
      // « /..//evil », « /%2e%2e//evil », « /a/..//evil » normalize to pathname « //evil »: validate the normalized URL, not the raw string.
      const u = new URL(n, origin);
      const norm = u.pathname;
      if (u.origin === origin && norm.startsWith('/') && !norm.startsWith('//') && !/[\x00-\x20\\]/.test(norm) && !norm.startsWith('/login')) {
        ok = u.pathname + u.search + u.hash;
        if (new URL(ok, origin).origin !== origin) ok = '/';
      }
    } catch {}
    // Le fragment (#vue?filtre) d'un lien partagé est conservé par le navigateur lors de la redirection vers /login.
    return ok.includes('#') || !/^#[a-z][\w-]*(\?.*)?$/.test(hash || '') ? ok : ok + hash;
  }
  const next = safeNext(new URLSearchParams(location.search).get('next') || '/', location.origin, location.hash);

  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const user = $('#user').value.trim(), pass = $('#pass').value;
    if (!user || !pass) { showErr(t('required')); (user ? $('#pass') : $('#user')).focus(); return; }
    showErr('');
    btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    const label = btn.querySelector('span'); label.textContent = t('busy');
    ls.set('remember', $('#remember').checked ? '1' : '0');
    try {
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'crowdsec-ui' },
        body: JSON.stringify({ user, pass, remember: $('#remember').checked }),
        credentials: 'same-origin',
      });
      if (r.ok) { location.replace(next); return; }
      showErr(r.status === 429 ? t('locked') : r.status === 401 ? t('invalid') : t('server').replace('{n}', r.status));
      $('#pass').value = ''; $('#pass').focus();
    } catch {
      showErr(t('network'));
    } finally {
      btn.disabled = false; btn.removeAttribute('aria-busy'); label.textContent = t('submit');
    }
  });
})();
