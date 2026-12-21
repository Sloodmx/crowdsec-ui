'use strict';
/*
 * Sélection du backend qui exécute cscli et inspecte CrowdSec :
 * - broker cscli sidecar (BROKER_URL défini) : `broker-client.js` — l'UI n'a alors
 *   aucun token Kubernetes ; seul le sidecar broker (src/broker.js) peut faire des
 *   pods/exec, avec une liste blanche de commandes ;
 * - Kubernetes (par défaut dans un pod : KUBERNETES_SERVICE_HOST est présent) : `k8s.js` ;
 * - Docker (hors cluster, ou K8S=false) : `docker.js`, inchangé.
 *
 * Tous les modules exposent la même interface : cscli, cscliJson, reload, readFile,
 * socketExists, needSocket, check, probe, health ; le broker expose en plus runLocal pour les clients DB.
 */
const C = require('./config');
module.exports = C.BROKER_URL ? require('./broker-client') : (C.K8S ? require('./k8s') : require('./docker'));
