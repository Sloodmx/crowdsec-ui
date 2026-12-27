/* CrowdSec UI - Security Engines, Hub, scénarios, simulation & console (module v3).
 * Module autonome : n'utilise que window.CSUI (app.js) et I18N (i18n.js).
 * Pages : « Security Engines » (eng), « Hub » (hub), « Scénarios » (scn), « Simulation & Console » (sim).
 * Aucun gestionnaire inline (CSP stricte) : délégation d'événements sur le document.
 */
'use strict';
(() => {
const C = window.CSUI;
if (!C || !window.I18N) return;

/* =====================================================================
   TRADUCTIONS (source FR -> EN)
   ===================================================================== */
Object.assign(I18N.EN, {
  // Navigation
  'Security Engines': 'Security Engines', 'Hub': 'Hub', 'Scénarios': 'Scenarios', 'Simulation & Console': 'Simulation & Console',
  // Rechargement
  'Des modifications attendent un redémarrage de CrowdSec pour être appliquées.': 'Some changes are waiting for a CrowdSec restart to take effect.',
  'Redémarrer CrowdSec': 'Restart CrowdSec', 'Redémarrer CrowdSec maintenant ?': 'Restart CrowdSec now?', 'Démarrer CrowdSec': 'Start CrowdSec', 'Redémarrage de CrowdSec…': 'Restarting CrowdSec…',
  'Le conteneur CrowdSec redémarre (environ 10 à 30 s) pour appliquer les changements. Les décisions et alertes sont conservées ; l\'interface perd le LAPI pendant ce temps.': 'The CrowdSec container restarts (about 10 to 30 s) to apply the changes. Decisions and alerts are kept; the UI loses the LAPI during that time.',
  'Action': 'Action', 'Redémarrage du conteneur': 'Container restart', 'CrowdSec redémarré': 'CrowdSec restarted', 'Redémarrer': 'Restart',
  // États génériques
  'Réessayer': 'Retry', 'Indisponible': 'Unavailable', 'inconnu': 'unknown', 'Inconnu': 'Unknown', 'Oui': 'Yes', 'Non': 'No',
  'L\'interface exécute cscli dans le conteneur CrowdSec via le socket Docker. Monte /var/run/docker.sock (lecture seule) dans le conteneur de l\'interface (voir docker-compose.yml).': 'The UI runs cscli inside the CrowdSec container through the Docker socket. Mount /var/run/docker.sock (read-only) into the UI container (see docker-compose.yml).',
  'Impossible de joindre cscli': 'Cannot reach cscli', 'Chargement impossible': 'Could not load',
  // Efficacité des bouncers (v3.5)
  'Efficacité des bouncers': 'Bouncer effectiveness', 'Requêtes bloquées': 'Blocked requests', 'Paquets bloqués': 'Blocked packets', 'Volume bloqué': 'Blocked volume', 'IPs bannies appliquées': 'Enforced banned IPs',
  'Bloqué': 'Blocked', 'Traité': 'Processed', 'Décisions actives': 'Active decisions', 'Par origine': 'By origin', 'Bouncer': 'Bouncer', 'Liste': 'List',
  'Communauté (CAPI)': 'Community (CAPI)', 'Détection locale': 'Local detection', 'Manuel (cscli)': 'Manual (cscli)', 'Autre': 'Other',
  'requêtes': 'requests', 'paquets': 'packets', 'octets': 'bytes', 'o': 'B', 'Ko': 'KB', 'Mo': 'MB', 'Go': 'GB', 'To': 'TB',
  'Métriques d\'usage indisponibles : CrowdSec 1.6 ou plus récent est requis sur le LAPI.': 'Usage metrics unavailable: CrowdSec 1.6 or newer is required on the LAPI.',
  'Aucune métrique d\'usage reçue pour l\'instant. Les bouncers à jour envoient leurs métriques au LAPI à intervalle régulier (CrowdSec 1.6+).': 'No usage metrics received yet. Up-to-date bouncers send their metrics to the LAPI at regular intervals (CrowdSec 1.6+).',
  'Ce que les bouncers ont réellement bloqué, d\'après les métriques qu\'ils envoient au LAPI (cumul depuis leur dernier démarrage).': 'What the bouncers actually blocked, from the metrics they send to the LAPI (cumulative since their last start).',
  // Security Engines
  'Machines en ligne': 'Machines online', 'Bouncers actifs': 'Active bouncers', 'Mises à jour disponibles': 'Updates available', 'Mode simulation': 'Simulation mode',
  'en attente de validation': 'pending validation', 'éléments installés': 'installed items', 'modifiés localement': 'modified locally', 'Activée (globale)': 'On (global)', 'Désactivée': 'Off',
  'scénario(s) en simulation': 'scenario(s) in simulation', 'exclusion(s)': 'exclusion(s)', 'Aucun scénario simulé': 'No simulated scenario',
  'Log processors (machines)': 'Log processors (machines)', 'Composants de remédiation (bouncers)': 'Remediation components (bouncers)',
  'Les log processors lisent les logs, appliquent parsers et scénarios, puis envoient les alertes au LAPI.': 'Log processors read logs, apply parsers and scenarios, then push alerts to the LAPI.',
  'Les bouncers interrogent le LAPI et appliquent les décisions (pare-feu, reverse proxy…).': 'Bouncers poll the LAPI and enforce decisions (firewall, reverse proxy…).',
  'en ligne': 'online', 'inactif': 'stale', 'hors ligne': 'offline', 'en attente': 'pending',
  'Dernier heartbeat': 'Last heartbeat', 'Dernier push': 'Last push', 'Dernier pull': 'Last pull', 'Version': 'Version', 'OS': 'OS', 'Authentification': 'Authentication', 'Statut': 'Status',
  'Approuver': 'Validate', 'Valider cette machine ?': 'Validate this machine?', 'Supprimer cette machine ?': 'Delete this machine?', 'Supprimer ce bouncer ?': 'Delete this bouncer?',
  'La machine ne pourra plus envoyer d\'alertes au LAPI tant qu\'elle n\'est pas réenregistrée.': 'The machine will no longer be able to push alerts to the LAPI until it registers again.',
  'Le bouncer ne pourra plus récupérer les décisions : sa clé API est révoquée.': 'The bouncer will no longer be able to fetch decisions: its API key is revoked.',
  'La machine pourra s\'authentifier et envoyer ses alertes au LAPI.': 'The machine will be able to authenticate and push its alerts to the LAPI.',
  'Machine validée': 'Machine validated', 'Machine supprimée': 'Machine deleted', 'Bouncer supprimé': 'Bouncer deleted', 'Bouncer ajouté': 'Bouncer added',
  'Ajouter un bouncer': 'Add bouncer', 'Nom du bouncer': 'Bouncer name', 'Nom invalide (lettres, chiffres, . _ @ -, 128 max)': 'Invalid name (letters, digits, . _ @ -, 128 max)',
  'Clé API du bouncer': 'Bouncer API key', 'Copier la clé': 'Copy key', 'J\'ai copié la clé': 'I have copied the key',
  'Cette clé ne sera plus jamais affichée. Copie-la maintenant et colle-la dans la configuration du bouncer (paramètre api_key).': 'This key will never be shown again. Copy it now and paste it into the bouncer configuration (api_key setting).',
  'Ajouter une machine': 'Add machine', 'Nom de la machine': 'Machine name', 'Machine ajoutée': 'Machine added', 'Identifiants de la machine': 'Machine credentials',
  'Ce mot de passe ne sera plus jamais affiché. Colle ce contenu dans local_api_credentials.yaml sur la machine (en remplaçant l\'adresse du LAPI), puis redémarre CrowdSec sur cette machine.': 'This password will never be shown again. Paste this into local_api_credentials.yaml on the machine (replacing the LAPI address), then restart CrowdSec on that machine.',
  'IP_DU_LAPI': 'LAPI_HOST', 'Copier': 'Copy', 'J\'ai copié les identifiants': 'I have copied the credentials',
  'client API': 'API client', 'client(s) API': 'API client(s)', 'cette interface': 'this UI', 'Machine utilisée par cette interface pour lire le LAPI': 'Machine used by this UI to read the LAPI',
  'Aucune machine': 'No machines', 'Aucun bouncer': 'No bouncers', 'version plus ancienne que les autres': 'older version than the others', 'à mettre à jour': 'outdated',
  'Machine': 'Machine', 'Bouncer': 'Bouncer', 'Type': 'Type', 'Actions': 'Actions',
  // Hub
  'Hub CrowdSec': 'CrowdSec Hub', 'Collections': 'Collections', 'Parsers': 'Parsers', 'Post-overflows': 'Post-overflows', 'Contextes': 'Contexts', 'Configs AppSec': 'AppSec configs', 'Règles AppSec': 'AppSec rules',
  'Mettre à jour l\'index': 'Update hub index', 'Tout mettre à niveau': 'Upgrade all', 'Rechercher un élément…': 'Search items…', 'Rechercher': 'Search',
  'Tous': 'All', 'Installés': 'Installed', 'Mises à jour': 'Updates', 'Modifiés': 'Tainted', 'Locaux': 'Local', 'Disponibles': 'Available', 'Filtre de statut': 'Status filter', 'Type d\'élément': 'Item type',
  'Installé': 'Installed', 'Mise à jour dispo.': 'Update available', 'Modifié (tainted)': 'Tainted', 'Local': 'Local', 'Non installé': 'Not installed',
  'Élément': 'Item', 'Installer': 'Install', 'Mettre à niveau': 'Upgrade', 'Désinstaller': 'Remove',
  'Installer cet élément ?': 'Install this item?', 'Mettre à niveau cet élément ?': 'Upgrade this item?', 'Désinstaller cet élément ?': 'Remove this item?',
  'Mettre à niveau tous les éléments installés ?': 'Upgrade all installed items?', 'Mettre à jour l\'index du hub ?': 'Update the hub index?',
  'Télécharge la dernière liste des éléments disponibles (cscli hub update). Aucun élément installé n\'est modifié.': 'Downloads the latest list of available items (cscli hub update). No installed item is changed.',
  'Tous les éléments installés qui ont une mise à jour seront mis à niveau (cscli hub upgrade).': 'Every installed item with an update will be upgraded (cscli hub upgrade).',
  'Désinstaller une collection retire aussi ses dépendances qui ne sont plus utilisées.': 'Removing a collection also removes its dependencies that are no longer used.',
  'Les éléments modifiés localement (tainted) ne sont pas mis à niveau.': 'Locally modified (tainted) items are not upgraded.',
  'Élément installé': 'Item installed', 'Élément mis à niveau': 'Item upgraded', 'Élément désinstallé': 'Item removed', 'Index du hub mis à jour': 'Hub index updated', 'Éléments mis à niveau': 'Items upgraded',
  'Cible': 'Target', 'tous les éléments installés': 'all installed items', 'Dernière opération': 'Last operation', 'Sortie de cscli': 'cscli output',
  'Aucun élément ne correspond.': 'No item matches.', 'éléments': 'items', 'installés': 'installed', 'élément(s)': 'item(s)',
  'Auteur': 'Author', 'Libellés': 'Labels', 'Références': 'References', 'Dépendances': 'Dependencies', 'Contenu YAML': 'YAML content', 'Aucune dépendance': 'No dependencies',
  'Comportement': 'Behaviour', 'Classification': 'Classification', 'Techniques MITRE ATT&CK': 'MITRE ATT&CK techniques', 'Confiance': 'Confidence', 'Usurpable (spoofable)': 'Spoofable',
  'Remédiation': 'Remediation', 'Service': 'Service', 'Libellé': 'Label', 'CVE': 'CVE', 'Version locale': 'Local version', 'Dernière version': 'Latest version',
  'Ouvrir la fiche': 'Open details', 'Fiche de l\'élément': 'Item details', 'contenu tronqué à 64 Ko': 'content truncated to 64 KB',
  // Scénarios
  'Scénarios installés': 'Installed scenarios', 'avec alertes sur la période': 'with alerts in the period', 'en simulation': 'in simulation',
  'Dernière alerte': 'Last alert', 'Activité': 'Activity', 'Uniquement avec alertes': 'Only with alerts', 'Statut': 'Status',
  'Activer la simulation pour ce scénario ?': 'Enable simulation for this scenario?', 'Désactiver la simulation pour ce scénario ?': 'Disable simulation for this scenario?',
  'En simulation, les alertes sont créées mais aucune décision n\'est appliquée par les bouncers.': 'In simulation, alerts are created but no decision is enforced by bouncers.',
  'Le scénario appliquera de nouveau des décisions (bans) réelles.': 'The scenario will enforce real decisions (bans) again.',
  'Simulation activée': 'Simulation enabled', 'Simulation désactivée': 'Simulation disabled', 'Activer': 'Enable', 'Désactiver': 'Disable',
  'simulé': 'simulated', 'actif': 'live', 'Simulation': 'Simulation', 'Simulation de': 'Simulation of',
  'Agent distant': 'Remote agent', 'Alertes reçues d\'un agent : scénario non installé sur ce moteur.': 'Alerts received from an agent: scenario not installed on this engine.',
  'Fiche du scénario': 'Scenario sheet', 'Alertes récentes': 'Recent alerts', 'Top pays sources': 'Top source countries', 'Top IPs sources': 'Top source IPs',
  'Voir toutes les alertes': 'View all alerts', 'IPs uniques': 'Unique IPs', 'Alertes sur la période': 'Alerts in period', 'Aucun scénario installé': 'No installed scenario',
  'alertes sur la période': 'alerts in the period', 'Ouvrir l\'alerte': 'Open alert',
  // Simulation & Console
  'Simulation globale': 'Global simulation', 'Simulation globale activée': 'Global simulation enabled', 'Simulation globale désactivée': 'Global simulation disabled',
  'Activer la simulation globale ?': 'Enable global simulation?', 'Désactiver la simulation globale ?': 'Disable global simulation?',
  'Tous les scénarios passent en simulation : plus aucun ban réel ne sera appliqué (sauf exclusions).': 'Every scenario switches to simulation: no real ban will be enforced anymore (except exclusions).',
  'Les scénarios appliqueront de nouveau des décisions réelles (sauf ceux listés en simulation).': 'Scenarios will enforce real decisions again (except those listed in simulation).',
  'Quand la simulation globale est active, tous les scénarios sont simulés sauf les exclusions. Sinon, seuls les scénarios listés sont simulés.': 'When global simulation is on, every scenario is simulated except the exclusions. Otherwise, only the listed scenarios are simulated.',
  'Scénarios en simulation': 'Scenarios in simulation', 'Exclusions (jamais simulés)': 'Exclusions (never simulated)', 'Aucun': 'None',
  'Retirer de la simulation ?': 'Remove from simulation?', 'Retirer des exclusions ?': 'Remove from exclusions?', 'Ajouter un scénario': 'Add a scenario', 'Ajouter à la simulation': 'Add to simulation', 'Exclure de la simulation': 'Exclude from simulation', 'Ajouter à la simulation ?': 'Add to simulation?', 'Exclure de la simulation ?': 'Exclude from simulation?',
  'nom du scénario (ex : crowdsecurity/ssh-bf)': 'scenario name (e.g. crowdsecurity/ssh-bf)', 'Nom de scénario invalide': 'Invalid scenario name',
  'Console CrowdSec': 'CrowdSec Console', 'Inscription': 'Enrolment', 'Inscrit à la Console': 'Enrolled in the Console', 'Non inscrit': 'Not enrolled', 'État inconnu': 'Unknown status', 'État de la Console indisponible.': 'Console status unavailable.',
  'Pour inscrire ce moteur : cscli console enroll <clé> (clé fournie sur app.crowdsec.net).': 'To enrol this engine: cscli console enroll <key> (key from app.crowdsec.net).',
  'Options de partage': 'Sharing options', 'Option': 'Option',
  'Partage les alertes des scénarios personnalisés (absents du hub).': 'Shares alerts from custom scenarios (not from the hub).',
  'Partage les décisions ajoutées manuellement (cscli, cette interface).': 'Shares decisions added manually (cscli, this UI).',
  'Partage les alertes des scénarios du hub modifiés localement (tainted).': 'Shares alerts from hub scenarios modified locally (tainted).',
  'Joint le contexte des alertes (URI ciblée, user-agent…) aux alertes partagées.': 'Attaches the alert context (target URI, user agent…) to shared alerts.',
  'Permet à la Console de gérer ce moteur (décisions et blocklists poussées depuis la Console).': 'Lets the Console manage this engine (decisions and blocklists pushed from the Console).',
  'Activer cette option de la Console ?': 'Enable this Console option?', 'Désactiver cette option de la Console ?': 'Disable this Console option?',
  'Option activée': 'Option enabled', 'Option désactivée': 'Option disabled', 'activée': 'on', 'désactivée': 'off',
  'Scénario': 'Scenario', 'Scénarios personnalisés': 'Custom scenarios', 'Décisions manuelles': 'Manual decisions', 'Scénarios modifiés': 'Tainted scenarios', 'Contexte des alertes': 'Alert context', 'Gestion par la Console': 'Console management',
  // Messages serveur attendus
  'Nom invalide': 'Invalid name', 'Élément du hub invalide': 'Invalid hub item', 'Option inconnue': 'Unknown option', 'cscli a échoué': 'cscli failed',
});

const { t, esc, fmt, fd, api } = C;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const NAME_RE = /^[\w.@-]{1,128}$/;
const HUBNAME_RE = /^[\w.-]+\/[\w.-]+$|^[\w.-]+$/;

/* =====================================================================
   OUTILS
   ===================================================================== */
const _svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC = {
  engine: _svg('<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6"/>'),
  hub: _svg('<path d="m7.5 4.3 9 5.2"/><path d="M21 8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7z"/><path d="M3.3 7 12 12l8.7-5"/><path d="M12 22V12"/>'),
  target: _svg('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>'),
  flask: _svg('<path d="M9 3h6"/><path d="M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21.5h11.6a2 2 0 0 0 1.7-3L14 9V3"/><path d="M7 15h10"/>'),
  bouncer: _svg('<path d="M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3 8 3z"/>'),
  cpu: _svg('<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>'),
  upd: _svg('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
  plus: _svg('<path d="M12 5v14M5 12h14"/>'),
  warn: _svg('<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3"/><path d="M12 9v4M12 17h.01"/>'),
  key: _svg('<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>'),
  ext: _svg('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'),
  cloud: _svg('<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9z"/>'),
  search: _svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),
};
/** Date ISO -> ms (null pour les dates absentes / zéro Go « 0001-01-01 »). */
const ms = v => { if (typeof v === 'number') return Number.isFinite(v) ? v : 0; if (!v || String(v).startsWith('0001')) return 0; const n = Date.parse(v); return Number.isFinite(n) ? n : 0; };
/** Temps relatif + date exacte en infobulle. */
const when = v => { const m = ms(v); return m ? `<time datetime="${esc(new Date(m).toISOString())}" title="${esc(fd(m))}">${esc(C.ago(m))}</time>` : `<span class="tx-muted">${t('jamais')}</span>`; };
const settle = p => p.then(v => ({ v }), e => ({ e }));
const vnum = v => String(v || '').replace(/^v/i, '').split(/[.+-]/).slice(0, 3).map(x => parseInt(x, 10) || 0);
const vcmp = (a, b) => { const x = vnum(a), y = vnum(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
const busy = (btn, on) => { if (!btn) return; btn.disabled = on; btn.classList.toggle('eg-busy', on); if (on) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy'); };
const announce = msg => { const el = $(`#${C.tab} [data-live]`) || $('[data-live]'); if (el) { el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 30); } };
const skLines = n => `<div class="eg-sk">${'<div class="sk-line"></div>'.repeat(n)}</div>`;

/** Carte d'erreur (avec aide spécifique au socket Docker manquant). */
function errCard(e, title, view) {
  const sock = e?.status === 503 || /docker/i.test(e?.message || '');
  return `<div class="c eg-error" role="alert"><div class="eg-error-ico">${IC.warn}</div><div class="eg-error-body">
    <b>${esc(title || t('Chargement impossible'))}</b><p>${esc(e?.message || t('Inconnu'))}</p>
    ${sock ? `<p class="help">${t('L\'interface exécute cscli dans le conteneur CrowdSec via le socket Docker. Monte /var/run/docker.sock (lecture seule) dans le conteneur de l\'interface (voir docker-compose.yml).')}</p>` : ''}
    ${view ? `<button class="xs" data-eg="retry" data-v="${esc(view)}">${IC.upd} ${t('Réessayer')}</button>` : ''}
    ${/arrêté|stopped|not running/i.test(e?.message || '') ? `<button class="xs on w" data-eg="reload">${t('Démarrer CrowdSec')}</button>` : ''}</div></div>`;
}

/* Cache partagé entre pages (dédoublonne les appels simultanés). */
const SH = {};
function shared(key, url, maxAge = 5000) {
  const s = (SH[key] ??= {});
  if (s.p) return s.p;
  if (s.at && Date.now() - s.at < maxAge) return Promise.resolve(s.v);
  const p = s.p = api('GET', url).then(v => { if (s.p === p) { s.v = v; s.at = Date.now(); } return v; }).finally(() => { if (s.p === p) s.p = null; });
  return p;
}
/* Also drops a read already in flight: started before the write, it would bring the old state back. */
const invalidate = (...ks) => ks.forEach(k => { if (SH[k]) { SH[k].at = 0; SH[k].p = null; } });
let hubForce = false;            // prochain chargement du hub : contourne le cache serveur (?refresh=1)
const hubUrl = () => { const u = '/api/hub' + (hubForce ? '?refresh=1' : ''); hubForce = false; return u; };
/** Recharge les vues du module déjà visitées (après une écriture). */
const VIEWS = ['eng', 'hub', 'scn', 'sim'];
function refreshViews(keys) {
  invalidate(...keys);
  const cur = C.tab;
  if (VIEWS.includes(cur)) {
    // C.ensure() ignores a refresh while the view is still loading: run it again once that load is done.
    const p = LD[cur]?.p;
    if (p) p.then(() => { LD[cur].at = 0; if (C.tab === cur) C.ensure(cur, true); }); else C.ensure(cur, true);
  }
  for (const v of VIEWS) if (v !== C.tab && LD[v]) LD[v].at = 0;
}

/* =====================================================================
   RECHARGEMENT DE CROWDSEC (drapeau persistant dans sessionStorage)
   ===================================================================== */
const RL_KEY = 'csui:reloadPending';
const reloadPending = () => { try { return sessionStorage.getItem(RL_KEY) === '1'; } catch { return false; } };
function setReload(on) { try { if (on) sessionStorage.setItem(RL_KEY, '1'); else sessionStorage.removeItem(RL_KEY); } catch {} paintReload(); }
function paintReload() {
  const html = reloadPending() ? `<div class="eg-banner w" role="status"><span class="eg-banner-ico">${IC.upd}</span><span>${t('Des modifications attendent un redémarrage de CrowdSec pour être appliquées.')}</span><button class="on xs w" data-eg="reload">${t('Redémarrer CrowdSec')}</button></div>` : '';
  $$('.eg-reload-slot').forEach(el => { if (el.innerHTML !== html) el.innerHTML = html; });
}
async function doReload(btn) {
  if (!await C.confirmDlg({ title: t('Redémarrer CrowdSec maintenant ?'), body: esc(t('Le conteneur CrowdSec redémarre (environ 10 à 30 s) pour appliquer les changements. Les décisions et alertes sont conservées ; l\'interface perd le LAPI pendant ce temps.')), target: [[t('Action'), t('Redémarrage du conteneur')]], ok: t('Redémarrer') })) return;
  busy(btn, true); announce(t('Redémarrage de CrowdSec…'));
  try {
    await api('POST', '/api/engine/reload');
    setReload(false); C.toast(t('CrowdSec redémarré')); announce(t('CrowdSec redémarré'));
    refreshViews(['hub', 'sim', 'console', 'eng']);
    setTimeout(() => C.load(), 3000);            // le LAPI met quelques secondes à répondre après le démarrage
  }
  catch (e) { C.fail(e); }
  finally { if (btn?.isConnected) busy(btn, false); }
}
/** Écriture générique : POST, drapeau needsReload, toast. Retourne la réponse ou null. */
async function write(url, body, { btn, ok } = {}) {
  busy(btn, true);
  try {
    const r = await api('POST', url, body);
    if (r && r.needsReload) setReload(true);
    if (ok) { C.toast(ok); announce(ok); }
    return r || {};
  } catch (e) { C.fail(e); announce(e.message); return null; }
  finally { if (btn?.isConnected) busy(btn, false); }
}

/* =====================================================================
   PASTILLES DE STATUT
   ===================================================================== */
const ST_LBL = { online: 'en ligne', stale: 'inactif', offline: 'hors ligne', pending: 'en attente', client: 'client API' };
const stPill = s => `<span class="eg-pill ${esc(ST_LBL[s] ? s : 'unknown')}"><i></i>${t(ST_LBL[s] || 'inconnu')}</span>`;
const HUB_ST = { enabled: ['ok', 'Installé'], 'update-available': ['upd', 'Mise à jour dispo.'], tainted: ['taint', 'Modifié (tainted)'], local: ['local', 'Local'], disabled: ['off', 'Non installé'] };
const hubPill = s => { const [c, l] = HUB_ST[s] || ['off', s || 'inconnu']; return `<span class="eg-pill ${c}"><i></i>${t(l)}</span>`; };

/* =====================================================================
   VUES
   ===================================================================== */
const LD = {};   // loaders du module (référencés aussi par app.js)
const slot = '<div class="eg-reload-slot"></div><div class="eg-sr" aria-live="polite" data-live></div>';
/* Description affichée sous le titre de chaque page (en-tête commun de l'application). */
const DESC = {
  eng: 'Vos log processors (machines) et composants de remédiation (bouncers) : état, versions et gestion.',
  hub: 'Collections, parsers, scénarios et règles AppSec : installer, mettre à jour ou retirer.',
  scn: 'Les scénarios de détection, leurs alertes et leur mode simulation.',
  sim: 'Mode simulation global ou par scénario, et données partagées avec la Console CrowdSec.',
};
Object.assign(I18N.EN, {
  [DESC.eng]: 'Your log processors (machines) and remediation components (bouncers): status, versions and management.',
  [DESC.hub]: 'Collections, parsers, scenarios and AppSec rules: install, upgrade or remove.',
  [DESC.scn]: 'Detection scenarios, their alerts and their simulation mode.',
  [DESC.sim]: 'Global or per-scenario simulation mode, and data shared with the CrowdSec Console.',
});
function view(id, title, icon, extra) {
  LD[id] = extra.loader;
  const sec = C.registerView({ id, title, icon, desc: DESC[id], html: slot + `<div class="eg-root" data-root="${id}"></div>`, ...extra });
  sec.classList.add('eg-view');
  return sec;
}
const root = id => $(`[data-root="${id}"]`);

/* ---------------------------------------------------------------------
   1. SECURITY ENGINES
   --------------------------------------------------------------------- */
view('eng', 'Security Engines', IC.engine, {
  group: 'monitor', after: 'mt',
  loader: {
    ttl: 15000,
    fetch: async () => {
      const [m, b, h, s, u] = await Promise.all([settle(api('GET', '/api/engine/machines')), settle(api('GET', '/api/engine/bouncers')), settle(shared('hub', hubUrl(), 30000)), settle(shared('sim', '/api/simulation')), settle(shared('busage', '/api/engine/bouncers/usage', 60000))]);
      return { m, b, h, s, u };
    },
    skeleton() {
      root('eng').innerHTML = `<div class="grid k">${'<div class="c kpi sk"><div class="sk-box"></div><div><div class="sk-line"></div><div class="sk-line lg"></div></div></div>'.repeat(4)}</div>`
        + `<div class="c">${skLines(4)}</div><div class="c">${skLines(3)}</div>`;
    },
    render() { renderEng(this); },
  },
  onShow: paintReload,
});

function renderEng(L) {
  const { m, b, h, s, u } = L.data, el = root('eng');
  if (m.e || b.e || h.e || s.e) L.at = 0;                     // retente au prochain affichage
  if (m.e && b.e && m.e.status === 503) { el.innerHTML = errCard(m.e, t('Impossible de joindre cscli'), 'eng'); return; }
  const M = m.v?.machines || [], B = b.v?.bouncers || [], MA = M.filter(x => x.status !== 'client');
  const on = a => a.filter(x => x.status === 'online').length;
  const items = h.v?.items || [];
  const upd = items.filter(i => i.status === 'update-available').length, taint = items.filter(i => i.status === 'tainted').length;
  const S = s.v;
  const simTxt = !S ? t('Indisponible') : S.global ? t('Activée (globale)') : S.scenarios?.length ? `${fmt(S.scenarios.length)}` : t('Désactivée');
  const simFoot = !S ? '' : S.global ? `${fmt(S.exclusions?.length || 0)} ${t('exclusion(s)')}` : S.scenarios?.length ? t('scénario(s) en simulation') : t('Aucun scénario simulé');
  const pending = M.filter(x => x.status === 'pending').length;
  const kpi = (label, val, foot, ic, cls, go) => `<div class="c kpi eg-kpi${go ? ' eg-link' : ''}"${go ? ` data-eg="go" data-v="${go}" role="button" tabindex="0"` : ''}>
    <div class="kpi-icon ${cls}">${ic}</div><div><div class="kpi-label">${t(label)}</div><div class="kpi-value${/^[\d\s,.\u202f\u00a0–<]/.test(String(val)) ? '' : ' eg-kv-txt'}">${val}</div>${foot ? `<div class="eg-kpi-foot">${foot}</div>` : ''}</div></div>`;
  el.innerHTML = `<div class="grid k eg-kpis">
      ${kpi('Machines en ligne', m.e ? '–' : `${fmt(on(MA))}<small>/${fmt(MA.length)}</small>`, pending ? `<span class="tx-warn">${fmt(pending)} ${t('en attente de validation')}</span>` : M.length > MA.length ? `${fmt(M.length - MA.length)} ${t('client(s) API')}` : '', IC.cpu, on(MA) === MA.length && MA.length ? 'green' : 'amber')}
      ${kpi('Bouncers actifs', b.e ? '–' : `${fmt(on(B))}<small>/${fmt(B.length)}</small>`, '', IC.bouncer, on(B) === B.length && B.length ? 'green' : 'amber')}
      ${kpi('Mises à jour disponibles', h.e ? '–' : fmt(upd), h.e ? '' : `${fmt(items.filter(i => i.installed).length)} ${t('éléments installés')}${taint ? ` · ${fmt(taint)} ${t('modifiés localement')}` : ''}`, IC.upd, upd ? 'amber' : 'green', h.e ? '' : 'hub:upd')}
      ${kpi('Mode simulation', simTxt, simFoot, IC.flask, S?.global || S?.scenarios?.length ? 'purple' : 'blue', 'sim')}
    </div>
    <div class="c" aria-labelledby="egMh"><div class="card-head"><h3 id="egMh">${IC.cpu} ${t('Log processors (machines)')} <span class="eg-count">${m.e ? '' : fmt(M.length)}</span></h3>
      <button class="on xs w ml-auto" data-eg="addm">${IC.plus} ${t('Ajouter une machine')}</button></div>
      <p class="eg-lead">${t('Les log processors lisent les logs, appliquent parsers et scénarios, puis envoient les alertes au LAPI.')}</p>
      ${m.e ? errCard(m.e, null, 'eng') : nodes(M, 'machine', m.v?.engineVersion)}</div>
    <div class="c" aria-labelledby="egBh"><div class="card-head"><h3 id="egBh">${IC.bouncer} ${t('Composants de remédiation (bouncers)')} <span class="eg-count">${b.e ? '' : fmt(B.length)}</span></h3>
      <button class="on xs w ml-auto" data-eg="addb">${IC.plus} ${t('Ajouter un bouncer')}</button></div>
      <p class="eg-lead">${t('Les bouncers interrogent le LAPI et appliquent les décisions (pare-feu, reverse proxy…).')}</p>
      ${b.e ? errCard(b.e, null, 'eng') : nodes(B, 'bouncer')}</div>
    ${usageCard(u, B)}`;
  paintReload();
}
/* Efficacité des bouncers : métriques d'usage envoyées au LAPI (cscli metrics show bouncers). */
const ORIG = { CAPI: 'Communauté (CAPI)', capi: 'Communauté (CAPI)', crowdsec: 'Détection locale', cscli: 'Manuel (cscli)', '': 'Autre' };
const origName = o => (ORIG[o] != null ? t(ORIG[o]) : /^lists:/.test(o) ? t('Liste') + ' ' + o.slice(6) : o);
const bytes = n => { const u = ['o', 'Ko', 'Mo', 'Go', 'To']; let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return (i ? n.toFixed(n >= 100 ? 0 : 1) : fmt(n)) + ' ' + t(u[i]); };
/** Unit of a usage metric key ("dropped:request"). */
const UNITS = { request: 'requêtes', packet: 'paquets', byte: 'octets', ip: 'IPs' };
const unit = k => { const u = k.split(':')[1]; return UNITS[u] ? t(UNITS[u]) : esc(u); };
const mval = (m, k) => Object.entries(m || {}).filter(([x]) => x === k).reduce((s, [, v]) => s + v, 0);
function usageCard(u, B) {
  const head = `<div class="card-head"><h3>${IC.bouncer} ${t('Efficacité des bouncers')}</h3></div>`;
  if (!u || u.e) return `<div class="c">${head}${u?.e ? errCard(u.e, null, 'eng') : ''}</div>`;
  const U = u.v || {};
  if (U.supported === false) return `<div class="c">${head}<p class="eg-lead">${t('Métriques d\'usage indisponibles : CrowdSec 1.6 ou plus récent est requis sur le LAPI.')}</p></div>`;
  const L = U.usage || [];
  if (!L.length) return `<div class="c">${head}<p class="eg-lead">${t('Aucune métrique d\'usage reçue pour l\'instant. Les bouncers à jour envoient leurs métriques au LAPI à intervalle régulier (CrowdSec 1.6+).')}</p></div>`;
  const tot = k => L.reduce((s, b) => s + mval(b.totals, k), 0);
  const kp = [['Requêtes bloquées', fmt(tot('dropped:request'))], ['Paquets bloqués', fmt(tot('dropped:packet'))], ['Volume bloqué', bytes(tot('dropped:byte'))], ['IPs bannies appliquées', fmt(Math.max(0, ...L.map(b => mval(b.totals, 'active_decisions:ip'))))]];   // même liste pour chaque bouncer : le max, pas la somme
  const byName = new Map(B.map(x => [x.name, x]));
  const rows = L.map(b => {
    const x = byName.get(b.name) || {}, drop = Object.entries(b.totals).filter(([k]) => k.startsWith('dropped:'));
    const orig = b.origins.filter(o => Object.keys(o.metrics).some(k => k.startsWith('dropped:'))).slice(0, 5).map(o => `<span class="chip-s" title="${esc(o.origin)}">${esc(origName(o.origin))} · ${Object.entries(o.metrics).filter(([k]) => k.startsWith('dropped:')).map(([k, v]) => k.endsWith(':byte') ? bytes(v) : fmt(v) + ' ' + unit(k)).join(' / ')}</span>`).join('');
    const Lb = h => esc(t(h));
    return `<tr><td class="eg-item"><b>${esc(b.name)}</b><div class="tx-muted">${esc(x.type || '')}</div></td><td class="eg-st">${x.status ? stPill(x.status) : '-'}</td><td data-l="${Lb('Dernier pull')}">${when(x.lastPull)}</td>
      <td class="n" data-l="${Lb('Bloqué')}">${drop.length ? drop.map(([k, v]) => `<div>${k.endsWith(':byte') ? bytes(v) : fmt(v)} <small class="tx-muted">${unit(k)}</small></div>`).join('') : '-'}</td>
      <td class="n" data-l="${Lb('Traité')}">${fmt(mval(b.totals, 'processed:request') || mval(b.totals, 'processed:packet') || 0) || '-'}</td><td class="n" data-l="${Lb('Décisions actives')}">${fmt(mval(b.totals, 'active_decisions:ip')) || '-'}</td><td class="eg-orig">${orig || '<span class="tx-muted">-</span>'}</td></tr>`;
  }).join('');
  return `<div class="c">${head}<p class="eg-lead">${t('Ce que les bouncers ont réellement bloqué, d\'après les métriques qu\'ils envoient au LAPI (cumul depuis leur dernier démarrage).')}</p>
    <div class="grid k eg-usek">${kp.map(([l, v]) => `<div class="c stat"><div class="kpi-label">${t(l)}</div><div class="kpi-value">${v}</div></div>`).join('')}</div>
    <div class="tw eg-tw"><table class="eg-stack"><thead><tr><th>${t('Bouncer')}</th><th>${t('Statut')}</th><th>${t('Dernier pull')}</th><th class="n">${t('Bloqué')}</th><th class="n">${t('Traité')}</th><th class="n">${t('Décisions actives')}</th><th>${t('Par origine')}</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}
/** Version de type CrowdSec (« v1.6.4 », « v1.8.2-3d369d64 ») : les clients API (curl, scripts…) ont d'autres formats. */
const CS_VER = /^v\d+\.\d+\.\d+/i;
/** Version la plus récente par famille (machines : agents CrowdSec + moteur local ; bouncers : par type). */
function newest(arr, key, ok = () => true, seed = {}) { const mx = { ...seed }; for (const x of arr) { const k = key(x); if (x.version && ok(x) && (!mx[k] || vcmp(x.version, mx[k]) > 0)) mx[k] = x.version; } return mx; }
function nodes(arr, kind, engineVersion) {
  if (!arr.length) return `<div class="empty">${t(kind === 'machine' ? 'Aucune machine' : 'Aucun bouncer')}</div>`;
  const isM = kind === 'machine', okV = isM ? x => CS_VER.test(x.version || '') && x.status !== 'client' : () => true;
  const fam = isM ? () => 'm' : x => x.type || '?';
  const mx = newest(arr, fam, okV, isM && CS_VER.test(engineVersion || '') ? { m: engineVersion } : {});
  const ver = x => { const old = x.version && okV(x) && mx[fam(x)] && vcmp(x.version, mx[fam(x)]) < 0; return `<span class="mono">${esc(x.version || '-')}</span>${old ? ` <span class="eg-pill upd sm" title="${t('version plus ancienne que les autres')} (${esc(mx[fam(x)])})">${t('à mettre à jour')}</span>` : ''}`; };
  const rank = { pending: 0, offline: 1, stale: 2, online: 3, client: 4 };
  arr = [...arr].sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || String(a.name).localeCompare(b.name));
  const acts = x => `<span class="row-actions">${kind === 'machine' && x.status === 'pending' ? `<button class="xs on w" data-eg="mval" data-n="${esc(x.name)}" data-ip="${esc(x.ip || '')}" aria-label="${t('Approuver')} ${esc(x.name)}">${t('Approuver')}</button>` : ''}${x.self ? '' : `<button class="xs red w" data-eg="${kind === 'machine' ? 'mdel' : 'bdel'}" data-n="${esc(x.name)}" data-ip="${esc(x.ip || '')}" aria-label="${t('Supprimer')} ${esc(x.name)}">${t('Supprimer')}</button>`}</span>`;
  const last1 = kind === 'machine' ? 'lastHeartbeat' : 'lastPull';
  const selfTag = x => x.self ? ` <span class="eg-pill local sm" title="${t('Machine utilisée par cette interface pour lire le LAPI')}">${t('cette interface')}</span>` : '';
  if (arr.length <= 4) {
    return `<div class="eg-nodes">${arr.map(x => `<article class="eg-node ${esc(x.status || '')}" aria-label="${esc(x.name)}">
      <div class="eg-node-head"><span class="eg-node-ico">${kind === 'machine' ? IC.cpu : IC.bouncer}</span>
        <div class="eg-node-id"><b title="${esc(x.name)}">${esc(x.name)}${selfTag(x)}</b><span class="mono tx-muted">${esc(x.ip || '-')}</span></div>${stPill(x.status)}</div>
      <dl class="eg-dl">
        <div><dt>${t('Version')}</dt><dd>${ver(x)}</dd></div>
        ${kind === 'machine' ? `<div><dt>${t('OS')}</dt><dd>${esc(x.os || '-')}</dd></div>` : `<div><dt>${t('Type')}</dt><dd>${esc(x.type || '-')}</dd></div>`}
        <div><dt>${t(kind === 'machine' ? 'Dernier heartbeat' : 'Dernier pull')}</dt><dd>${when(x[last1])}</dd></div>
        ${kind === 'machine' ? `<div><dt>${t('Dernier push')}</dt><dd>${when(x.lastPush)}</dd></div>` : `<div><dt>${t('Authentification')}</dt><dd>${esc(x.authType || '-')}</dd></div>`}
      </dl><div class="eg-node-foot">${acts(x)}</div></article>`).join('')}</div>`;
  }
  const hd = kind === 'machine'
    ? ['Machine', 'Version', 'OS', 'Statut', 'Dernier heartbeat', 'Dernier push', '']
    : ['Bouncer', 'Version', 'Type', 'Statut', 'Dernier pull', 'Authentification', ''];
  const L = h => esc(t(h));
  return `<div class="tw eg-tw"><table class="eg-stack eg-nodet"><thead><tr>${hd.map(h => `<th>${h ? t(h) : `<span class="eg-sr">${t('Actions')}</span>`}</th>`).join('')}</tr></thead><tbody>${arr.map(x => `<tr>
    <td class="eg-item"><b class="eg-trunc" title="${esc(x.name)}">${esc(x.name)}</b>${selfTag(x)}<div class="ip tx-muted">${esc(x.ip || '-')}</div></td><td data-l="${L('Version')}">${ver(x)}</td>
    <td class="eg-wraptd" data-l="${L(kind === 'machine' ? 'OS' : 'Type')}">${esc((kind === 'machine' ? x.os : x.type) || '-')}</td><td class="eg-st">${stPill(x.status)}</td><td data-l="${L(kind === 'machine' ? 'Dernier heartbeat' : 'Dernier pull')}">${when(x[last1])}</td>
    <td data-l="${L(kind === 'machine' ? 'Dernier push' : 'Authentification')}">${kind === 'machine' ? when(x.lastPush) : esc(x.authType || '-')}</td><td class="n eg-acts">${acts(x)}</td></tr>`).join('')}</tbody></table></div>`;
}
async function machineOp(op, name, ip, btn) {
  const del = op === 'delete';
  if (!await C.confirmDlg({
    title: t(del ? 'Supprimer cette machine ?' : 'Valider cette machine ?'),
    body: esc(t(del ? 'La machine ne pourra plus envoyer d\'alertes au LAPI tant qu\'elle n\'est pas réenregistrée.' : 'La machine pourra s\'authentifier et envoyer ses alertes au LAPI.')),
    target: [[t('Machine'), name], ['IP', ip]], ok: t(del ? 'Supprimer' : 'Approuver'), danger: del,
  })) return;
  if (await write('/api/engine/machines', { op, name }, { btn, ok: `${t(del ? 'Machine supprimée' : 'Machine validée')} : ${name}` })) refreshViews([]);
}
async function bouncerDel(name, ip, btn) {
  if (!await C.confirmDlg({ title: t('Supprimer ce bouncer ?'), body: esc(t('Le bouncer ne pourra plus récupérer les décisions : sa clé API est révoquée.')), target: [[t('Bouncer'), name], ['IP', ip]], ok: t('Supprimer'), danger: true })) return;
  if (await write('/api/engine/bouncers', { op: 'delete', name }, { btn, ok: `${t('Bouncer supprimé')} : ${name}` })) refreshViews([]);
}
async function machineAdd() {
  const name = await C.promptDlg({ title: t('Ajouter une machine'), label: t('Nom de la machine'), value: '', maxLength: 128 });
  if (name == null) return;
  if (!NAME_RE.test(name)) { C.toast(t('Nom invalide (lettres, chiffres, . _ @ -, 128 max)'), 'err'); return; }
  const r = await write('/api/engine/machines', { op: 'add', name });
  if (!r) return;
  refreshViews([]);
  if (!r.password) { C.toast(`${t('Machine ajoutée')} : ${name}`); return; }
  // Identifiants affichés une seule fois : ils ne sont conservés nulle part côté navigateur.
  const yaml = `url: http://${t('IP_DU_LAPI')}:8080\nlogin: ${name}\npassword: ${r.password}\n`;
  C.openModal(`<h3 id="mdTitle">${IC.key} ${t('Identifiants de la machine')}</h3>
    <dl class="md-target"><div><dt>${t('Machine')}</dt><dd>${esc(name)}</dd></div></dl>
    <div class="eg-keywarn" role="alert">${IC.warn}<span>${t('Ce mot de passe ne sera plus jamais affiché. Colle ce contenu dans local_api_credentials.yaml sur la machine (en remplaçant l\'adresse du LAPI), puis redémarre CrowdSec sur cette machine.')}</span></div>
    <pre class="eg-pre eg-cred" id="egKeyBox"><code tabindex="0">${esc(yaml)}</code></pre>
    <div class="md-actions"><button class="on" data-eg="copysecret" aria-label="${t('Copier')}">${C.ICO.copy} ${t('Copier')}</button><button data-md="yes">${t('J\'ai copié les identifiants')}</button></div>`, { size: 'sm', onClose: () => $('#egKeyBox')?.remove() });
  announce(`${t('Machine ajoutée')} : ${name}`);
}
/** Copies the secret shown in the dialog. C.copyText() repeats the copied text in its toast, which must not happen here. */
async function copySecret() {
  const code = $('#egKeyBox code'); if (!code) return;
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(code.textContent);
    else {
      // Plain HTTP: no clipboard API. Select the text of the box itself.
      const sel = getSelection(), rg = document.createRange();
      rg.selectNodeContents(code); sel.removeAllRanges(); sel.addRange(rg);
      const ok = document.execCommand('copy'); sel.removeAllRanges();
      if (!ok) throw new Error();
    }
    C.toast(t('Copié')); announce(t('Copié'));
  } catch { C.toast(t('Copie impossible'), 'err'); }
}
async function bouncerAdd() {
  const name = await C.promptDlg({ title: t('Ajouter un bouncer'), label: t('Nom du bouncer'), value: '', maxLength: 128 });
  if (name == null) return;
  if (!NAME_RE.test(name)) { C.toast(t('Nom invalide (lettres, chiffres, . _ @ -, 128 max)'), 'err'); return; }
  const r = await write('/api/engine/bouncers', { op: 'add', name });
  if (!r) return;
  refreshViews([]);
  if (!r.key) { C.toast(`${t('Bouncer ajouté')} : ${name}`); return; }
  // Clé affichée une seule fois : elle n'est conservée nulle part côté navigateur.
  C.openModal(`<h3 id="mdTitle">${IC.key} ${t('Clé API du bouncer')}</h3>
    <dl class="md-target"><div><dt>${t('Bouncer')}</dt><dd>${esc(name)}</dd></div></dl>
    <div class="eg-keywarn" role="alert">${IC.warn}<span>${t('Cette clé ne sera plus jamais affichée. Copie-la maintenant et colle-la dans la configuration du bouncer (paramètre api_key).')}</span></div>
    <div class="eg-key" id="egKeyBox"><code tabindex="0">${esc(r.key)}</code><button class="on" data-eg="copysecret" aria-label="${t('Copier la clé')}">${C.ICO.copy} ${t('Copier la clé')}</button></div>
    <div class="md-actions"><button data-md="yes">${t('J\'ai copié la clé')}</button></div>`, { size: 'sm', onClose: () => $('#egKeyBox')?.remove() });
  announce(`${t('Bouncer ajouté')} : ${name}`);
}

/* ---------------------------------------------------------------------
   2. HUB
   --------------------------------------------------------------------- */
const TYPES = [['collections', 'Collections'], ['parsers', 'Parsers'], ['scenarios', 'Scénarios'], ['postoverflows', 'Post-overflows'], ['contexts', 'Contextes'], ['appsec-configs', 'Configs AppSec'], ['appsec-rules', 'Règles AppSec']];
const TYPE_LBL = Object.fromEntries(TYPES);
const FILTERS = [['all', 'Tous'], ['inst', 'Installés'], ['upd', 'Mises à jour'], ['taint', 'Modifiés'], ['local', 'Locaux'], ['avail', 'Disponibles']];
const FILT = {
  all: () => true, inst: i => i.installed || ['enabled', 'update-available', 'tainted', 'local'].includes(i.status),
  upd: i => i.status === 'update-available', taint: i => i.tainted || i.status === 'tainted', local: i => i.local || i.status === 'local', avail: i => !i.installed && i.status === 'disabled',
};
const HS = { type: C.ls.get('hub:type', 'collections'), f: C.ls.get('hub:f', 'all'), q: '' };
/* Valeur mémorisée invalide (ancienne version, édition manuelle) : retour au filtre « all » au premier rendu. */
const ST_RANK = { 'update-available': 0, tainted: 1, enabled: 2, local: 3, disabled: 4 };
view('hub', 'Hub', IC.hub, {
  group: 'monitor', after: 'eng',
  loader: {
    ttl: 30000,
    fetch: async function () { const r = await settle(shared('hub', hubUrl(), 2000)); return r; },
    skeleton() { root('hub').innerHTML = `<div class="c"><div class="sk-line" style="width:30%;height:16px"></div><div class="eg-tabs">${'<div class="sk-line" style="width:110px;height:30px"></div>'.repeat(5)}</div>${skLines(8)}</div>`; },
    render() { renderHub(this); },
  },
  onShow: paintReload,
});
function hubTypes(D) {
  const present = new Set((D.items || []).map(i => i.type));
  const known = (D.types?.length ? D.types : TYPES.map(x => x[0])).filter(x => present.has(x) || (D.types || []).includes(x));
  return TYPES.map(x => x[0]).filter(x => known.includes(x)).concat(known.filter(x => !TYPE_LBL[x]));
}
function renderHub(L) {
  const el = root('hub');
  if (L.data.e) { L.at = 0; el.innerHTML = errCard(L.data.e, t('Impossible de joindre cscli'), 'hub'); return; }
  const D = L.data.v || { items: [] }, types = hubTypes(D);
  if (!types.includes(HS.type)) HS.type = types[0] || 'collections';
  const items = D.items || [];
  const nInst = items.filter(FILT.inst).length, nUpd = items.filter(FILT.upd).length;
  el.innerHTML = `<div class="c eg-hub">
    <div class="card-head"><h3>${IC.hub} ${t('Hub CrowdSec')}</h3><span class="tx-muted eg-sub">${fmt(nInst)} ${t('installés')} · ${fmt(items.length)} ${t('éléments')}</span>
      <div class="ml-auto eg-actions"><button class="xs w" data-eg="hubupdate">${IC.upd} ${t('Mettre à jour l\'index')}</button>
      <button class="xs on w" data-eg="hubupall" ${nUpd ? '' : 'disabled'}>${t('Tout mettre à niveau')}${nUpd ? ` <span class="eg-badge">${fmt(nUpd)}</span>` : ''}</button></div></div>
    <div class="eg-tabs" role="tablist" aria-label="${t('Type d\'élément')}">${types.map(ty => `<button role="tab" id="egTab-${esc(ty)}" aria-controls="egHubPanel" aria-selected="${ty === HS.type}" tabindex="${ty === HS.type ? 0 : -1}" data-eg="hubtab" data-v="${esc(ty)}">${esc(t(TYPE_LBL[ty] || ty))} <span class="eg-badge" data-tc="${esc(ty)}"></span></button>`).join('')}</div>
    <div id="egHubPanel" role="tabpanel" aria-labelledby="egTab-${esc(HS.type)}">
      <div class="toolbar eg-hub-tools">
        <div class="field grow eg-search"><label for="egHubQ" class="eg-sr">${t('Rechercher')}</label>${IC.search}<input id="egHubQ" type="search" value="${esc(HS.q)}" placeholder="${t('Rechercher un élément…')}" autocomplete="off" spellcheck="false"></div>
        <div class="seg eg-seg" role="group" aria-label="${t('Filtre de statut')}">${FILTERS.map(([k, l]) => `<button type="button" data-eg="hubf" data-v="${k}" aria-pressed="${k === HS.f}">${t(l)} <span class="eg-n" data-fc="${k}"></span></button>`).join('')}</div>
      </div>
      <div id="egHubTable"></div><div class="pager" id="egHubPg"></div>
    </div></div>
    <div id="egHubOut"></div>`;
  renderHubTable();
  paintOut();
  paintReload();
}
C.PG_RENDER.hub = () => renderHubTable();
function hubRows() {
  const items = LD.hub.data?.v?.items || [], q = HS.q.trim().toLowerCase();
  const inType = items.filter(i => i.type === HS.type);
  const match = i => !q || [i.name, i.description, i.author].join(' ').toLowerCase().includes(q);
  if (!FILT[HS.f]) HS.f = 'all';
  return { items, inType, match, rows: inType.filter(i => FILT[HS.f](i) && match(i)).sort((a, b) => (ST_RANK[a.status] ?? 9) - (ST_RANK[b.status] ?? 9) || a.name.localeCompare(b.name)) };
}
function renderHubTable() {
  const box = $('#egHubTable'); if (!box) return;
  const { items, inType, match, rows } = hubRows();
  $$('[data-tc]').forEach(s => { const n = items.filter(i => i.type === s.dataset.tc && FILT[HS.f](i) && match(i)).length; s.textContent = fmt(n); s.classList.toggle('zero', !n); });
  $$('[data-fc]').forEach(s => { s.textContent = fmt(inType.filter(i => FILT[s.dataset.fc](i) && match(i)).length); });
  const page = C.pageSlice('hub', rows);
  box.innerHTML = `<div class="tw eg-tw"><table class="eg-stack eg-hubt"><thead><tr><th>${t('Élément')}</th><th>${t('Statut')}</th><th class="eg-hide-sm">${t('Version')}</th><th><span class="eg-sr">${t('Actions')}</span></th></tr></thead><tbody>${page.map(i => {
    const [ns, nm] = i.name.includes('/') ? [i.name.slice(0, i.name.indexOf('/') + 1), i.name.slice(i.name.indexOf('/') + 1)] : ['', i.name];
    return `<tr class="eg-row" tabindex="0" data-eg="hubitem" data-ty="${esc(i.type)}" data-n="${esc(i.name)}" aria-label="${t('Ouvrir la fiche')} ${esc(i.name)}">
      <td class="eg-item"><div class="eg-item-name"><span class="tx-muted">${esc(ns)}</span><b>${esc(nm)}</b></div>${i.description ? `<div class="eg-item-desc">${esc(i.description)}</div>` : ''}</td>
      <td class="eg-st">${hubPill(i.status)}</td><td class="eg-hide-sm">${verTxt(i)}</td><td class="n eg-acts">${hubActs(i)}</td></tr>`;
  }).join('') || `<tr class="empty-row"><td colspan="4">${t('Aucun élément ne correspond.')}</td></tr>`}</tbody></table></div>`;
  $('#egHubPg').innerHTML = rows.length > 25 ? C.pagerHtml('hub', rows.length) : '';
}
const verTxt = i => {
  const lv = i.localVersion, v = i.version;
  if (!lv || lv === v) return `<span class="mono">${esc(lv || v || '-')}</span>`;
  return `<span class="mono eg-ver"><span>${esc(lv)}</span><span aria-hidden="true">→</span><b>${esc(v || '?')}</b></span>`;
};
function hubActs(i) {
  const b = (op, cls, lbl) => `<button class="xs ${cls} w" data-eg="hubop" data-op="${op}" data-ty="${esc(i.type)}" data-n="${esc(i.name)}" aria-label="${t(lbl)} ${esc(i.name)}">${t(lbl)}</button>`;
  const inst = FILT.inst(i), local = i.local || i.status === 'local';
  return `<span class="row-actions">${!inst ? b('install', 'on', 'Installer') : ''}${i.status === 'update-available' ? b('upgrade', 'on', 'Mettre à niveau') : ''}${inst && !local ? b('remove', 'red', 'Désinstaller') : ''}</span>`;
}
async function hubOp(op, type, name, btn) {
  const T_ = { install: ['Installer cet élément ?', 'Installer', 'Élément installé'], upgrade: ['Mettre à niveau cet élément ?', 'Mettre à niveau', 'Élément mis à niveau'], remove: ['Désinstaller cet élément ?', 'Désinstaller', 'Élément désinstallé'] }[op];
  if (!T_) return;
  // confirmDlg replaces the modal: remember the parent drawer so it can be restored after cancel / failure / install.
  const fromDrawer = $('#egDrawer')?.dataset.n === name;
  const body = op === 'remove' && type === 'collections' ? esc(t('Désinstaller une collection retire aussi ses dépendances qui ne sont plus utilisées.')) : '';
  if (!await C.confirmDlg({ title: t(T_[0]), body, target: [[t('Type'), t(TYPE_LBL[type] || type)], [t('Élément'), name]], ok: t(T_[1]), danger: op === 'remove' })) {
    if (fromDrawer) hubItem(type, name);
    return;
  }
  const r = await write('/api/hub', { op, type, name }, { btn, ok: `${t(T_[2])} : ${name}` });
  if (r) { showOut(r.output, `${t(T_[1])} ${name}`); afterHubWrite(); }
  else invalidate('hub', 'sim');
  // After a successful removal the item no longer exists: keep the drawer closed (as before).
  if (fromDrawer && (!r || op !== 'remove')) hubItem(type, name);
}
async function hubGlobal(op, btn) {
  const upd = (LD.hub.data?.v?.items || []).filter(FILT.upd).length;
  const ok = op === 'update'
    ? await C.confirmDlg({ title: t('Mettre à jour l\'index du hub ?'), body: esc(t('Télécharge la dernière liste des éléments disponibles (cscli hub update). Aucun élément installé n\'est modifié.')), target: [[t('Action'), 'cscli hub update']], ok: t('Mettre à jour l\'index') })
    : await C.confirmDlg({ title: t('Mettre à niveau tous les éléments installés ?'), body: esc(t('Tous les éléments installés qui ont une mise à jour seront mis à niveau (cscli hub upgrade).') + ' ' + t('Les éléments modifiés localement (tainted) ne sont pas mis à niveau.')), target: [[t('Cible'), t('tous les éléments installés')], [t('Mises à jour'), fmt(upd) + ' ' + t('élément(s)')]], ok: t('Tout mettre à niveau') });
  if (!ok) return;
  const r = await write('/api/hub', { op }, { btn, ok: t(op === 'update' ? 'Index du hub mis à jour' : 'Éléments mis à niveau') });
  if (r) { showOut(r.output, op === 'update' ? 'cscli hub update' : 'cscli hub upgrade'); afterHubWrite(); }
  else invalidate('hub', 'sim');
}
function afterHubWrite() { hubForce = true; refreshViews(['hub', 'sim']); }
/** Sortie cscli de la dernière opération (repliable, annoncée). */
let lastOut = null;
function showOut(out, label) {
  lastOut = out ? { out: String(out), label, at: Date.now() } : null;
  paintOut();
}
function paintOut() {
  const box = $('#egHubOut'); if (!box) return;
  box.innerHTML = lastOut ? `<details class="c eg-out"><summary><b>${t('Dernière opération')}</b> · <span class="mono">${esc(lastOut.label)}</span> <span class="tx-muted">${esc(fd(lastOut.at))}</span></summary><pre class="eg-pre">${esc(lastOut.out)}</pre></details>` : '';
}
/* Tiroir de détail d'un élément du hub. */
const safeUrl = u => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
const MITRE_RE = /^T\d{4}(?:\.\d{3})?$/, CVE_RE = /^CVE-\d{4}-\d{4,}$/i;
function labelsHtml(L) {
  if (!L || typeof L !== 'object' || !Object.keys(L).length) return '';
  const cls = [].concat(L.classification || L.classifications || []).map(String);
  const mitre = [...new Set(cls.filter(c => /^attack\./i.test(c)).map(c => c.replace(/^attack\./i, '').toUpperCase()).concat([].concat(L.mitre_attack || L.mitre || []).map(x => String(x).toUpperCase())))].filter(x => MITRE_RE.test(x));
  const cves = [...new Set(cls.filter(c => /^cve\./i.test(c)).map(c => c.replace(/^cve\./i, '').toUpperCase()).concat([].concat(L.cve || L.cves || []).map(x => String(x).toUpperCase())))].filter(x => CVE_RE.test(x));
  const other = cls.filter(c => !/^(attack|cve)\./i.test(c));
  const behav = [].concat(L.behaviors || L.behaviours || L.behavior || L.behaviour || []);
  const meter = (v, max = 3) => { const n = Math.max(0, Math.min(max, +v || 0)); return `<span class="eg-meter" role="img" aria-label="${n}/${max}">${Array.from({ length: max }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</span> <span class="tx-muted">${n}/${max}</span>`; };
  const cells = [];
  const cell = (k, v) => cells.push(`<div><div class="il">${t(k)}</div><div class="iv eg-wrap">${v}</div></div>`);
  if (L.label) cell('Libellé', esc(L.label));
  if (L.service) cell('Service', esc(L.service));
  if (behav.length) cell('Comportement', behav.map(b => `<span class="eg-tag">${esc(b)}</span>`).join(' '));
  if (L.confidence != null) cell('Confiance', meter(L.confidence));
  if (L.spoofable != null) cell('Usurpable (spoofable)', meter(L.spoofable));
  if (L.remediation != null) cell('Remédiation', L.remediation === true || L.remediation === 'true' ? t('Oui') : L.remediation === false || L.remediation === 'false' ? t('Non') : esc(L.remediation));
  if (other.length) cell('Classification', other.map(b => `<span class="eg-tag">${esc(b)}</span>`).join(' '));
  if (mitre.length) cell('Techniques MITRE ATT&CK', mitre.map(m => `<a class="eg-tag link" href="https://attack.mitre.org/techniques/${esc(m.replace('.', '/'))}/" target="_blank" rel="noopener noreferrer">${esc(m)}</a>`).join(' '));
  if (cves.length) cell('CVE', cves.map(c => `<a class="eg-tag link" href="https://nvd.nist.gov/vuln/detail/${esc(c)}" target="_blank" rel="noopener noreferrer">${esc(c)}</a>`).join(' '));
  const known = new Set(['label', 'service', 'behaviors', 'behaviours', 'behavior', 'behaviour', 'confidence', 'spoofable', 'remediation', 'classification', 'classifications', 'mitre_attack', 'mitre', 'cve', 'cves']);
  for (const [k, v] of Object.entries(L)) if (!known.has(k) && v != null && v !== '') cells.push(`<div><div class="il">${esc(k)}</div><div class="iv eg-wrap">${esc(typeof v === 'object' ? JSON.stringify(v) : v)}</div></div>`);
  return `<div class="info-grid eg-labels">${cells.join('')}</div>`;
}
function itemInfoHtml(it, { compact } = {}) {
  const refs = [].concat(it.references || []).filter(Boolean);
  const deps = Object.entries(it.dependencies || {}).filter(([, v]) => Array.isArray(v) && v.length);
  return `${it.description ? `<p class="eg-desc">${esc(it.description)}</p>` : ''}
    ${labelsHtml(it.labels) ? `<div class="md-section"><h4>${t('Libellés')}</h4>${labelsHtml(it.labels)}</div>` : ''}
    ${refs.length ? `<div class="md-section"><h4>${t('Références')}</h4><ul class="eg-refs">${refs.map(r => { const u = safeUrl(r); return `<li>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(r)} ${IC.ext}</a>` : `<span class="mono">${esc(r)}</span>`}</li>`; }).join('')}</ul></div>` : ''}
    ${compact ? '' : `<div class="md-section"><h4>${t('Dépendances')}</h4>${deps.length ? deps.map(([ty, arr]) => `<div class="eg-deps"><span class="eg-deps-k">${t(TYPE_LBL[ty] || ty)}</span><span class="chips">${arr.map(n => `<button class="chip" data-eg="hubitem" data-ty="${esc(ty)}" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</span></div>`).join('') : `<div class="tx-muted">${t('Aucune dépendance')}</div>`}</div>`}
    ${!compact && it.content ? `<details class="md-section eg-yaml"><summary>${t('Contenu YAML')}${it.content.length >= 65000 ? ` <span class="tx-muted">(${t('contenu tronqué à 64 Ko')})</span>` : ''}</summary><pre class="eg-pre"><code>${esc(it.content)}</code></pre></details>` : ''}`;
}
async function hubItem(type, name) {
  const base = (LD.hub?.data?.v?.items || SH.hub?.v?.items || []).find(i => i.type === type && i.name === name) || { type, name };
  const head = it => `<div class="eg-dr-head"><div><div class="eg-dr-type">${t(TYPE_LBL[type] || type)}</div><h3 id="mdTitle" class="eg-dr-title">${esc(name)}</h3></div><button class="icon-btn" data-md="no" aria-label="${t('Fermer')}">${C.ICO.close}</button></div>
    <div class="eg-dr-meta">${hubPill(it.status)}${it.author ? `<span class="tx-muted">${t('Auteur')} : <b>${esc(it.author)}</b></span>` : ''}<span class="tx-muted">${t('Version locale')} : <span class="mono">${esc(it.localVersion || '-')}</span></span><span class="tx-muted">${t('Dernière version')} : <span class="mono">${esc(it.version || '-')}</span></span></div>`;
  C.openModal(`<div id="egDrawer" data-n="${esc(name)}">${head(base)}<div class="eg-dr-body" aria-busy="true">${skLines(6)}</div><div class="md-actions eg-dr-actions">${base.status ? hubActs(base) : ''}<button data-md="no">${t('Fermer')}</button></div></div>`, { size: 'eg-drawer' });
  let it;
  try { it = await api('GET', `/api/hub/item?type=${encodeURIComponent(type)}&name=${encodeURIComponent(name)}`); }
  catch (e) { const b = $('#egDrawer .eg-dr-body'); if (b && $('#egDrawer').dataset.n === name) { b.removeAttribute('aria-busy'); b.innerHTML = errCard(e); } return; }
  const dr = $('#egDrawer'); if (!dr || dr.dataset.n !== name) return;
  const full = { ...base, ...it, status: it.status || base.status, installed: base.installed ?? it.installed };
  dr.innerHTML = `${head(full)}<div class="eg-dr-body">${itemInfoHtml(full)}</div><div class="md-actions eg-dr-actions">${full.status ? hubActs(full) : ''}<button data-md="no">${t('Fermer')}</button></div>`;
}

/* ---------------------------------------------------------------------
   3. SCÉNARIOS (installés + alertes de la période + simulation)
   --------------------------------------------------------------------- */
const SC = { q: '', only: C.ls.get('scn:only', '0') === '1' };
view('scn', 'Scénarios', IC.target, {
  group: 'monitor', after: 'hub',
  loader: {
    ttl: 30000,
    fetch: async () => { const [h, s] = await Promise.all([settle(shared('hub', hubUrl(), 5000)), settle(shared('sim', '/api/simulation', 2000))]); return { h, s }; },
    skeleton() { root('scn').innerHTML = `<div class="c">${skLines(10)}</div>`; },
    render() { renderScn(this); },
  },
  onShow: paintReload,
});
const isSim = (S, n) => !!S && (S.global ? !(S.exclusions || []).includes(n) : (S.scenarios || []).includes(n));
/** Nombre de tranches et fenêtre de la période sélectionnée (pour les mini-histogrammes). */
function period() {
  const A = C.data.alerts || [];
  const rg = +(document.getElementById('rg')?.value || 0);
  let first = Date.now(); for (const a of A) { const m = ms(a.at); if (m && m < first) first = m; }
  const hours = rg || Math.max(1, Math.ceil((Date.now() - first) / 36e5));
  return { hours, N: 24 };
}
function scnStats() {
  const A = C.data.alerts || [], m = new Map(), { hours, N } = period(), now = Date.now(), span = hours * 36e5;
  for (const a of A) {
    let x = m.get(a.scenario);
    if (!x) m.set(a.scenario, x = { n: 0, last: 0, bk: new Array(N).fill(0) });
    x.n++; const at = ms(a.at); if (at > x.last) x.last = at;
    const i = N - 1 - Math.floor((now - at) / (span / N)); if (i >= 0 && i < N) x.bk[i]++;
  }
  return m;
}
function spark(bk) {
  const mx = Math.max(...bk, 1);
  return `<svg class="eg-spark" viewBox="0 0 ${bk.length * 4} 20" preserveAspectRatio="none" aria-hidden="true">${bk.map((v, i) => `<rect x="${i * 4}" y="${20 - (v ? Math.max(v / mx * 20, 2) : 1)}" width="3" height="${v ? Math.max(v / mx * 20, 2) : 1}" class="${v ? '' : 'z'}"></rect>`).join('')}</svg>`;
}
function scnRows() {
  const L = LD.scn.data, S = L.s.v, st = scnStats();
  const inst = (L.h.v?.items || []).filter(i => i.type === 'scenarios' && FILT.inst(i));
  const rows = inst.map(i => ({ ...i, st: st.get(i.name), sim: isSim(S, i.name) }));
  const seen = new Set(inst.map(i => i.name));
  // Scénarios vus dans les alertes mais non installés ici (agents distants d'une installation multi-nœuds).
  for (const [n, x] of st) if (!seen.has(n) && /^[\w.-]+\/[\w.-]+$/.test(n)) rows.push({ name: n, type: 'scenarios', status: 'remote', st: x, sim: isSim(S, n), remote: true });
  return rows;
}
function renderScn(L) {
  const el = root('scn');
  if (L.data.h.e) { L.at = 0; el.innerHTML = errCard(L.data.h.e, t('Impossible de joindre cscli'), 'scn'); return; }
  if (L.data.s.e) L.at = 0;
  el.innerHTML = `<div class="c">
    <div class="card-head"><h3>${IC.target} ${t('Scénarios')}</h3><span class="tx-muted eg-sub" id="egScnSub"></span></div>
    ${L.data.s.e ? `<div class="alert-warn" style="margin-bottom:12px">${t('Simulation')} : ${esc(L.data.s.e.message)}</div>` : ''}
    <div class="toolbar eg-hub-tools"><div class="field grow eg-search"><label for="egScnQ" class="eg-sr">${t('Rechercher')}</label>${IC.search}<input id="egScnQ" type="search" value="${esc(SC.q)}" placeholder="${t('Rechercher…')}" autocomplete="off" spellcheck="false"></div>
      <label class="check"><input type="checkbox" id="egScnOnly" ${SC.only ? 'checked' : ''}> ${t('Uniquement avec alertes')}</label></div>
    <div id="egScnTable"></div></div>`;
  renderScnTable();
  paintReload();
}
function renderScnTable() {
  const box = $('#egScnTable'); if (!box || !LD.scn.data) return;
  const q = SC.q.trim().toLowerCase(), S = LD.scn.data.s.v;
  const all = scnRows();
  $('#egScnSub').textContent = `${fmt(all.filter(r => !r.remote).length)} ${t('installés')} · ${fmt(all.filter(r => r.st?.n).length)} ${t('avec alertes sur la période')} · ${fmt(all.filter(r => r.sim).length)} ${t('en simulation')}`;
  const rows = all.filter(r => (!SC.only || r.st?.n) && (!q || [r.name, r.description].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (b.st?.n || 0) - (a.st?.n || 0) || a.name.localeCompare(b.name));
  box.innerHTML = `<div class="tw eg-tw"><table class="eg-stack eg-scnt"><thead><tr><th>${t('Scénario')}</th><th class="n">${t('Alertes')}</th><th class="eg-hide-sm">${t('Activité')}</th><th>${t('Dernière alerte')}</th><th>${t('Simulation')}</th><th class="eg-hide-sm">${t('Statut')}</th></tr></thead><tbody>${rows.map(r => `<tr class="eg-row" tabindex="0" data-eg="scnsheet" data-n="${esc(r.name)}" aria-label="${t('Fiche du scénario')} ${esc(r.name)}">
      <td class="eg-item"><div class="eg-item-name"><b>${esc(r.name)}</b></div>${r.description ? `<div class="eg-item-desc">${esc(r.description)}</div>` : r.remote ? `<div class="eg-item-desc">${t('Alertes reçues d\'un agent : scénario non installé sur ce moteur.')}</div>` : ''}</td>
      <td class="n eg-cnt"><b>${fmt(r.st?.n || 0)}</b><span class="eg-sm-only"> ${t('alertes')}</span></td><td class="eg-hide-sm">${spark(r.st?.bk || new Array(24).fill(0))}</td>
      <td data-l="${esc(t('Dernière alerte'))}">${r.st?.last ? when(r.st.last) : '<span class="tx-muted">-</span>'}</td>
      <td class="eg-acts">${simCtl(r.name, r.sim, !S)}</td>
      <td class="eg-hide-sm">${r.remote ? `<span class="eg-pill local"><i></i>${t('Agent distant')}</span>` : hubPill(r.status)}</td></tr>`).join('') || `<tr class="empty-row"><td colspan="6">${t(q || SC.only ? 'Aucun élément ne correspond.' : 'Aucun scénario installé')}</td></tr>`}</tbody></table></div>`;
}
/** Interrupteur de simulation (écriture) + état en lecture seule. */
function simCtl(name, on, unknown) {
  if (unknown) return '<span class="tx-muted">-</span>';
  return `<label class="eg-switch w" title="${t('Simulation de')} ${esc(name)}"><input type="checkbox" role="switch" data-egsw="scn" data-n="${esc(name)}" ${on ? 'checked' : ''} aria-label="${t('Simulation de')} ${esc(name)}"><span class="eg-sw-track"></span><span class="eg-sw-lbl">${t(on ? 'simulé' : 'actif')}</span></label>`
    + `<span class="eg-ro-only eg-pill ${on ? 'sim' : 'ok'}"><i></i>${t(on ? 'simulé' : 'actif')}</span>`;
}
async function scnSimToggle(name, on, input) {
  const fromSheet = !!input?.closest('#egSheet');
  const ok = await C.confirmDlg({
    title: t(on ? 'Activer la simulation pour ce scénario ?' : 'Désactiver la simulation pour ce scénario ?'),
    body: esc(t(on ? 'En simulation, les alertes sont créées mais aucune décision n\'est appliquée par les bouncers.' : 'Le scénario appliquera de nouveau des décisions (bans) réelles.')),
    target: [[t('Scénario'), name], [t('Simulation'), t(on ? 'activée' : 'désactivée')]], ok: t(on ? 'Activer' : 'Désactiver'),
  });
  if (!ok) { if (input) input.checked = !on; if (fromSheet) scnSheet(name); return; }
  if (input) input.disabled = true;
  const r = await write('/api/simulation', { op: on ? 'enable' : 'disable', scenario: name }, { ok: `${t(on ? 'Simulation activée' : 'Simulation désactivée')} : ${name}` });
  if (input?.isConnected) { input.disabled = false; if (!r) input.checked = !on; }
  if (!r) {
    invalidate('sim');
    if (fromSheet) scnSheet(name);                    // write failed: reopen the scenario sheet
    return;
  }
  refreshViews(['sim']);
  if (fromSheet) { try { const v = await shared('sim', '/api/simulation'); if (LD.scn.data) LD.scn.data.s = { v }; } catch {} scnSheet(name); }
}
/* Fiche d'un scénario. */
function scnSheet(name) {
  const A = (C.data.alerts || []).filter(a => a.scenario === name).sort((a, b) => ms(b.at) - ms(a.at));
  const S = SH.sim?.v ?? LD.scn.data?.s?.v, sim = isSim(S, name);
  const hubIt = (LD.scn.data?.h?.v?.items || SH.hub?.v?.items || []).find(i => i.type === 'scenarios' && i.name === name);
  const ips = new Set(A.map(a => a.ip)).size;
  const cell = (k, v) => `<div><div class="il">${t(k)}</div><div class="iv">${v}</div></div>`;
  C.openModal(`<div id="egSheet" data-n="${esc(name)}">
    <div class="eg-dr-head"><div><div class="eg-dr-type">${t('Fiche du scénario')}</div><h3 id="mdTitle" class="eg-dr-title">${esc(name)}</h3></div><button class="icon-btn" data-md="no" aria-label="${t('Fermer')}">${C.ICO.close}</button></div>
    <div class="info-grid">${cell('Alertes sur la période', `<b>${fmt(A.length)}</b>`)}${cell('IPs uniques', fmt(ips))}${cell('Dernière alerte', A[0] ? when(A[0].at) : '-')}${cell('Simulation', S ? `<span class="eg-pill ${sim ? 'sim' : 'ok'}"><i></i>${t(sim ? 'simulé' : 'actif')}</span>` : '-')}${cell('Statut', hubIt ? hubPill(hubIt.status) : `<span class="eg-pill local"><i></i>${t('Agent distant')}</span>`)}</div>
    ${S ? `<div class="eg-simrow w">${simCtl(name, sim, false)}<span class="tx-muted">${t('En simulation, les alertes sont créées mais aucune décision n\'est appliquée par les bouncers.')}</span></div>` : ''}
    <div id="egSheetInfo" aria-busy="true">${hubIt ? skLines(3) : ''}</div>
    <div class="md-section"><h4>${t('Alertes récentes')}</h4>${A.length ? `<div class="tw"><table><thead><tr><th>#</th><th>${t('Date')}</th><th>IP</th><th>${t('Pays')}</th><th class="eg-hide-sm">${t('Machine')}</th></tr></thead><tbody>${A.slice(0, 10).map(a => `<tr class="eg-row" tabindex="0" data-eg="alert" data-id="${esc(a.id)}" aria-label="${t('Ouvrir l\'alerte')} #${esc(a.id)}"><td class="tx-muted">${esc(a.id)}</td><td>${when(a.at)}</td><td class="ip">${esc(a.ip || '-')}</td><td>${C.cc(a.cn)}</td><td class="eg-hide-sm">${esc(a.m || '-')}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${t('Aucune alerte')}</div>`}</div>
    ${A.length ? `<div class="grid g2 eg-sheet-tops">${C.list('Top pays sources', C.topN(A, a => a.cn, 5), { fmt: C.cc })}${C.list('Top IPs sources', C.topN(A, a => a.ip, 5), { fmt: k => `${C.flagImg(A.find(a => a.ip === k)?.cn)} <span class="ip">${esc(k)}</span>` })}</div>` : ''}
    <div class="md-actions"><button data-md="no">${t('Fermer')}</button><button class="on" data-eg="allalerts" data-n="${esc(name)}">${t('Voir toutes les alertes')}</button></div></div>`, { size: 'eg-drawer' });
  if (!hubIt) { $('#egSheetInfo')?.removeAttribute('aria-busy'); return; }
  api('GET', `/api/hub/item?type=scenarios&name=${encodeURIComponent(name)}`).then(it => {
    const box = $('#egSheetInfo'); if (!box || $('#egSheet')?.dataset.n !== name) return;
    box.removeAttribute('aria-busy'); box.innerHTML = itemInfoHtml({ ...hubIt, ...it }, { compact: true });
  }).catch(e => { const box = $('#egSheetInfo'); if (box) { box.removeAttribute('aria-busy'); box.innerHTML = `<div class="alert-warn">${esc(e.message)}</div>`; } });
}
/** Ouvre la page Alertes filtrée sur un scénario (hash d'URL, puis repli sur le champ #aq). */
function allAlerts(name) {
  const q = `scenario="${name}"`;
  C.closeModal();
  const aq = document.getElementById('aq');
  if (aq) { aq.value = q; aq.dispatchEvent(new Event('input', { bubbles: true })); }
  C.go('alr');                                  // go() met ensuite l'URL à jour (#alr?q=…)
}
C.onData(() => { if (C.tab === 'scn' && LD.scn.data && !LD.scn.data.h.e) { if ($('#egScnTable')) renderScnTable(); else renderScn(LD.scn); } });

/* ---------------------------------------------------------------------
   4. SIMULATION & CONSOLE (configuration du moteur)
   --------------------------------------------------------------------- */
const OPTS = [
  ['custom', 'Scénarios personnalisés', 'Partage les alertes des scénarios personnalisés (absents du hub).'],
  ['manual', 'Décisions manuelles', 'Partage les décisions ajoutées manuellement (cscli, cette interface).'],
  ['tainted', 'Scénarios modifiés', 'Partage les alertes des scénarios du hub modifiés localement (tainted).'],
  ['context', 'Contexte des alertes', 'Joint le contexte des alertes (URI ciblée, user-agent…) aux alertes partagées.'],
  ['console_management', 'Gestion par la Console', 'Permet à la Console de gérer ce moteur (décisions et blocklists poussées depuis la Console).'],
];
view('sim', 'Simulation & Console', IC.flask, {
  group: 'config', after: 'bl',
  loader: {
    ttl: 20000,
    fetch: async () => { const [s, c, h] = await Promise.all([settle(shared('sim', '/api/simulation', 1000)), settle(shared('console', '/api/console', 1000)), settle(shared('hub', hubUrl(), 30000))]); return { s, c, h }; },
    skeleton() { root('sim').innerHTML = `<div class="grid g2"><div class="c">${skLines(5)}</div><div class="c">${skLines(6)}</div></div>`; },
    render() { renderSim(this); },
  },
  onShow: paintReload,
});
function renderSim(L) {
  const { s, c, h } = L.data, el = root('sim');
  if (s.e || c.e) L.at = 0;
  if (s.e && c.e && s.e.status === 503) { el.innerHTML = errCard(s.e, t('Impossible de joindre cscli'), 'sim'); return; }
  const S = s.v, CO = c.v;
  const scenNames = (h.v?.items || []).filter(i => i.type === 'scenarios' && FILT.inst(i)).map(i => i.name);
  const listBox = (title, arr, op) => `<div class="eg-simlist"><h4>${t(title)} <span class="eg-badge">${fmt(arr.length)}</span></h4>${arr.length ? `<ul>${arr.map(n => `<li><span class="mono eg-trunc" title="${esc(n)}">${esc(n)}</span><button class="xs red w" data-eg="simrm" data-op="${op}" data-n="${esc(n)}" aria-label="${t('Retirer')} ${esc(n)}">${t('Retirer')}</button></li>`).join('')}</ul>` : `<div class="tx-muted eg-none">${t('Aucun')}</div>`}</div>`;
  const simCard = s.e ? `<div class="c">${errCard(s.e, t('Simulation'), 'sim')}</div>` : `<div class="c">
    <div class="card-head"><h3>${IC.flask} ${t('Simulation')}</h3></div>
    <div class="eg-global ${S.global ? 'on' : ''}">
      <div><b>${t('Simulation globale')}</b><p class="tx-muted">${t('Quand la simulation globale est active, tous les scénarios sont simulés sauf les exclusions. Sinon, seuls les scénarios listés sont simulés.')}</p></div>
      <label class="eg-switch big w"><input type="checkbox" role="switch" data-egsw="global" ${S.global ? 'checked' : ''} aria-label="${t('Simulation globale')}"><span class="eg-sw-track"></span><span class="eg-sw-lbl">${t(S.global ? 'activée' : 'désactivée')}</span></label>
      <span class="eg-ro-only eg-pill ${S.global ? 'sim' : 'ok'}"><i></i>${t(S.global ? 'activée' : 'désactivée')}</span>
    </div>
    ${S.global ? listBox('Exclusions (jamais simulés)', S.exclusions || [], 'enable') + listBox('Scénarios en simulation', S.scenarios || [], 'disable') : listBox('Scénarios en simulation', S.scenarios || [], 'disable') + listBox('Exclusions (jamais simulés)', S.exclusions || [], 'enable')}
    <form class="toolbar eg-simadd w" id="egSimAdd"><div class="field grow"><label for="egSimIn">${t('Ajouter un scénario')}</label><input id="egSimIn" list="egSimDl" placeholder="${t('nom du scénario (ex : crowdsecurity/ssh-bf)')}" autocomplete="off" spellcheck="false" maxlength="128"></div>
      <datalist id="egSimDl">${scenNames.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
      <button class="on" type="submit">${t(S.global ? 'Exclure de la simulation' : 'Ajouter à la simulation')}</button></form>
  </div>`;
  // Console 1.6/1.7/1.8 : contrat normalisé {enrolled, options}. Booléen strict uniquement : null/absent = état inconnu.
  const enr = typeof CO?.enrolled === 'boolean' ? CO.enrolled : null;
  const opts = CO && CO.options && typeof CO.options === 'object' ? CO.options : {};
  // console_management est déprécié sur CrowdSec 1.8 : ne l'affiche que s'il est encore fourni par le backend.
  const conOpts = OPTS.filter(([k]) => k !== 'console_management' || k in opts);
  const conCard = c.e ? `<div class="c">${errCard(c.e, t('Console CrowdSec'), 'sim')}</div>` : `<div class="c">
    <div class="card-head"><h3>${IC.cloud} ${t('Console CrowdSec')}</h3>
      <span class="ml-auto eg-pill ${enr === true ? 'ok' : enr === false ? 'off' : 'unknown'}"><i></i>${t(enr === true ? 'Inscrit à la Console' : enr === false ? 'Non inscrit' : 'État inconnu')}</span></div>
    ${enr === true ? '' : enr === false ? `<p class="help" style="margin-top:0">${esc(t('Pour inscrire ce moteur : cscli console enroll <clé> (clé fournie sur app.crowdsec.net).'))} <a href="https://app.crowdsec.net/" target="_blank" rel="noopener noreferrer">app.crowdsec.net ${IC.ext}</a></p>` : `<p class="help" style="margin-top:0">${esc(t('État de la Console indisponible.'))}</p>`}
    <h4 class="eg-h4">${t('Options de partage')}</h4>
    <ul class="eg-opts">${conOpts.map(([k, l, d]) => { const raw = opts[k], v = typeof raw === 'boolean' ? raw : null; return `<li><div class="eg-opt-txt"><b>${t(l)}</b> <code>${esc(k)}</code><p>${t(d)}</p></div>
      ${v == null ? `<span class="eg-pill unknown"><i></i>${t('inconnu')}</span>` : `<label class="eg-switch w"><input type="checkbox" role="switch" data-egsw="console" data-opt="${esc(k)}" ${v ? 'checked' : ''} aria-label="${t(l)}"><span class="eg-sw-track"></span><span class="eg-sw-lbl">${t(v ? 'activée' : 'désactivée')}</span></label><span class="eg-ro-only eg-pill ${v ? 'ok' : 'off'}"><i></i>${t(v ? 'activée' : 'désactivée')}</span>`}</li>`; }).join('')}</ul>
  </div>`;
  el.innerHTML = `<div class="grid eg-simgrid">${simCard}${conCard}</div>`;
  paintReload();
}
async function simGlobal(on, input) {
  const ok = await C.confirmDlg({ title: t(on ? 'Activer la simulation globale ?' : 'Désactiver la simulation globale ?'), body: esc(t(on ? 'Tous les scénarios passent en simulation : plus aucun ban réel ne sera appliqué (sauf exclusions).' : 'Les scénarios appliqueront de nouveau des décisions réelles (sauf ceux listés en simulation).')), target: [[t('Simulation globale'), t(on ? 'activée' : 'désactivée')]], ok: t(on ? 'Activer' : 'Désactiver'), danger: on });
  if (!ok) { input.checked = !on; return; }
  input.disabled = true;
  const r = await write('/api/simulation', { op: on ? 'enable' : 'disable', global: true }, { ok: t(on ? 'Simulation globale activée' : 'Simulation globale désactivée') });
  if (input.isConnected) { input.disabled = false; if (!r) input.checked = !on; }
  if (r) refreshViews(['sim']);
  else invalidate('sim');
}
async function simRemove(op, name, btn) {
  const exc = op === 'enable';
  if (!await C.confirmDlg({ title: t(exc ? 'Retirer des exclusions ?' : 'Retirer de la simulation ?'), target: [[t('Scénario'), name]], ok: t('Retirer'), danger: true })) return;
  if (await write('/api/simulation', { op, scenario: name }, { btn, ok: `${t('Action effectuée')} : ${name}` })) refreshViews(['sim']);
  else invalidate('sim');
}
async function simAdd(name, btn) {
  if (!HUBNAME_RE.test(name) || name.length > 128) { C.toast(t('Nom de scénario invalide'), 'err'); return; }
  const glob = !!SH.sim?.v?.global;
  const op = glob ? 'disable' : 'enable';
  if (!await C.confirmDlg({ title: t(glob ? 'Exclure de la simulation ?' : 'Ajouter à la simulation ?'), body: glob ? '' : esc(t('En simulation, les alertes sont créées mais aucune décision n\'est appliquée par les bouncers.')), target: [[t('Scénario'), name]], ok: t(glob ? 'Exclure de la simulation' : 'Ajouter à la simulation') })) return;
  if (await write('/api/simulation', { op, scenario: name }, { btn, ok: `${t('Action effectuée')} : ${name}` })) refreshViews(['sim']);
  else invalidate('sim');
}
async function consoleToggle(opt, on, input) {
  const o = OPTS.find(x => x[0] === opt); if (!o) return;
  const ok = await C.confirmDlg({ title: t(on ? 'Activer cette option de la Console ?' : 'Désactiver cette option de la Console ?'), body: esc(t(o[2])), target: [[t('Option'), opt], [t('Statut'), t(on ? 'activée' : 'désactivée')]], ok: t(on ? 'Activer' : 'Désactiver') });
  if (!ok) { input.checked = !on; return; }
  input.disabled = true;
  const r = await write('/api/console', { op: on ? 'enable' : 'disable', option: opt }, { ok: `${t(on ? 'Option activée' : 'Option désactivée')} : ${opt}` });
  if (input.isConnected) { input.disabled = false; if (!r) input.checked = !on; }
  if (r) refreshViews(['console', 'sim']);
  else invalidate('console');
}

/* =====================================================================
   ÉVÉNEMENTS (délégation)
   ===================================================================== */
function act(el, e) {
  const a = el.dataset.eg, n = el.dataset.n;
  switch (a) {
    case 'reload': return doReload(el);
    case 'retry': invalidate('hub', 'sim', 'console'); return C.ensure(el.dataset.v, true);
    case 'go': { const [v, f] = el.dataset.v.split(':'); if (v === 'hub' && f) { HS.f = f; C.ls.set('hub:f', f); } return C.go(v); }
    case 'mval': return machineOp('validate', n, el.dataset.ip, el);
    case 'mdel': return machineOp('delete', n, el.dataset.ip, el);
    case 'bdel': return bouncerDel(n, el.dataset.ip, el);
    case 'addb': return bouncerAdd();
    case 'addm': return machineAdd();
    case 'copysecret': return copySecret();
    case 'hubtab': HS.type = el.dataset.v; C.ls.set('hub:type', HS.type); C.pg('hub').page = 0; renderHub(LD.hub); $(`#egTab-${CSS.escape(HS.type)}`)?.focus(); return;
    case 'hubf': HS.f = el.dataset.v; C.ls.set('hub:f', HS.f); C.pg('hub').page = 0; $$('[data-eg="hubf"]').forEach(b => b.setAttribute('aria-pressed', String(b === el))); renderHubTable(); return;
    case 'hubop': e.stopPropagation(); return hubOp(el.dataset.op, el.dataset.ty, n, el);
    case 'hubupdate': return hubGlobal('update', el);
    case 'hubupall': return hubGlobal('upgrade', el);
    case 'hubitem': return hubItem(el.dataset.ty, n);
    case 'scnsheet': return scnSheet(n);
    case 'alert': return C.showAlert(el.dataset.id);
    case 'allalerts': return allAlerts(n);
    case 'simrm': return simRemove(el.dataset.op, n, el);
  }
}
document.addEventListener('click', e => {
  const el = e.target.closest?.('[data-eg]'); if (!el) return;
  // Un clic sur un contrôle à l'intérieur d'une ligne cliquable ne doit pas ouvrir la fiche.
  if (el.matches('tr') && e.target.closest('button, a, label, input')) return;
  act(el, e);
});
document.addEventListener('keydown', e => {
  const el = e.target;
  if ((e.key === 'Enter' || e.key === ' ') && el.matches?.('tr[data-eg], .eg-link[data-eg]')) { e.preventDefault(); act(el, e); return; }
  // Onglets du hub : flèches gauche/droite, Début/Fin.
  if (el.matches?.('[role=tab][data-eg="hubtab"]') && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
    const tabs = $$('[role=tab][data-eg="hubtab"]'), i = tabs.indexOf(el);
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    e.preventDefault(); act(tabs[j], e);
  }
});
document.addEventListener('change', e => {
  const sw = e.target.closest?.('[data-egsw]');
  if (sw) {
    const k = sw.dataset.egsw;
    if (k === 'scn') scnSimToggle(sw.dataset.n, sw.checked, sw);
    else if (k === 'global') simGlobal(sw.checked, sw);
    else if (k === 'console') consoleToggle(sw.dataset.opt, sw.checked, sw);
    return;
  }
  if (e.target.id === 'egScnOnly') { SC.only = e.target.checked; C.ls.set('scn:only', SC.only ? '1' : '0'); renderScnTable(); }
});
let qT;
document.addEventListener('input', e => {
  if (e.target.id === 'egHubQ') { clearTimeout(qT); qT = setTimeout(() => { HS.q = e.target.value; C.pg('hub').page = 0; renderHubTable(); }, 120); }
  else if (e.target.id === 'egScnQ') { clearTimeout(qT); qT = setTimeout(() => { SC.q = e.target.value; renderScnTable(); }, 120); }
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'egSimAdd') return;
  e.preventDefault();
  const v = $('#egSimIn').value.trim(); if (v) simAdd(v, e.submitter);
});

/* Changement de connexion (LAPI, conteneur, métriques) : purge des caches partagés et des loaders. */
if (typeof C.onConnectionChanged === 'function') C.onConnectionChanged(() => {
  for (const k of Object.keys(SH)) if (SH[k]) { SH[k].at = 0; SH[k].p = null; }
  for (const k of Object.keys(LD)) if (LD[k]) { LD[k].at = 0; LD[k].p = null; }
  if (VIEWS.includes(C.tab)) C.ensure(C.tab, true);
});
})();
