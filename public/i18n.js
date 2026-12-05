/* CrowdSec UI - i18n centralisé.
 * Les chaînes source sont en français (comme gettext) ; EN fournit la traduction anglaise.
 * - Contenu dynamique : t('Texte FR') ou T('fr', 'en').
 * - HTML statique : capturé une fois au démarrage (capture()), puis réappliqué par apply()
 *   à chaque changement de langue, sans rechargement de page.
 */
(function () {
  'use strict';
  const EN = {
    // Navigation / structure
    'Dashboard': 'Dashboard', 'Carte mondiale': 'World map', 'Décisions': 'Decisions', 'Alertes': 'Alerts', 'Statistiques': 'Statistics', 'Métriques': 'Metrics', 'Paramètres': 'Settings',
    'Allowlists': 'Allowlists', 'Blocklists': 'Blocklists', 'Notifications': 'Notifications',
    'Surveillance': 'Monitoring', 'Configuration': 'Configuration', 'Navigation principale': 'Main navigation', 'Aller au contenu': 'Skip to content', 'Menu': 'Menu', 'Fermer': 'Close',
    'État': 'Status', 'Connexion…': 'Connecting…', 'Période': 'Period', 'Rafraîchir': 'Refresh', 'Thème': 'Theme',
    '1 h': '1 h', '6 h': '6 h', '24 h': '24 h', '48 h': '48 h', '7 j': '7 d', '30 j': '30 d',
    'Mode lecture seule : les actions de modification sont désactivées.': 'Read-only mode: changes are disabled.',
    'Inclure les external blocklists': 'Include external blocklists', 'Inclure les external blocklists (blocklist-import, lists)': 'Include external blocklists (blocklist-import, lists)',
    // Santé
    'Docker / cscli': 'Docker / cscli', 'Collecte stats': 'Stats collection', 'DDNS': 'DDNS', 'LAPI': 'LAPI',
    'Synchronisé': 'Synced', 'Erreur LAPI': 'LAPI error', 'Erreur': 'Error', 'à l\'instant': 'just now', 'jamais': 'never', 'import…': 'importing…', 'absent': 'missing', 'erreur(s)': 'error(s)', 'erreur': 'error',
    // Dashboard
    'Alertes dans le temps': 'Alerts over time', 'IPs uniques': 'Unique IPs', 'Pays': 'Country', 'Scénarios': 'Scenarios', 'Bans actifs': 'Active bans', 'Événements': 'Events', 'Couverture': 'Coverage',
    'Top scénarios': 'Top scenarios', 'Top catégories': 'Top categories', 'Top pays': 'Top countries', 'Top pays bannis': 'Top banned countries', 'Top AS / hébergeurs': 'Top AS / hosting providers', 'Top IPs': 'Top IPs', 'Top AS': 'Top AS', 'Top machines': 'Top machines',
    'Bans actifs par type/origine': 'Active bans by type/origin', 'Alertes par heure du jour (UTC)': 'Alerts by hour of day (UTC)', 'Aucune donnée': 'No data',
    'alertes': 'alerts', 'alerte': 'alert', 'alerte(s)': 'alert(s)', 'Cliquer pour filtrer': 'Click to filter', 'Affichage limité aux 50 000 premières décisions : les external blocklists en contiennent davantage.': 'Showing the first 50,000 decisions only: external blocklists contain more.', 'masquées': 'hidden',
    // Carte
    // v3.2 : alertes, graphique, carte
    'Tout afficher': 'Show all', 'Réduire': 'Show less', 'lignes': 'rows', 'serveurs': 'servers',
    'En attente d\'attaques…': 'Waiting for attacks…', 'Durée d\'affichage d\'un arc après l\'attaque': 'How long an arc stays after the attack', 'Durée d\'affichage relative à la période rejouée': 'Trail length relative to the replayed period',
    // v3.5 : statistiques longue durée, CTI
    '7 derniers jours': 'Last 7 days', '30 derniers jours': 'Last 30 days', 'Ce mois-ci': 'This month', '7 j précédents': 'previous 7 days', '30 j précédents': 'previous 30 days', 'même période le mois dernier': 'same period last month', 'vs': 'vs', 'Activité par semaine': 'Activity per week', 'Activité par jour': 'Activity per day', 'Données depuis le': 'Data since', "Heures d'activité": 'Activity by hour', 'heure locale': 'local time', 'Les heures sont collectées depuis la version 3.5.': 'Hours are collected since version 3.5.', 'Nouvelles IPs (absentes de la période préc.)': 'New IPs (not seen in the previous period)', 'Chemins les plus visés': 'Most targeted paths', 'Résumé mensuel': 'Monthly summary', 'Mois': 'Month', 'Top scénario': 'Top scenario', 'Top cible': 'Top target', 'Semaine du': 'Week of', 'Activité': 'Activity', '6 mois': '6 months', '12 mois': '12 months', "Collecte horaire, conservée 12 mois par défaut (STATS_DAYS) : l'historique dépasse la rétention du LAPI.": 'Hourly collection, kept 12 months by default (STATS_DAYS): history goes beyond the LAPI retention.', 'Malveillante': 'Malicious', 'Suspecte': 'Suspicious', 'Connue': 'Known', 'Sûre': 'Safe', 'Bénigne': 'Benign', 'Inconnue': 'Unknown', 'Voir sur app.crowdsec.net': 'View on app.crowdsec.net', 'consultée': 'looked up', 'Consomme 1 jeton': 'Uses 1 token', 'Actualiser': 'Refresh', 'IP absente de la base CTI : aucun signalement de la communauté CrowdSec.': 'IP not in the CTI database: no report from the CrowdSec community.', 'confiance': 'confidence', 'Bruit de fond': 'Background noise', 'Faux positif connu': 'Known false positive', 'Vue la première fois': 'First seen', 'Dernière activité': 'Last activity', 'score': 'score', 'Agressivité': 'Aggressiveness', 'Menace': 'Threat', 'Confiance': 'Trust', 'Anomalie': 'Anomaly', 'Comportements': 'Behaviors', 'Attaques connues': 'Known attacks', 'Classifications': 'Classifications', 'Pays ciblés': 'Targeted countries', 'Quota du mois': 'Monthly quota', 'Adresse privée : pas de réputation publique.': 'Private address: no public reputation.', 'Ajoute une clé CTI gratuite dans Paramètres pour voir la réputation de cette IP.': "Add a free CTI key in Settings to see this IP's reputation.", 'Paramètres': 'Settings', 'Consulter la réputation': 'Look up reputation', '1 jeton': '1 token', 'quota du mois': 'monthly quota', 'Recherche réservée aux administrateurs (consomme le quota).': 'Lookups are for administrators (they use the quota).', 'high': 'high', 'medium': 'medium', 'low': 'low', "Clé gratuite à créer dans la Console CrowdSec (Settings → CTI API Keys). Les recherches se font à la demande depuis la fiche d'une IP et restent en cache 7 jours.": 'Free key to create in the CrowdSec Console (Settings → CTI API Keys). Lookups are made on demand from an IP sheet and cached for 7 days.', 'Clé API CTI': 'CTI API key', 'Quota mensuel': 'Monthly quota', 'clé x-api-key': 'x-api-key key', 'Enregistrer': 'Save', 'Vider le cache': 'Clear cache', 'Définie par la variable CTI_API_KEY': 'Set by the CTI_API_KEY variable', 'Utilisé ce mois-ci': 'Used this month', 'Clé fournie par CTI_API_KEY.': 'Key provided by CTI_API_KEY.', 'Clé enregistrée.': 'Key saved.', 'Aucune clé configurée.': 'No key configured.', 'IP en cache': 'cached IPs', 'Vider le cache CTI ?': 'Clear the CTI cache?', 'Les prochaines consultations consommeront de nouveau des jetons.': 'Next lookups will use tokens again.', 'Vider': 'Clear', 'Enregistré': 'Saved',
    'Traînée': 'Trail', 'Courte': 'Short', 'Moyenne': 'Medium', 'Longue': 'Long',
    'Carte des attaques': 'Attack map', 'Mode de la carte': 'Map mode', 'Top scénarios': 'Top scenarios', 'IPs malveillantes': 'Malevolent IPs', 'Top origines': 'Top attack origins', 'Copier le lien de cette vue': 'Copy link to this view', 'Plein écran': 'Fullscreen', 'Vitesse de relecture': 'Replay speed', 'Tout': 'All', '7J': '7D', "Aucun scénario détecté pour l'instant": 'No scenarios detected yet', "Aucune IP malveillante pour l'instant": 'No malevolent IPs yet', "Aucune origine pour l'instant": 'No attack origins yet', 'Attaques bloquées': 'Prevented attacks', 'Granularité': 'Granularity', 'Heure': 'Hour', 'Jour': 'Day', 'Auto': 'Auto', 'Métrique': 'Metric', 'Alertes levées par vos Security Engines sur la période.': 'Alerts raised by your Security Engines over the period.', 'Décisions (bans, captchas…) créées à la suite des alertes.': 'Decisions (bans, captchas…) created from the alerts.', "Adresses IP distinctes à l'origine des alertes.": 'Distinct IP addresses behind the alerts.', 'Lignes de journaux ou requêtes ayant déclenché les scénarios.': 'Log lines or requests that triggered the scenarios.', 'Top cibles': 'Top targets', 'Cible': 'Target', 'Cibles': 'Targets', 'IP / plage': 'IP / range', 'Statut HTTP': 'HTTP status', 'Service': 'Service', 'Services': 'Services', 'Type': 'Type', 'Journaux': 'Logs', 'Événements': 'Events', 'Colonnes': 'Columns', 'Colonnes du tableau': 'Table columns', 'Colonnes par défaut': 'Default columns', 'Supprimer la sélection': 'Delete selected', 'Tout sélectionner': 'Select all', 'Sélectionner': 'Select', 'Supprimer ces alertes ?': 'Delete these alerts?', 'Les alertes et leurs décisions liées sont supprimées du LAPI.': 'The alerts and their linked decisions are deleted from the LAPI.', 'alerte(s) supprimée(s)': 'alert(s) deleted', 'échec(s)': 'failure(s)', 'Actions': 'Actions', 'Active': 'Active', 'Expirée': 'Expired', 'Banni': 'Banned', 'Voir les décisions actives': 'Show active decisions', 'Voir sur le Hub CrowdSec': 'View on the CrowdSec Hub', 'déduit du scénario': 'inferred from the scenario', 'Alerte': 'Alert', 'Capturée le': 'Captured at', 'Localisation': 'Location', 'Réputation CrowdSec CTI': 'CrowdSec CTI reputation', 'Machine': 'Machine', '{n} événements ont déclenché {s} depuis {ip}': '{n} events matched {s} from {ip}', 'Décisions prises': 'Decisions taken', 'Contexte': 'Context', 'Horodatage': 'Timestamp', "Aucun contexte d'alerte (voir console/context.yaml de CrowdSec).": 'No alert context (see CrowdSec console/context.yaml).', "Fiche de l'IP": 'IP details', 'Durée': 'Duration', 'Valeur': 'Value', 'État': 'Status',
    'Serveur': 'Server', 'Arcs = attaques récentes': 'Arcs = recent attacks', 'Un arc apparaît à l\'heure de chaque alerte (barre de temps).': 'An arc appears at the time of each alert (timeline).',
    'Barre de temps': 'Timeline', 'Relire la période': 'Replay the period', 'Pause': 'Pause', 'Direct': 'Live', 'En direct': 'Live', 'Suivre les attaques en temps réel': 'Follow attacks in real time',
    'Position dans le temps': 'Position in time', 'Durée de la relecture': 'Replay duration', 'Relecture 15 s': 'Replay 15 s', 'Relecture 30 s': 'Replay 30 s', 'Relecture 1 min': 'Replay 1 min', 'Relecture 2 min': 'Replay 2 min',
    'Durée d\'affichage des arcs': 'How long arcs stay visible', 'Traînée courte': 'Short trail', 'Traînée moyenne': 'Medium trail', 'Traînée longue': 'Long trail', 'arcs': 'arcs', 'Position du serveur indisponible': 'Server location unavailable', 'Position du serveur indisponible (accès Internet requis).': 'Server location unavailable (Internet access required).',
    'Chargement de la carte…': 'Loading map…', 'Carte indisponible': 'Map unavailable', 'D3/topojson n\'a pas pu être chargé (CDN inaccessible).': 'D3/topojson could not be loaded (CDN unreachable).', 'Carte mondiale des attaques': 'World attack map',
    'Infos au survol des arcs': 'Arc info on hover', 'Attaques de la période': 'Attacks in period', 'Filtrer : IP, pays, AS, scénario…': 'Filter: IP, country, AS, scenario…',
    'Volume d\'attaques': 'Attack volume', 'Faible': 'Low', 'Élevé': 'High', 'Catégorie': 'Category', 'Dernière vue': 'Last seen', 'Décisions actives': 'Active decisions', 'Inspecter': 'Inspect', 'banni': 'banned',
    'Cliquer sur un arc pour l\'épingler.': 'Click an arc to pin it.', 'Pays filtré': 'Country filter',
    // Décisions / ban
    'Bannir une IP / plage': 'Ban an IP / range', 'Bannir': 'Ban', 'Décisions actives (': 'Active decisions (', 'Masquer les doublons': 'Hide duplicates', 'Adresse IP ou CIDR': 'IP address or CIDR', 'Raison': 'Reason',
    'filtre : ip:1.2 AND type:ban OR country:CN': 'filter: ip:1.2 AND type:ban OR country:CN', 'Filtre': 'Filter', 'Filtre actif ✕': 'Active filter ✕', 'Effacer le filtre': 'Clear filter', 'Champs :': 'Fields:', 'Tout effacer': 'Clear all',
    'IP': 'IP', 'Type': 'Type', 'Scénario': 'Scenario', 'Origine': 'Origin', 'Durée': 'Duration', 'Débannir': 'Unban', 'Date': 'Date', 'Déc.': 'Dec.', 'Dernière': 'Last', 'Machine': 'Machine', 'AS': 'AS', 'simulé': 'simulated', 'Simulé': 'Simulated',
    'Aucune décision': 'No decisions', 'Aucune alerte': 'No alerts', 'Exporter CSV': 'Export CSV', 'Exporter JSON': 'Export JSON', 'Lignes par page': 'Rows per page',
    'Première page': 'First page', 'Page précédente': 'Previous page', 'Page suivante': 'Next page', 'Dernière page': 'Last page',
    'Ban rapide': 'Quick ban', 'IP ou plage': 'IP or range', 'Durée personnalisée': 'Custom duration', 'ban manuel (web-ui)': 'manual ban (web-ui)',
    'IP bannie': 'IP banned', 'IP débannie': 'IP unbanned', 'Débannir cette décision ?': 'Remove this decision?', 'Valeur': 'Value', 'Identifiant': 'ID',
    // Alertes
    'Requête': 'Query', 'Filtres sauvegardés…': 'Saved filters…', '★ Sauver ce filtre': '★ Save this filter', 'Supprimer le filtre sauvegardé': 'Delete saved filter', 'Grouper par IP': 'Group by IP',
    'scenario:ssh AND country:CN OR as:ovh': 'scenario:ssh AND country:CN OR as:ovh', 'Nom du filtre': 'Filter name', 'Filtre sauvegardé': 'Filter saved', 'Filtre supprimé': 'Filter deleted', 'Supprimer le filtre ?': 'Delete filter?',
    'Supprimer l\'alerte': 'Delete alert', 'Supprimer cette alerte ?': 'Delete this alert?', 'Alerte supprimée': 'Alert deleted', 'Événements (25 max)': 'Events (25 max)', 'Copier l\'IP': 'Copy IP', 'Copié': 'Copied', 'Copie impossible': 'Copy failed',
    'Décisions actives sur cette IP': 'Active decisions on this IP', 'Aucune décision active': 'No active decisions', 'Alertes récentes de cette IP': 'Recent alerts from this IP', 'Plage': 'Range', 'Ajouter à l\'allowlist': 'Add to allowlist',
    // Allowlists
    'Ajouter à une allowlist': 'Add to an allowlist', 'Un nom de domaine est résolu automatiquement et son IP est gardée à jour dans la liste (DDNS). Les bans existants sur l\'IP ajoutée sont retirés.': 'A domain name is resolved automatically and its IP is kept up to date in the list (DDNS). Existing bans on the added IP are removed.',
    'Nouvelle allowlist': 'New allowlist', 'Créer': 'Create', 'Vérifier une IP': 'Check an IP', 'Vérifier': 'Check', 'Domaines DDNS suivis': 'Tracked DDNS domains', 'Resynchroniser': 'Resync', 'Socket Docker introuvable : lecture seule (voir docker-compose.yml).': 'Docker socket not found: read-only (see docker-compose.yml).',
    'Description': 'Description', 'Expire': 'Expires', 'Ajouté': 'Added', 'Jamais': 'Never', 'Retirer': 'Remove', 'Domaine': 'Domain', 'Liste': 'List', 'IPs actuelles': 'Current IPs', 'Dernière vérif.': 'Last check', 'Supprimer': 'Delete', 'Expiration': 'Expiration',
    'Retirer de l\'allowlist ?': 'Remove from allowlist?', 'Arrêter le suivi DDNS ?': 'Stop DDNS tracking?', 'Action effectuée': 'Done', 'IP présente dans une allowlist': 'IP is in an allowlist', 'IP absente des allowlists': 'IP is not in any allowlist',
    // Stats
    '7 jours': '7 days', '30 jours': '30 days', '90 jours': '90 days', 'Collecte horaire : l\'historique se remplit dès le premier démarrage.': 'Hourly collection: history fills up from the first start.',
    'alertes sans décision': 'alerts without decision', 'vs période préc.': 'vs previous period', 'Activité par jour': 'Activity per day', 'Récidivistes (≥ 3 jours)': 'Repeat offenders (≥ 3 days)', 'Machines silencieuses (actives période préc.)': 'Silent machines (active previous period)', 'nouveau': 'new',
    // Métriques
    'Aucune source. Définis METRICS_URLS dans docker-compose.yml.': 'No sources. Set METRICS_URLS in docker-compose.yml.', 'Combiné': 'Combined', 'Appels API LAPI': 'LAPI API calls', 'Hits whitelist': 'Whitelist hits', 'Événements lus': 'Events read', 'Parsés avec succès': 'Parsed successfully',
    'Machines (API LAPI)': 'Machines (LAPI API)', 'Bouncers (API LAPI)': 'Bouncers (LAPI API)', 'Sources de logs / parsers': 'Log sources / parsers', 'Latence LAPI': 'LAPI latency', 'Temps de parsing': 'Parsing time', 'Source': 'Source', 'Méthode': 'Method', 'Route': 'Route', 'Appels': 'Calls', 'Bouncer': 'Bouncer', 'Fichier': 'File', 'Lus': 'Read', 'Actuel': 'Current', 'Instanciés': 'Instantiated', 'Overflow': 'Overflow', 'Versés': 'Poured', 'Expirés': 'Expired', 'Endpoint': 'Endpoint', 'Requêtes': 'Requests', 'Moy. (ms)': 'Avg. (ms)', 'Moy. (µs)': 'Avg. (µs)', 'OK': 'OK', 'KO': 'KO',
    // Notifications
    'Canaux': 'Channels', 'Règles': 'Rules', 'Historique d\'envoi': 'Delivery history', 'Nom': 'Name', 'Canal': 'Channel', 'Fenêtre / seuil': 'Window / threshold', 'Tester': 'Test', 'Actif': 'Active', 'Inactif': 'Inactive', 'Ajouter': 'Add',
    'Disponibilité LAPI': 'LAPI availability', 'Seuil d\'alertes': 'Alert threshold', 'Pic d\'alertes': 'Alert spike', 'Nouvelle alerte': 'New alert', 'Nouveau ban': 'New ban', 'Nouveau CVE': 'New CVE', 'aucune': 'none',
    'URL': 'URL', 'Token': 'Token', 'Topic ntfy': 'ntfy topic', 'Fenêtre (min)': 'Window (min)', 'Seuil': 'Threshold', 'Filtre scénario': 'Scenario filter', 'En-têtes': 'Headers', 'Titre': 'Title', 'Règle': 'Rule',
    'En-têtes HTTP (un par ligne : Nom: valeur)': 'HTTP headers (one per line: Name: value)', 'token / clé': 'token / key', 'Vider l\'historique': 'Clear history', 'Vider l\'historique d\'envoi ?': 'Clear delivery history?', 'Rechercher…': 'Search…', 'Tous': 'All',
    'Supprimer ce canal et ses règles ?': 'Delete this channel and its rules?', 'Supprimer cette règle ?': 'Delete this rule?', 'Envoyé': 'Sent', 'Ligne d\'en-tête invalide': 'Invalid header line',
    'ntfy / apprise / webhook : le token est envoyé en': 'ntfy / apprise / webhook: the token is sent as', '. Gotify : en-tête': '. Gotify: header', '. Les secrets ne sont jamais renvoyés au navigateur.': '. Secrets are never sent back to the browser.',
    // Blocklists
    'Flux (cochés = importés)': 'Feeds (checked = imported)', 'Ajouter un flux personnalisé': 'Add a custom feed', 'Commentaire': 'Comment', 'Colonne': 'Column', 'Rechercher un flux…': 'Search feeds…', 'Actifs': 'Enabled', 'En erreur': 'Failing',
    'nom': 'name', 'URL d\'une liste d\'IP / CIDR': 'URL of an IP / CIDR list', 'URL (https://…)': 'URL (https://…)', 'topic ntfy': 'ntfy topic', 'fenêtre (min)': 'window (min)', 'seuil (alertes ou sec.)': 'threshold (alerts or sec.)', 'filtre scénario': 'scenario filter', 'description': 'description', 'expire (ex: 7d)': 'expires (e.g. 7d)', 'IP, CIDR ou domaine (DDNS)': 'IP, CIDR or domain (DDNS)', '1.2.3.4 ou 1.2.3.0/24': '1.2.3.4 or 1.2.3.0/24', 'raison (optionnel)': 'reason (optional)', 'caractère de commentaire': 'comment character', 'colonne de l\'IP': 'IP column', 'ex: 4h, 7d': 'e.g. 4h, 7d',
    'Import de blocklists': 'Blocklist import', 'Import automatique': 'Automatic import', 'Preset': 'Preset', 'Intervalle (min)': 'Interval (min)', 'Max IPs': 'Max IPs', 'Notif': 'Notify', 'Enregistrer': 'Save', 'Importer maintenant': 'Import now', 'Simulation': 'Simulation', 'Purger les IPs importées': 'Purge imported IPs',
    'Flux': 'Feed', 'Lues': 'Read', 'Nouvelles': 'New', 'Ignorées': 'Skipped', 'Envoyées': 'Pushed', 'Dernière exécution': 'Last run', 'Aucun import': 'No import', 'Import en cours…': 'Import running…', 'IPs suivies': 'tracked IPs', 'flux': 'feeds',
    'dédoublonnage, allowlists respectées': 'deduplication, allowlists respected', 'Dernier': 'Last', 'envoyées': 'sent', 'ignorées': 'skipped', 'erreurs': 'errors', 'prochain': 'next', 'dédoublonnage LAPI inactif (LAPI_BOUNCER_KEY)': 'LAPI deduplication inactive (LAPI_BOUNCER_KEY)',
    'Lancer l\'import maintenant ?': 'Start the import now?', 'Supprimer toutes les décisions importées (origine blocklist-import) ?': 'Delete all imported decisions (origin blocklist-import)?', 'Supprimer ce flux personnalisé ?': 'Delete this custom feed?', 'Enregistré': 'Saved', 'Import lancé': 'Import started', 'Lancer': 'Start', 'Purger': 'Purge',
    '0 = illimité (embedded : 15000)': '0 = unlimited (embedded: 15000)', 'Aucun flux': 'No feeds',
    // Paramètres / divers
    'Langue de l\'interface': 'Interface language', 'Appliquée immédiatement, sans rechargement.': 'Applied immediately, no reload.', 'Position du serveur': 'Server location', 'Détectée automatiquement à partir de l\'IP du serveur.': 'Detected automatically from the server IP.', 'Actualiser': 'Refresh',
    'Afficher plus': 'Show more', 'Apparence': 'Appearance', 'Sombre': 'Dark', 'Clair': 'Light', 'Système': 'System', 'Chargement…': 'Loading…', 'Position indisponible (accès Internet requis).': 'Location unavailable (Internet access required).', 'Position indisponible': 'Location unavailable',
    // Messages d'erreur renvoyés par le serveur
    '10 en-têtes maximum': '10 headers maximum', '50 flux personnalisés maximum': '50 custom feeds maximum', 'AUTH_PASS manquant': 'AUTH_PASS missing',
    'Auth LAPI échouée': 'LAPI authentication failed', 'Canal de notification inconnu': 'Unknown notification channel', 'Canal introuvable': 'Channel not found',
    'Docker timeout': 'Docker timeout', 'Durée invalide (ex : 24h, 7d)': 'Invalid duration (e.g. 24h, 7d)', 'Durée invalide (ex : 4h, 7d, max 3650d)': 'Invalid duration (e.g. 4h, 7d, max 3650d)',
    'En-tête X-Requested-With manquant (CSRF)': 'Missing X-Requested-With header (CSRF)', 'En-têtes invalides': 'Invalid headers', 'Expiration invalide (ex : 7d)': 'Invalid expiration (e.g. 7d)',
    'Flux inconnu': 'Unknown feed', 'IP invalide': 'Invalid IP', 'IP ou CIDR invalide': 'Invalid IP or CIDR', 'Import déjà en cours': 'Import already running', 'Introuvable': 'Not found',
    'JSON invalide': 'Invalid JSON', 'Mode lecture seule': 'Read-only mode', 'Méthode non autorisée': 'Method not allowed', 'Nom de liste invalide': 'Invalid list name',
    'Nom et filtre requis': 'Name and filter required', 'Nom invalide (lettres, chiffres, . _ -)': 'Invalid name (letters, digits, . _ -)', 'Opération inconnue': 'Unknown operation',
    'Paramètres invalides': 'Invalid parameters', 'Preset invalide': 'Invalid preset', 'Requête trop volumineuse': 'Request too large', 'Route inconnue': 'Unknown route',
    'Règle introuvable': 'Rule not found', 'Règle invalide (type ou canal)': 'Invalid rule (type or channel)', 'Type de canal invalide': 'Invalid channel type', 'Type invalide': 'Invalid type',
    'URL invalide (http(s)://…)': 'Invalid URL (http(s)://…)', 'URL invalide': 'Invalid URL', 'Valeur invalide : IP, CIDR ou nom de domaine attendu': 'Invalid value: IP, CIDR or domain name expected',
    'canal manquant': 'missing channel', 'Erreur interne (voir les logs du conteneur)': 'Internal error (see container logs)', 'Résolution DNS échouée': 'DNS resolution failed', 'Résolution DNS partielle': 'Partial DNS resolution',
    'Socket Docker introuvable': 'Docker socket not found',
    // Moteur CrowdSec, hub, simulation, console, filtres sauvegardés (v3)
    'Nom invalide (lettres, chiffres, . _ @ -, 128 max)': 'Invalid name (letters, digits, . _ @ -, 128 max)', "Nom d'élément du hub invalide": 'Invalid hub item name',
    'Impossible de supprimer la machine utilisée par cette interface': 'Cannot delete the machine used by this interface', 'Clé API introuvable dans la sortie de cscli': 'API key not found in cscli output',
    'Réponse cscli invalide (JSON attendu)': 'Invalid cscli response (JSON expected)', 'Élément du hub introuvable': 'Hub item not found', 'Scénario invalide': 'Invalid scenario',
    'Sortie de cscli simulation status non reconnue': 'Unrecognised cscli simulation status output', 'Option de console invalide': 'Invalid console option',
    'Vue invalide (alr, dec, map, hs)': 'Invalid view (alr, dec, map, hs)', 'Options de filtre invalides': 'Invalid filter options', 'Sortie Docker trop volumineuse': 'Docker output too large',
    'Docker exec: identifiant invalide': 'Docker exec: invalid ID',
    'Annuler': 'Cancel', 'Remplacer la vue existante ?': 'Replace the existing view?', 'Se déconnecter': 'Sign out', 'Administrateur': 'Administrator', 'Lecture seule': 'Read-only', 'Session expirée': 'Session expired', 'Non authentifié': 'Not authenticated', 'Identifiant ou mot de passe incorrect': 'Incorrect username or password', 'Bannir votre propre IP ?': 'Ban your own IP?', 'Bannir quand même': 'Ban anyway', 'Annulé': 'Cancelled', 'Ban refusé : plage trop large (minimum /8 en IPv4, /32 en IPv6)': 'Ban refused: range too broad (minimum /8 for IPv4, /32 for IPv6)', 'Plage trop large (minimum /8 en IPv4, /32 en IPv6)': 'Range too broad (minimum /8 for IPv4, /32 for IPv6)', 'Pays et AS fournis par ipwho.is (IP inconnue des alertes CrowdSec).': 'Country and AS provided by ipwho.is (IP not found in CrowdSec alerts).', 'Date du ban': 'Ban date', 'Durée restante': 'Time left', 'échec': 'failed', 'Confirmer': 'Confirm', 'Valider': 'OK', 'Pays inconnu': 'Unknown country',
    // v3 : navigation façon Console, en-têtes de page, visualiseur, vues enregistrées
    'Vue d\'ensemble': 'Overview', 'Blocklists externes': 'External blocklists', 'Menaces': 'Threats', 'Security Engine': 'Security Engine', 'Fil d\'Ariane': 'Breadcrumb', 'Compte': 'Account', 'Affichage': 'Display',
    'Rechercher une IP, un scénario, un pays…': 'Search an IP, a scenario, a country…',
    'Vue d\'ensemble de l\'activité détectée par vos Security Engines.': 'Overview of the activity detected by your Security Engines.',
    'Origine géographique des attaques et trajectoires vers votre serveur.': 'Geographic origin of attacks and their paths to your server.',
    'Explorez les alertes : filtrez par IP, AS, pays, scénario, machine et période.': 'Explore alerts: filter by IP, AS, country, scenario, machine and time range.',
    'Décisions de remédiation actives (ban, captcha, throttle) appliquées par vos bouncers.': 'Active remediation decisions (ban, captcha, throttle) enforced by your bouncers.',
    'Tendances historiques, récidivistes et comparaison avec la période précédente.': 'Historical trends, repeat offenders and comparison with the previous period.',
    'Métriques Prometheus des Security Engines : acquisition, parsers, scénarios et LAPI.': 'Security Engine Prometheus metrics: acquisition, parsers, scenarios and LAPI.',
    'IP, plages et domaines qui ne doivent jamais être bloqués.': 'IPs, ranges and domains that must never be blocked.',
    'Import de listes publiques d\'IP malveillantes sous forme de décisions.': 'Import public lists of malicious IPs as decisions.',
    'Canaux et règles d\'envoi des alertes (ntfy, Gotify, webhook, Apprise).': 'Alert delivery channels and rules (ntfy, Gotify, webhook, Apprise).',
    'Langue, apparence et position du serveur.': 'Language, appearance and server location.',
    'Visualiseur': 'Visualizer', 'Inclure / exclure en un clic': 'One-click include / exclude', 'IP source': 'Source IP', 'AS source': 'Source AS', 'Machines': 'Machines',
    'Inclure': 'Include', 'Exclure': 'Exclude', 'Retirer le filtre': 'Remove filter', 'Retirer l\'exclusion': 'Remove exclusion', 'Afficher moins': 'Show less',
    'Groupé par IP': 'Grouped by IP', 'Sans doublons': 'No duplicates', 'Sans infobulles': 'No tooltips', 'jours': 'days', '(aucun filtre)': '(no filter)',
    'Vues enregistrées': 'Saved views', 'Appliquer': 'Apply', 'par défaut': 'default', 'Définir par défaut': 'Set as default', 'Retirer le statut par défaut': 'Unset default', 'Renommer': 'Rename',
    'Aucune vue enregistrée. Filtrez la page puis enregistrez la vue pour la retrouver en un clic.': 'No saved views yet. Filter the page, then save the view to get it back in one click.',
    'Enregistrer la vue…': 'Save view…', 'Enregistrer la vue': 'Save view', 'Copier le lien': 'Copy link', 'Vue appliquée': 'View applied', 'Vue enregistrée': 'View saved', 'Vue renommée': 'View renamed', 'Vue supprimée': 'View deleted',
    'Appliquer par défaut à l\'ouverture de la page': 'Apply by default when the page opens', 'Contenu de la vue': 'View content', 'Remplacer': 'Replace',
    'Une vue porte déjà ce nom : elle sera remplacée.': 'A view with this name already exists: it will be replaced.', 'Renommer la vue': 'Rename view', 'Nouveau nom': 'New name', 'Supprimer la vue enregistrée ?': 'Delete saved view?',
  };

  // Anglais par défaut ; le français reste disponible et mémorisé dans le navigateur.
  let lang = (() => { try { return localStorage.getItem('lang') === 'fr' ? 'fr' : 'en'; } catch { return 'en'; } })();
  const origText = [], origAttr = [];
  const ATTRS = ['placeholder', 'title', 'aria-label'];

  const t = fr => (lang === 'en' ? (EN[fr] ?? fr) : fr);
  const T = (fr, en) => (lang === 'en' ? en : fr);

  /** Mémorise une seule fois les textes/attributs statiques traduisibles. */
  function capture(root = document.body) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) { const p = n.parentElement; return !p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; },
    });
    let n;
    while ((n = w.nextNode())) { const raw = n.nodeValue, key = raw.trim(); if (key && EN[key] != null) origText.push({ n, raw, key }); }
    root.querySelectorAll(ATTRS.map(a => `[${a}]`).join(',')).forEach(el => {
      for (const a of ATTRS) { const v = el.getAttribute(a); if (v && EN[v.trim()] != null) origAttr.push({ el, a, v }); }
    });
  }
  function apply() {
    for (const o of origText) o.n.nodeValue = lang === 'en' ? o.raw.replace(o.key, EN[o.key]) : o.raw;
    for (const o of origAttr) o.el.setAttribute(o.a, lang === 'en' ? EN[o.v.trim()] : o.v);
    document.documentElement.lang = lang;
  }
  function setLang(l) {
    lang = l === 'en' ? 'en' : 'fr';
    try { localStorage.setItem('lang', lang); } catch {}
    apply();
  }

  /** Traduit un message d'erreur serveur (texte exact, préfixe connu ou « libellé : détail »). */
  const PREFIX = [
    ['Login LAPI refusé', 'LAPI login refused'], ['Réponse de login LAPI invalide', 'Invalid LAPI login response'], ["Échec de l'envoi : ", 'Delivery failed: '],
    ['En-tête réservé : ', 'Reserved header: '], ["Nom d'en-tête invalide : ", 'Invalid header name: '], ["Valeur d'en-tête invalide : ", 'Invalid header value: '],
    ['Réponse trop volumineuse', 'Response too large'], ['Allowlists indisponibles : ', 'Allowlists unavailable: '], ['Dédoublonnage LAPI : ', 'LAPI deduplication: '],
    ['Conteneur ', 'Container '], ['Ban refusé : cette IP ou plage contient votre propre adresse', 'Ban refused: this IP or range contains your own address'], ['Ban refusé', 'Ban refused'],
    ['Redémarrage de CrowdSec impossible', 'Could not restart CrowdSec'], ['Aucune clé CTI : ajoute CTI_API_KEY ou une clé dans Paramètres', 'No CTI key: set CTI_API_KEY or add a key in Settings'], ['Quota CTI du mois atteint', 'Monthly CTI quota reached'], ['Clé CTI refusée', 'CTI key rejected'], ['Quota CTI atteint côté CrowdSec', 'CTI quota reached on the CrowdSec side'], ['CTI injoignable', 'CTI unreachable'], ['Réponse CTI illisible', 'Unreadable CTI response'], ['Adresse privée : pas de réputation publique', 'Private address: no public reputation'], ['Aucun canal choisi pour les rapports', 'No channel selected for reports'], ['Rapport introuvable', 'Report not found'], ['Clé CTI invalide', 'Invalid CTI key'], ['Quota invalide', 'Invalid quota'], ['Le LAPI refuse la suppression depuis l\'IP de l\'interface. Ajoute le réseau Docker de l\'interface à api.server.trusted_ips dans /etc/crowdsec/config.yaml (ex. 172.16.0.0/12), puis redémarre CrowdSec. Détail : ', 'The LAPI refuses deletions from the UI\'s IP. Add the UI\'s Docker network to api.server.trusted_ips in /etc/crowdsec/config.yaml (e.g. 172.16.0.0/12), then restart CrowdSec. Detail: '], ['CrowdSec ne redémarre pas : vérifie', 'CrowdSec does not come back up: check'],
  ];
  function tr(m) {
    m = String(m ?? '');
    if (lang !== 'en' || !m) return m;
    if (EN[m] != null) return EN[m];
    for (const [fr, en] of PREFIX) if (m.startsWith(fr)) return (en + m.slice(fr.length)).replace(' sur ', ' on ').replace(' pour la machine ', ' for machine ').replace(' introuvable', ' not found').replace(' arrêté', ' stopped');
    const i = m.indexOf(' : ');
    if (i > 0 && EN[m.slice(0, i)] != null) return EN[m.slice(0, i)] + ': ' + m.slice(i + 3);
    return m;
  }

  window.I18N = { t, T, tr, capture, apply, setLang, EN, get lang() { return lang; } };
})();
